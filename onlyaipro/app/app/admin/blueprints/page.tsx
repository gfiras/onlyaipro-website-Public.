"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { createClient, type Session } from "@supabase/supabase-js";

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
const publishableKey = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
const authClient = supabaseUrl && publishableKey
  ? createClient(supabaseUrl, publishableKey, { auth: { persistSession: true, autoRefreshToken: true } })
  : null;

type Test = {
  id: string; test_name: string; expected_result: string; actual_result: string | null;
  status: string; evidence_url: string | null; tested_at: string | null;
  tested_by: string | null; verification_notes: string | null;
};
type Component = {
  id: string; tool_id: string; integration_id: string; component_role: string;
  verification: string; verification_evidence_url: string | null; verified_at: string | null;
  verified_by: string | null; verification_notes: string | null;
};
type Blueprint = {
  id: string; slug: string; business_domain: string; option_tier: string; outcome: string;
  status: string; test_status: string; last_tested_at: string | null;
  verified_at: string | null; verified_by: string | null; verification_notes: string | null;
  verification_evidence_url: string | null;
  solution_blueprint_components: Component[];
  solution_blueprint_tests: Test[];
  solution_blueprint_translations: { locale: string; title: string; summary: string }[];
};
type Integration = {
  id: string; tool_id: string; integration_name: string; status: string;
  tools: { slug: string; tool_translations: { locale: string; name: string }[] } | null;
};

