import test from "node:test";
import assert from "node:assert/strict";
import { createClient } from "@supabase/supabase-js";

// Non-production acceptance test for a disposable Supabase project.
// Write attempts are deliberately non-mutating if table grants are accidentally broad:
// inserts use invalid foreign-key ownership/references and updates/deletes target no row.
const env = {
  url: process.env.SUPABASE_TEST_URL,
  appUrl: process.env.SUPABASE_TEST_APP_URL,
  key: process.env.SUPABASE_TEST_ANON_KEY,
  emailA: process.env.SUPABASE_TEST_USER_A_EMAIL,
  passwordA: process.env.SUPABASE_TEST_USER_A_PASSWORD,
  emailB: process.env.SUPABASE_TEST_USER_B_EMAIL,
  passwordB: process.env.SUPABASE_TEST_USER_B_PASSWORD,
  requestA: process.env.SUPABASE_TEST_REQUEST_A_ID,
  proposalA: process.env.SUPABASE_TEST_PROPOSAL_A_ID,
  previewA: process.env.SUPABASE_TEST_PREVIEW_A_ID,
  projectA: process.env.SUPABASE_TEST_PROJECT_A_ID
};

const required = Object.values(env);
const configured = required.every((value) => typeof value === "string" && value.length > 0);
const integrationTest = configured ? test : test.skip;

async function signedInClient(email, password) {
  const client = createClient(env.url, env.key, {
    auth: { persistSession: false, autoRefreshToken: false }
  });
  const { data, error } = await client.auth.signInWithPassword({ email, password });
  assert.ifError(error, "Test account sign-in must succeed");
  assert.ok(data.session?.access_token, "Supabase must return an access token");
  return client;
}

async function visibleRowIds(client, table, id) {
  const { data, error } = await client.from(table).select("id").eq("id", id);
  assert.ifError(error, `Read from ${table} must be permitted for authenticated users`);
  return (data ?? []).map((row) => row.id);
}

integrationTest("tenant isolation: Account A can read its synthetic lifecycle fixtures", async () => {
  const accountA = await signedInClient(env.emailA, env.passwordA);
  for (const [table, id] of [
    ["customer_requests", env.requestA],
    ["solution_proposals", env.proposalA],
    ["solution_previews", env.previewA],
    ["customer_projects", env.projectA]
  ]) {
    assert.deepEqual(await visibleRowIds(accountA, table, id), [id], `Account A should see its own ${table} row`);
  }
});

integrationTest("tenant isolation: Account B cannot read Account A lifecycle fixtures", async () => {
  const accountB = await signedInClient(env.emailB, env.passwordB);
  for (const [table, id] of [
    ["customer_requests", env.requestA],
    ["solution_proposals", env.proposalA],
    ["solution_previews", env.previewA],
    ["customer_projects", env.projectA]
  ]) {
    assert.deepEqual(await visibleRowIds(accountB, table, id), [], `Account B must not see Account A's ${table} row`);
  }
});

integrationTest("tenant isolation: Account B cannot read Account A proposal line items", async () => {
  const accountB = await signedInClient(env.emailB, env.passwordB);
  const { data: items, error } = await accountB
    .from("proposal_line_items")
    .select("id")
    .eq("proposal_id", env.proposalA);
  assert.ifError(error, "Authenticated line-item SELECT should be permitted");
  assert.deepEqual(items ?? [], [], "Account B must not see line items attached to Account A's proposal");
});

integrationTest("tenant isolation: Account B receives 404 when requesting options for Account A request", async () => {
  const accountB = await signedInClient(env.emailB, env.passwordB);
  const { data } = await accountB.auth.getSession();
  const response = await fetch(new URL("/api/solutions/proposals", env.appUrl), {
    method: "POST",
    headers: {
      "Authorization": `Bearer ${data.session.access_token}`,
      "Content-Type": "application/json"
    },
    body: JSON.stringify({ request_id: env.requestA })
  });
  assert.equal(response.status, 404, "Cross-tenant proposal generation must not disclose or accept Account A request IDs");
});

integrationTest("tenant isolation: Account B receives 404 when selecting Account A proposal", async () => {
  const accountB = await signedInClient(env.emailB, env.passwordB);
  const { data } = await accountB.auth.getSession();
  const response = await fetch(new URL("/api/solutions/select", env.appUrl), {
    method: "POST",
    headers: {
      "Authorization": `Bearer ${data.session.access_token}`,
      "Content-Type": "application/json"
    },
    body: JSON.stringify({ proposal_id: env.proposalA })
  });
  assert.equal(response.status, 404, "Cross-tenant proposal selection must return not found");
});

