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


integrationTest("appointment requests: authenticated owner can create, replay, reschedule, and cancel; another account cannot access them", async () => {
  const accountA = await signedInClient(env.emailA, env.passwordA);
  const accountB = await signedInClient(env.emailB, env.passwordB);
  const [{ data: sessionA }, { data: sessionB }] = await Promise.all([
    accountA.auth.getSession(),
    accountB.auth.getSession()
  ]);
  const tokenA = sessionA.session.access_token;
  const tokenB = sessionB.session.access_token;

  const anonymousList = await fetch(new URL("/api/appointments", env.appUrl));
  assert.equal(anonymousList.status, 401, "Unauthenticated users must not list appointment requests");
  const anonymousCreate = await fetch(new URL("/api/appointments", env.appUrl), {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ booking_consent: true })
  });
  assert.equal(anonymousCreate.status, 401, "Unauthenticated users must not create appointment requests");

  const start = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);
  start.setUTCMinutes(0, 0, 0);
  const end = new Date(start.getTime() + 30 * 60 * 1000);
  const appointmentInput = {
    service_code: "consultation",
    resource_key: "tenant-isolation-e2e-resource",
    customer_name: "Synthetic Appointment Customer",
    customer_email: "appointment-e2e@example.test",
    business_time_zone: "Africa/Tunis",
    starts_at: start.toISOString(),
    ends_at: end.toISOString(),
    idempotency_key: `tenant-e2e-${Date.now()}`,
    booking_consent: true
  };

  const missingConsentResponse = await fetch(new URL("/api/appointments", env.appUrl), {
    method: "POST",
    headers: { Authorization: `Bearer ${tokenA}`, "Content-Type": "application/json" },
    body: JSON.stringify({ ...appointmentInput, booking_consent: false })
  });
  assert.equal(missingConsentResponse.status, 400, "Appointment creation must require explicit consent");

  const createdResponse = await fetch(new URL("/api/appointments", env.appUrl), {
    method: "POST",
    headers: { Authorization: `Bearer ${tokenA}`, "Content-Type": "application/json" },
    body: JSON.stringify(appointmentInput)
  });
  assert.equal(createdResponse.status, 201, "Account A should create an appointment request");
  const createdPayload = await createdResponse.json();
  const appointmentId = createdPayload.appointment?.id;
  assert.ok(appointmentId, "The API should return the new appointment ID");
  assert.equal(createdPayload.appointment.status, "requested", "A request must not be represented as externally confirmed");
  assert.ok(createdPayload.appointment.booking_consent_at, "Explicit booking consent timestamp must be recorded");

  const replayResponse = await fetch(new URL("/api/appointments", env.appUrl), {
    method: "POST",
    headers: { Authorization: `Bearer ${tokenA}`, "Content-Type": "application/json" },
    body: JSON.stringify(appointmentInput)
  });
  assert.equal(replayResponse.status, 200, "An identical retry should be idempotent");
  const replayPayload = await replayResponse.json();
  assert.equal(replayPayload.appointment.id, appointmentId);

  const overlapResponse = await fetch(new URL("/api/appointments", env.appUrl), {
    method: "POST",
    headers: { Authorization: `Bearer ${tokenA}`, "Content-Type": "application/json" },
    body: JSON.stringify({
      ...appointmentInput,
      idempotency_key: `tenant-e2e-overlap-${Date.now()}`,
      starts_at: new Date(start.getTime() + 10 * 60 * 1000).toISOString(),
      ends_at: new Date(end.getTime() + 10 * 60 * 1000).toISOString()
    })
  });
  assert.equal(overlapResponse.status, 409, "An overlapping request for the same resource must be rejected");

  const ownerListResponse = await fetch(new URL("/api/appointments", env.appUrl), {
    headers: { Authorization: `Bearer ${tokenA}` }
  });
  assert.equal(ownerListResponse.status, 200);
  const ownerList = await ownerListResponse.json();
  assert.ok(ownerList.appointments.some((item) => item.id === appointmentId));

  const otherListResponse = await fetch(new URL("/api/appointments", env.appUrl), {
    headers: { Authorization: `Bearer ${tokenB}` }
  });
  assert.equal(otherListResponse.status, 200);
  const otherList = await otherListResponse.json();
  assert.equal(otherList.appointments.some((item) => item.id === appointmentId), false,
    "Account B must not see Account A appointment requests");

  const crossOwnerCancel = await fetch(new URL(`/api/appointments/${appointmentId}`, env.appUrl), {
    method: "DELETE",
    headers: { Authorization: `Bearer ${tokenB}` }
  });
  assert.equal(crossOwnerCancel.status, 404, "Account B must not cancel Account A appointment requests");

  const crossOwnerReschedule = await fetch(new URL(`/api/appointments/${appointmentId}`, env.appUrl), {
    method: "PATCH",
    headers: { Authorization: `Bearer ${tokenB}`, "Content-Type": "application/json" },
    body: JSON.stringify({
      starts_at: new Date(start.getTime() + 3 * 60 * 60 * 1000).toISOString(),
      ends_at: new Date(end.getTime() + 3 * 60 * 60 * 1000).toISOString()
    })
  });
  assert.equal(crossOwnerReschedule.status, 404, "Account B must not reschedule Account A appointment requests");

  const rescheduledStart = new Date(start.getTime() + 2 * 60 * 60 * 1000);
  const rescheduledEnd = new Date(end.getTime() + 2 * 60 * 60 * 1000);
  const rescheduleResponse = await fetch(new URL(`/api/appointments/${appointmentId}`, env.appUrl), {
    method: "PATCH",
    headers: { Authorization: `Bearer ${tokenA}`, "Content-Type": "application/json" },
    body: JSON.stringify({ starts_at: rescheduledStart.toISOString(), ends_at: rescheduledEnd.toISOString() })
  });
  assert.equal(rescheduleResponse.status, 200, "Account A should reschedule its own request");

  const cancelResponse = await fetch(new URL(`/api/appointments/${appointmentId}`, env.appUrl), {
    method: "DELETE",
    headers: { Authorization: `Bearer ${tokenA}` }
  });
  assert.equal(cancelResponse.status, 200, "Account A should cancel its own request");
  const cancelPayload = await cancelResponse.json();
  assert.equal(cancelPayload.appointment.status, "cancelled");

  const repeatedCancelResponse = await fetch(new URL(`/api/appointments/${appointmentId}`, env.appUrl), {
    method: "DELETE",
    headers: { Authorization: `Bearer ${tokenA}` }
  });
  assert.equal(repeatedCancelResponse.status, 200, "Repeated cancellation should be idempotent");
  const repeatedCancelPayload = await repeatedCancelResponse.json();
  assert.equal(repeatedCancelPayload.already_cancelled, true);

  const finalListResponse = await fetch(new URL("/api/appointments", env.appUrl), {
    headers: { Authorization: `Bearer ${tokenA}` }
  });
  const finalList = await finalListResponse.json();
  assert.equal(finalList.appointments.find((item) => item.id === appointmentId)?.status, "cancelled");
});