export default function AdminBlueprintsPage() {
  const [session, setSession] = useState<Session | null>(null);
  const [blueprints, setBlueprints] = useState<Blueprint[]>([]);
  const [integrations, setIntegrations] = useState<Integration[]>([]);
  const [fields, setFields] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState("");
  const isAdmin = session?.user.app_metadata?.role === "admin";

  const setField = (key: string, value: string) =>
    setFields((current) => ({ ...current, [key]: value }));

  const load = useCallback(async (token: string) => {
    setLoading(true);
    try {
      const headers = { Authorization: `Bearer ${token}` };
      const [blueprintResponse, integrationResponse] = await Promise.all([
        fetch("/api/admin/blueprints", { headers, cache: "no-store" }),
        fetch("/api/admin/integrations", { headers, cache: "no-store" })
      ]);
      const [blueprintPayload, integrationPayload] = await Promise.all([
        blueprintResponse.json() as Promise<{ blueprints?: Blueprint[]; error?: string }>,
        integrationResponse.json() as Promise<{ integrations?: Integration[]; error?: string }>
      ]);
      if (!blueprintResponse.ok) throw new Error(blueprintPayload.error ?? "Could not load blueprints.");
      if (!integrationResponse.ok) throw new Error(integrationPayload.error ?? "Could not load integrations.");
      setBlueprints(blueprintPayload.blueprints ?? []);
      setIntegrations(integrationPayload.integrations ?? []);
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Could not load blueprint evidence.");
    } finally { setLoading(false); }
  }, []);

  useEffect(() => {
    if (!authClient) return;
    authClient.auth.getSession().then(({ data }) => setSession(data.session));
    const { data } = authClient.auth.onAuthStateChange((_event, nextSession) => setSession(nextSession));
    return () => data.subscription.unsubscribe();
  }, []);

  useEffect(() => {
    if (session && isAdmin) void load(session.access_token);
  }, [session, isAdmin, load]);

  async function callApi(path: string, method: "POST" | "PATCH", body: Record<string, unknown>) {
    if (!session) return;
    setBusy(true); setMessage("");
    try {
      const response = await fetch(path, {
        method,
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${session.access_token}` },
        body: JSON.stringify(body)
      });
      const payload = await response.json() as { error?: string; message?: string };
      if (!response.ok) throw new Error(payload.error ?? "The evidence operation failed.");
      setMessage(payload.message ?? "Evidence saved.");
      await load(session.access_token);
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Unexpected error.");
    } finally { setBusy(false); }
  }

  function addTest(blueprintId: string) {
    void callApi("/api/admin/blueprints/evidence", "POST", {
      blueprint_id: blueprintId, kind: "test",
      test_name: fields[`new-test-name-${blueprintId}`] ?? "",
      expected_result: fields[`new-test-expected-${blueprintId}`] ?? ""
    });
  }

  function addComponent(blueprintId: string) {
    const integrationId = fields[`new-component-integration-${blueprintId}`] ?? "";
    const integration = integrations.find((item) => item.id === integrationId);
    if (!integration) { setMessage("Choose an integration first."); return; }
    void callApi("/api/admin/blueprints/evidence", "POST", {
      blueprint_id: blueprintId, kind: "component",
      tool_id: integration.tool_id, integration_id: integration.id,
      component_role: fields[`new-component-role-${blueprintId}`] ?? "",
      integration_method: fields[`new-component-method-${blueprintId}`] ?? "",
      setup_notes: fields[`new-component-notes-${blueprintId}`] ?? ""
    });
  }

  return (
    <main className="content-page admin-page">
      <Link href="/admin">← Catalog administration</Link>
      <span className="kicker">PRIVATE WORKSPACE</span>
      <h1>Solution blueprint evidence</h1>
      <p className="lead">
        Record acceptance-test results, verify components, and approve a blueprint only when every required item has current evidence.
        This workspace records administrator attestations; it does not run external integration tests.
      </p>
      {!session ? (
        <section className="detail-panel">
          <h2>Administrator sign-in required</h2>
          <p>Sign in through the catalog administration page, then return here.</p>
          <Link className="primary-link" href="/admin">Open administrator sign-in</Link>
        </section>
      ) : !isAdmin ? (
        <section className="detail-panel"><p>Administrator access required.</p></section>
      ) : (
        <section className="admin-queue">
          {loading ? <p>Loading blueprint library…</p> : blueprints.length === 0 ? <p>No blueprint records found.</p> : blueprints.map((blueprint) => {
            const tests = blueprint.solution_blueprint_tests ?? [];
            const components = blueprint.solution_blueprint_components ?? [];
            return (
              <article className="detail-panel" key={blueprint.id}>
                <div className="admin-row">
                  <div>
                    <span className="status-pill">{blueprint.status} · {blueprint.test_status}</span>
                    <h2>{blueprint.solution_blueprint_translations.find((row) => row.locale === "en")?.title ?? blueprint.slug}</h2>
                    <small>{blueprint.slug} · {blueprint.business_domain} · {blueprint.option_tier}</small>
                    <p>{blueprint.outcome}</p>
                  </div>
                </div>

                <h3>Acceptance tests ({tests.length})</h3>
                {tests.map((test) => (
                  <div className="admin-row" key={test.id}>
                    <div>
                      <strong>{test.test_name}</strong>
                      <small>Expected: {test.expected_result}</small>
                      <small>Status: {test.status}{test.tested_at ? ` · ${new Date(test.tested_at).toLocaleString()}` : ""}</small>
                      {test.evidence_url && <a href={test.evidence_url} target="_blank" rel="noreferrer">Open test evidence ↗</a>}
                    </div>
                    {blueprint.status !== "verified" && (
                      <div className="admin-integration-review">
                        <label>Outcome
                          <select value={fields[`test-status-${test.id}`] ?? "passed"} onChange={(event) => setField(`test-status-${test.id}`, event.target.value)}>
                            <option value="passed">Passed</option><option value="failed">Failed</option><option value="blocked">Blocked</option>
                          </select>
                        </label>
                        <label>Actual result
                          <textarea maxLength={1000} value={fields[`test-result-${test.id}`] ?? ""} onChange={(event) => setField(`test-result-${test.id}`, event.target.value)} />
                        </label>
                        <label>HTTPS evidence URL
                          <input type="url" value={fields[`test-url-${test.id}`] ?? ""} onChange={(event) => setField(`test-url-${test.id}`, event.target.value)} placeholder="https://…" />
                        </label>
                        <label>Verification notes (minimum 30 characters)
                          <textarea minLength={30} maxLength={1200} value={fields[`test-notes-${test.id}`] ?? ""} onChange={(event) => setField(`test-notes-${test.id}`, event.target.value)} />
                        </label>
                        <button type="button" disabled={busy} onClick={() => void callApi("/api/admin/blueprints/evidence", "PATCH", {
                          blueprint_id: blueprint.id, kind: "test", test_id: test.id,
                          status: fields[`test-status-${test.id}`] ?? "passed",
                          actual_result: fields[`test-result-${test.id}`] ?? "",
                          evidence_url: fields[`test-url-${test.id}`] ?? "",
                          verification_notes: fields[`test-notes-${test.id}`] ?? ""
                        })}>Record test result</button>
                      </div>
                    )}
                  </div>
                ))}

                {blueprint.status !== "verified" && (
                  <div className="admin-form">
                    <h4>Add acceptance test</h4>
                    <label>Test name<input maxLength={120} value={fields[`new-test-name-${blueprint.id}`] ?? ""} onChange={(event) => setField(`new-test-name-${blueprint.id}`, event.target.value)} /></label>
                    <label>Expected result<textarea maxLength={800} value={fields[`new-test-expected-${blueprint.id}`] ?? ""} onChange={(event) => setField(`new-test-expected-${blueprint.id}`, event.target.value)} /></label>
                    <button type="button" disabled={busy} onClick={() => addTest(blueprint.id)}>Add test</button>
                  </div>
                )}

                <h3>Solution components ({components.length})</h3>
                {components.map((component) => (
                  <div className="admin-row" key={component.id}>
                    <div>
                      <strong>{component.component_role}</strong>
                      <small>{component.verification}</small>
                      {component.verification_evidence_url && <a href={component.verification_evidence_url} target="_blank" rel="noreferrer">Open component evidence ↗</a>}
                    </div>
                    {blueprint.status !== "verified" && component.verification !== "verified" && (
                      <div className="admin-integration-review">
                        <label>HTTPS verification evidence
                          <input type="url" value={fields[`component-url-${component.id}`] ?? ""} onChange={(event) => setField(`component-url-${component.id}`, event.target.value)} placeholder="https://…" />
                        </label>
                        <label>Verification notes (minimum 30 characters)
                          <textarea minLength={30} maxLength={1200} value={fields[`component-notes-${component.id}`] ?? ""} onChange={(event) => setField(`component-notes-${component.id}`, event.target.value)} />
                        </label>
                        <button type="button" disabled={busy} onClick={() => void callApi("/api/admin/blueprints/evidence", "PATCH", {
                          blueprint_id: blueprint.id, kind: "component", component_id: component.id,
                          evidence_url: fields[`component-url-${component.id}`] ?? "",
                          verification_notes: fields[`component-notes-${component.id}`] ?? ""
                        })}>Verify component</button>
                      </div>
                    )}
                  </div>
                ))}

                {blueprint.status !== "verified" && (
                  <div className="admin-form">
                    <h4>Add component</h4>
                    <label>Integration
                      <select value={fields[`new-component-integration-${blueprint.id}`] ?? ""} onChange={(event) => setField(`new-component-integration-${blueprint.id}`, event.target.value)}>
                        <option value="">Choose an integration</option>
                        {integrations.map((integration) => (
                          <option key={integration.id} value={integration.id}>
                            {integration.tools?.tool_translations.find((row) => row.locale === "en")?.name ?? integration.tools?.slug ?? integration.tool_id} — {integration.integration_name} ({integration.status})
                          </option>
                        ))}
                      </select>
                    </label>
                    <label>Component role<input maxLength={80} value={fields[`new-component-role-${blueprint.id}`] ?? ""} onChange={(event) => setField(`new-component-role-${blueprint.id}`, event.target.value)} placeholder="booking" /></label>
                    <label>Integration method<input maxLength={80} value={fields[`new-component-method-${blueprint.id}`] ?? ""} onChange={(event) => setField(`new-component-method-${blueprint.id}`, event.target.value)} /></label>
                    <label>Setup notes<textarea maxLength={800} value={fields[`new-component-notes-${blueprint.id}`] ?? ""} onChange={(event) => setField(`new-component-notes-${blueprint.id}`, event.target.value)} /></label>
                    <button type="button" disabled={busy} onClick={() => addComponent(blueprint.id)}>Add component</button>
                  </div>
                )}

                {blueprint.status !== "verified" && (
                  <div className="admin-form">
                    <h4>Approve blueprint</h4>
                    <p>Requires at least one component and one acceptance test, all with current evidence recorded within the last 90 days.</p>
                    <label>HTTPS review evidence URL
                      <input type="url" value={fields[`blueprint-url-${blueprint.id}`] ?? ""} onChange={(event) => setField(`blueprint-url-${blueprint.id}`, event.target.value)} placeholder="https://…" />
                    </label>
                    <label>Approval notes (minimum 30 characters)
                      <textarea minLength={30} maxLength={1200} value={fields[`blueprint-notes-${blueprint.id}`] ?? ""} onChange={(event) => setField(`blueprint-notes-${blueprint.id}`, event.target.value)} />
                    </label>
                    <button type="button" disabled={busy} onClick={() => void callApi("/api/admin/blueprints/evidence", "PATCH", {
                      blueprint_id: blueprint.id, kind: "blueprint",
                      evidence_url: fields[`blueprint-url-${blueprint.id}`] ?? "",
                      verification_notes: fields[`blueprint-notes-${blueprint.id}`] ?? ""
                    })}>Verify blueprint</button>
                  </div>
                )}
                {blueprint.status === "verified" && (
                  <p className="admin-message">Verified {blueprint.verified_at ? new Date(blueprint.verified_at).toLocaleString() : ""}. {blueprint.verification_notes}</p>
                )}
              </article>
            );
          })}
        </section>
      )}
      {message && <p role="status" className="admin-message">{message}</p>}
    </main>
  );
}
