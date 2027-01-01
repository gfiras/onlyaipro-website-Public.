"use client";

import Link from "next/link";
import { useEffect, useState, type FormEvent } from "react";
import { createClient, type Session } from "@supabase/supabase-js";

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
const publishableKey = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
const authClient = supabaseUrl && publishableKey
  ? createClient(supabaseUrl, publishableKey, { auth: { persistSession: true, autoRefreshToken: true } })
  : null;

type Tool = { id: string; slug: string; tool_translations: { locale: string; name: string }[] };
type Integration = {
  id: string;
  tool_id: string;
  integration_name: string;
  integration_type: string;
  auth_method: string;
  status: string;
  docs_url: string;
  test_evidence_url: string | null;
  last_tested_at: string | null;
  verified_by: string | null;
  verified_at: string | null;
  verification_notes: string | null;
  supports_actions: string[];
  tools: { slug: string; tool_translations: { locale: string; name: string }[] } | null;
};

export default function AdminIntegrationsPage() {
  const [session, setSession] = useState<Session | null>(null);
  const [tools, setTools] = useState<Tool[]>([]);
  const [integrations, setIntegrations] = useState<Integration[]>([]);
  const [toolId, setToolId] = useState("");
  const [name, setName] = useState("");
  const [integrationType, setIntegrationType] = useState("native_api");
  const [authMethod, setAuthMethod] = useState("api_key");
  const [docsUrl, setDocsUrl] = useState("");
  const [actions, setActions] = useState("");
  const [rateLimitNotes, setRateLimitNotes] = useState("");
  const [dataNotes, setDataNotes] = useState("");
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState("");
  const [verificationEvidence, setVerificationEvidence] = useState<Record<string, string>>({});
  const [verificationNotes, setVerificationNotes] = useState<Record<string, string>>({});
  const [verificationTestDates, setVerificationTestDates] = useState<Record<string, string>>({});

  const isAdmin = session?.user.app_metadata?.role === "admin";

  useEffect(() => {
    if (!authClient) return;
    authClient.auth.getSession().then(({ data }) => setSession(data.session));
    const { data } = authClient.auth.onAuthStateChange((_event, nextSession) => setSession(nextSession));
    return () => data.subscription.unsubscribe();
  }, []);

  useEffect(() => {
    if (!session || !isAdmin) return;
    let active = true;
    setLoading(true);
    fetch("/api/admin/integrations", {
      headers: { Authorization: `Bearer ${session.access_token}` },
      cache: "no-store"
    })
      .then(async (response) => {
        const payload = await response.json() as { integrations?: Integration[]; tools?: Tool[]; error?: string };
        if (!response.ok) throw new Error(payload.error ?? "Could not load integration registry.");
        if (active) {
          setIntegrations(payload.integrations ?? []);
          setTools(payload.tools ?? []);
          setToolId((current) => current || payload.tools?.[0]?.id || "");
        }
      })
      .catch((error: unknown) => {
        if (active) setMessage(error instanceof Error ? error.message : "Could not load integration registry.");
      })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [session, isAdmin]);

  async function verifyIntegration(integrationId: string) {
    if (!session) return;
    const evidenceUrl = verificationEvidence[integrationId]?.trim() ?? "";
    const notes = verificationNotes[integrationId]?.trim() ?? "";
    const testedAt = verificationTestDates[integrationId] ?? "";
    if (!evidenceUrl.startsWith("https://") || !testedAt || notes.length < 30) {
      setMessage("Add an HTTPS test-evidence link, the date the test was actually performed, and test notes of at least 30 characters.");
      return;
    }
    setBusy(true);
    setMessage("");
    try {
      const response = await fetch("/api/admin/integrations", {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${session.access_token}`
        },
        body: JSON.stringify({
          integration_id: integrationId,
          test_evidence_url: evidenceUrl,
          last_tested_at: testedAt,
          verification_notes: notes
        })
      });
      const payload = await response.json() as { error?: string };
      if (!response.ok) throw new Error(payload.error ?? "Could not verify integration.");
      setMessage("Integration marked verified with an administrator audit record.");
      const refresh = await fetch("/api/admin/integrations", {
        headers: { Authorization: `Bearer ${session.access_token}` },
        cache: "no-store"
      });
      const refreshed = await refresh.json() as { integrations?: Integration[] };
      if (refresh.ok) setIntegrations(refreshed.integrations ?? []);
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Unexpected error.");
    } finally {
      setBusy(false);
    }
  }

  async function saveDraft(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!session) return;
    setBusy(true);
    setMessage("");
    try {
      const response = await fetch("/api/admin/integrations", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${session.access_token}`
        },
        body: JSON.stringify({
          tool_id: toolId,
          integration_name: name,
          integration_type: integrationType,
          auth_method: authMethod,
          docs_url: docsUrl,
          supports_actions: actions.split(",").map((item) => item.trim()).filter(Boolean),
          rate_limit_notes: rateLimitNotes,
          data_processing_notes: dataNotes
        })
      });
      const payload = await response.json() as { error?: string };
      if (!response.ok) throw new Error(payload.error ?? "Could not save integration.");
      setMessage("Draft integration saved. It is not verified and cannot be used in a customer quote.");
      setName("");
      setDocsUrl("");
      setActions("");
      setRateLimitNotes("");
      setDataNotes("");
      const refresh = await fetch("/api/admin/integrations", {
        headers: { Authorization: `Bearer ${session.access_token}` },
        cache: "no-store"
      });
      const refreshed = await refresh.json() as { integrations?: Integration[] };
      if (refresh.ok) setIntegrations(refreshed.integrations ?? []);
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Unexpected error.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="content-page admin-page">
      <Link href="/admin">← Catalog administration</Link>
      <span className="kicker">PRIVATE WORKSPACE</span>
      <h1>Verified integration registry</h1>
      <p className="lead">
        Add candidate integrations as drafts. A documentation link is not proof of a working
        integration; only separately tested integrations with evidence may be verified. Verification records a manual evidence review and does not automatically call the provider API.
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
        <>
          <form className="admin-form detail-panel" onSubmit={saveDraft}>
            <h2>Register a draft integration</h2>
            <label>
              Published verified catalog tool
              <select required value={toolId} onChange={(event) => setToolId(event.target.value)}>
                <option value="" disabled>Select a tool</option>
                {tools.map((tool) => (
                  <option key={tool.id} value={tool.id}>
                    {tool.tool_translations.find((row) => row.locale === "en")?.name ?? tool.slug}
                  </option>
                ))}
              </select>
            </label>
            <label>
              Integration name
              <input required maxLength={120} value={name} onChange={(event) => setName(event.target.value)} placeholder="Official API" />
            </label>
            <label>
              Integration type
              <select value={integrationType} onChange={(event) => setIntegrationType(event.target.value)}>
                <option value="native_api">Native API</option>
                <option value="native_app">Native app</option>
                <option value="webhook">Webhook</option>
                <option value="automation_platform">Automation platform</option>
                <option value="manual">Manual workflow</option>
              </select>
            </label>
            <label>
              Authentication method
              <select value={authMethod} onChange={(event) => setAuthMethod(event.target.value)}>
                <option value="api_key">API key</option>
                <option value="oauth2">OAuth 2.0</option>
                <option value="webhook_secret">Webhook secret</option>
                <option value="none">No authentication</option>
                <option value="manual">Manual</option>
              </select>
            </label>
            <label>
              Official documentation URL
              <input type="url" required value={docsUrl} onChange={(event) => setDocsUrl(event.target.value)} placeholder="https://provider.example/docs" />
            </label>
            <label>
              Supported actions (comma separated)
              <input required value={actions} onChange={(event) => setActions(event.target.value)} placeholder="create_record, read_status, send_notification" />
            </label>
            <label>
              Rate limits and operational notes
              <textarea rows={3} maxLength={600} value={rateLimitNotes} onChange={(event) => setRateLimitNotes(event.target.value)} />
            </label>
            <label>
              Data processing and privacy notes
              <textarea rows={3} maxLength={800} value={dataNotes} onChange={(event) => setDataNotes(event.target.value)} />
            </label>
            <button className="primary-link" disabled={busy || tools.length === 0}>{busy ? "Saving…" : "Save draft integration"}</button>
          </form>
          <section className="detail-panel admin-queue">
            <h2>Integration records</h2>
            {loading ? <p>Loading registry…</p> : integrations.length === 0 ? <p>No integration records found.</p> : integrations.map((integration) => (
              <article className="admin-row" key={integration.id}>
                <div>
                  <strong>{integration.integration_name}</strong>
                  <small>{integration.tools?.tool_translations.find((row) => row.locale === "en")?.name ?? integration.tools?.slug ?? integration.tool_id}</small>
                  <small>{integration.integration_type} · {integration.auth_method}</small>
                  <small>{integration.supports_actions.join(", ")}</small>
                </div>
                <div className="admin-integration-review">
                  <span className="status-pill">{integration.status === "verified" ? "Verified" : "Draft"}</span>
                  {integration.status === "verified" ? (
                    <>
                      <small>Verified {integration.verified_at ? new Date(integration.verified_at).toLocaleString() : ""}</small>
                      <small>Test performed {integration.last_tested_at ? new Date(integration.last_tested_at).toLocaleDateString() : "date not recorded"}</small>
                      {integration.test_evidence_url && <a href={integration.test_evidence_url} target="_blank" rel="noreferrer">Test evidence</a>}
                      {integration.verification_notes && <small>{integration.verification_notes}</small>}
                    </>
                  ) : (
                    <>
                      <label>
                        HTTPS test-evidence URL
                        <input
                          type="url"
                          required
                          value={verificationEvidence[integration.id] ?? ""}
                          onChange={(event) => setVerificationEvidence((current) => ({ ...current, [integration.id]: event.target.value }))}
                          placeholder="https://..."
                        />
                      </label>
                      <label>
                        Date the integration was actually tested (last 90 days)
                        <input
                          type="date"
                          required
                          max={new Date().toISOString().slice(0, 10)}
                          min={new Date(Date.now() - 90 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10)}
                          value={verificationTestDates[integration.id] ?? ""}
                          onChange={(event) => setVerificationTestDates((current) => ({ ...current, [integration.id]: event.target.value }))}
                        />
                      </label>
                      <label>
                        Test notes (minimum 30 characters)
                        <textarea
                          minLength={30}
                          maxLength={1200}
                          value={verificationNotes[integration.id] ?? ""}
                          onChange={(event) => setVerificationNotes((current) => ({ ...current, [integration.id]: event.target.value }))}
                        />
                      </label>
                      <button
                        type="button"
                        disabled={busy || !verificationEvidence[integration.id]?.trim().startsWith("https://") || !verificationTestDates[integration.id] || (verificationNotes[integration.id]?.trim().length ?? 0) < 30}
                        onClick={() => verifyIntegration(integration.id)}
                      >
                        {busy ? "Saving…" : "Verify tested integration"}
                      </button>
                    </>
                  )}
                </div>
              </article>
            ))}
          </section>
        </>
      )}
      {message && <p role="status" className="admin-message">{message}</p>}
    </main>
  );
}