integrationTest("tenant isolation: Account B receives 404 when approving Account A proposal", async () => {
  const accountB = await signedInClient(env.emailB, env.passwordB);
  const { data } = await accountB.auth.getSession();
  const response = await fetch(new URL("/api/solutions/approve", env.appUrl), {
    method: "POST",
    headers: {
      "Authorization": `Bearer ${data.session.access_token}`,
      "Content-Type": "application/json"
    },
    body: JSON.stringify({ proposal_id: env.proposalA })
  });
  assert.equal(response.status, 404, "Cross-tenant customer approval must return not found");
});

integrationTest("tenant isolation: Account B portfolio excludes Account A request and proposal IDs", async () => {
  const accountB = await signedInClient(env.emailB, env.passwordB);
  const { data } = await accountB.auth.getSession();
  const response = await fetch(new URL("/api/solutions/portfolio", env.appUrl), {
    headers: { "Authorization": `Bearer ${data.session.access_token}` }
  });
  assert.equal(response.status, 200, "Account B portfolio request should succeed");
  const payload = await response.json();
  const serialized = JSON.stringify(payload);
  assert.equal(serialized.includes(env.requestA), false, "Account B portfolio must not contain Account A request ID");
  assert.equal(serialized.includes(env.proposalA), false, "Account B portfolio must not contain Account A proposal ID");
});

integrationTest("tenant isolation: authenticated browser clients cannot write lifecycle tables", async () => {
  const accountB = await signedInClient(env.emailB, env.passwordB);
  const { data: userData, error: userError } = await accountB.auth.getUser();
  assert.ifError(userError, "Account B identity must be available");
  const userId = userData.user.id;

  const attempts = [
    ["insert customer request", () => accountB.from("customer_requests").insert({
      user_id: "00000000-0000-0000-0000-000000000000",
      locale: "en",
      request_title: "Synthetic permission test",
      request_description: "This record must never be inserted by a browser client.",
      status: "intake",
      requirements: {}
    })],
    ["insert proposal", () => accountB.from("solution_proposals").insert({
      request_id: env.requestA,
      user_id: userId,
      option_key: "starter",
      title: "Synthetic permission test",
      summary: "This record must never be inserted by a browser client."
    })],
    ["insert preview", () => accountB.from("solution_previews").insert({
      proposal_id: env.proposalA,
      request_id: env.requestA,
      user_id: userId,
      status: "not_started"
    })],
    ["insert customer project", () => accountB.from("customer_projects").insert({
      proposal_id: env.proposalA,
      request_id: env.requestA,
      user_id: userId,
      project_name: "Synthetic permission test",
      status: "planned"
    })],
    ["insert proposal line item", () => accountB.from("proposal_line_items").insert({
      proposal_id: "00000000-0000-0000-0000-000000000000",
      line_type: "setup",
      title: "Synthetic permission test",
      provider_name: "OnlyAiPro test",
      amount: 0,
      currency: "USD",
      billing_interval: "one_time"
    })],
    ["update customer request", () => accountB.from("customer_requests")
      .update({ request_title: "Must not update" }).eq("id", "00000000-0000-0000-0000-000000000000")],
    ["delete customer request", () => accountB.from("customer_requests").delete().eq("id", "00000000-0000-0000-0000-000000000000")],
    ["update proposal", () => accountB.from("solution_proposals")
      .update({ title: "Must not update" }).eq("id", "00000000-0000-0000-0000-000000000000")],
    ["delete proposal", () => accountB.from("solution_proposals").delete().eq("id", "00000000-0000-0000-0000-000000000000")],
    ["update preview", () => accountB.from("solution_previews")
      .update({ status: "not_started" }).eq("proposal_id", "00000000-0000-0000-0000-000000000000")],
    ["delete preview", () => accountB.from("solution_previews").delete().eq("proposal_id", "00000000-0000-0000-0000-000000000000")],
    ["update customer project", () => accountB.from("customer_projects")
      .update({ project_name: "Must not update" }).eq("proposal_id", "00000000-0000-0000-0000-000000000000")],
    ["delete customer project", () => accountB.from("customer_projects").delete().eq("proposal_id", "00000000-0000-0000-0000-000000000000")],
    ["update proposal line item", () => accountB.from("proposal_line_items")
      .update({ title: "Must not update" }).eq("proposal_id", "00000000-0000-0000-0000-000000000000")],
    ["delete proposal line item", () => accountB.from("proposal_line_items").delete().eq("proposal_id", "00000000-0000-0000-0000-000000000000")]
  ];

  for (const [label, attempt] of attempts) {
    const { error } = await attempt();
    assert.ok(error, `${label} must be denied to authenticated browser clients`);
    assert.equal(error.code, "42501", `${label} should fail with PostgreSQL permission denied`);
  }
});
