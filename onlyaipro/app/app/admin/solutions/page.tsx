"use client";

import Link from "next/link";
import { useEffect, useState, type FormEvent } from "react";
import { createClient, type Session } from "@supabase/supabase-js";

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
const publishableKey = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
const authClient = supabaseUrl && publishableKey
  ? createClient(supabaseUrl, publishableKey, { auth: { persistSession: true, autoRefreshToken: true } })
  : null;

type Locale = "en" | "fr" | "ar";
type Tier = "starter" | "balanced" | "advanced";
type Translation = { title: string; summary: string };
type Blueprint = {
  id: string;
  slug: string;
  business_domain: string;
  option_tier: Tier;
  outcome: string;
  status: string;
  test_status: string;
  estimated_days_min: number | null;
  estimated_days_max: number | null;
  constraints: string[];
  solution_blueprint_translations: (Translation & { locale: Locale })[];
  solution_blueprint_components: { id: string; verification: string }[];
  solution_blueprint_tests: { id: string; status: string }[];
};

const emptyTranslations = (): Record<Locale, Translation> => ({
  en: { title: "", summary: "" },
  fr: { title: "", summary: "" },
  ar: { title: "", summary: "" }
});

export default function AdminSolutionsPage() {
  const [session, setSession] = useState<Session | null>(null);
  const [blueprints, setBlueprints] = useState<Blueprint[]>([]);
  const [slug, setSlug] = useState("");
  const [domain, setDomain] = useState("appointments");
  const [tier, setTier] = useState<Tier>("starter");
  const [outcome, setOutcome] = useState("");
  const [constraints, setConstraints] = useState("");
  const [translations, setTranslations] = useState(emptyTranslations);
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState("");

  const isAdmin = session?.user.app_metadata?.role === "admin";

  useEffect(() => {
    if (!authClient) return;
    authClient.auth.getSession().then(({ data }) => setSession(data.session));
    const { data } = authClient.auth.onAuthStateChange((_event, nextSession) => setSession(nextSession));
    return () => data.subscription.unsubscribe();
  }, []);

  useEffect(() => {
    if (!session || !isAdmin) {
      setBlueprints([]);
      return;
    }
    let active = true;
    setLoading(true);
    fetch("/api/admin/blueprints", {
      headers: { Authorization: `Bearer ${session.access_token}` },
      cache: "no-store"
    })
      .then(async (response) => {
        const payload = await response.json() as { blueprints?: Blueprint[]; error?: string };
        if (!response.ok) throw new Error(payload.error ?? "Could not load blueprints.");
        if (active) setBlueprints(payload.blueprints ?? []);
      })
      .catch((error: unknown) => {
        if (active) setMessage(error instanceof Error ? error.message : "Could not load blueprints.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => { active = false; };
  }, [session, isAdmin]);

  async function saveDraft(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!session) return;
    setBusy(true);
    setMessage("");
    try {
      const response = await fetch("/api/admin/blueprints", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${session.access_token}`
        },
        body: JSON.stringify({
          slug,
          business_domain: domain,
          option_tier: tier,
          outcome,
          constraints: constraints.split("\n").map((item) => item.trim()).filter(Boolean),
          translations
        })
      });
      const payload = await response.json() as { error?: string; message?: string };
      if (!response.ok) throw new Error(payload.error ?? "Could not save blueprint.");
      setMessage(payload.message ?? "Draft blueprint saved. It is not quote-ready.");
      setSlug("");
      setOutcome("");
      setConstraints("");
      setTranslations(emptyTranslations());
      const refresh = await fetch("/api/admin/blueprints", {
        headers: { Authorization: `Bearer ${session.access_token}` },
        cache: "no-store"
      });
      const refreshed = await refresh.json() as { blueprints?: Blueprint[] };
      if (refresh.ok) setBlueprints(refreshed.blueprints ?? []);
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
      <h1>Solution Studio blueprint library</h1>
      <p className="lead">
        Create and maintain draft solution patterns. This workspace cannot verify integrations,
        approve prices, set delivery promises, or publish a quote-ready blueprint.
      </p>
      <p><Link href="/admin/blueprints">Open acceptance evidence and blueprint approval workspace →</Link></p>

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
            <h2>New or update a draft blueprint</h2>
            <label>
              Blueprint slug
              <input required pattern="[a-z0-9]+(-[a-z0-9]+)*" maxLength={100} value={slug} onChange={(event) => setSlug(event.target.value)} placeholder="appointment-booking-workflow" />
            </label>
            <label>
              Business domain
              <input required pattern="[a-z0-9]+(-[a-z0-9]+)*" maxLength={80} value={domain} onChange={(event) => setDomain(event.target.value)} />
            </label>
            <label>
              Option tier
              <select value={tier} onChange={(event) => setTier(event.target.value as Tier)}>
                <option value="starter">Starter</option>
                <option value="balanced">Balanced</option>
                <option value="advanced">Advanced</option>
              </select>
            </label>
            <label>
              Intended customer outcome
              <textarea required minLength={20} maxLength={1200} rows={4} value={outcome} onChange={(event) => setOutcome(event.target.value)} />
            </label>
            <label>
              Constraints and assumptions (one per line)
              <textarea maxLength={3000} rows={4} value={constraints} onChange={(event) => setConstraints(event.target.value)} placeholder="List privacy, integration, review, and operational constraints." />
            </label>
            {(["en", "fr", "ar"] as const).map((locale) => (
              <fieldset key={locale}>
                <legend>{locale.toUpperCase()} translation</legend>
                <label>
                  Title
                  <input required maxLength={160} value={translations[locale].title} onChange={(event) => setTranslations((current) => ({ ...current, [locale]: { ...current[locale], title: event.target.value } }))} />
                </label>
                <label>
                  Summary
                  <textarea required minLength={20} maxLength={700} rows={3} value={translations[locale].summary} onChange={(event) => setTranslations((current) => ({ ...current, [locale]: { ...current[locale], summary: event.target.value } }))} />
                </label>
              </fieldset>
            ))}
            <button className="primary-link" disabled={busy}>{busy ? "Saving…" : "Save draft blueprint"}</button>
          </form>

          <section className="detail-panel admin-queue">
            <h2>Blueprint records</h2>
            {loading ? <p>Loading blueprint library…</p> : blueprints.length === 0 ? <p>No blueprint records found.</p> : blueprints.map((blueprint) => (
              <article className="admin-row" key={blueprint.id}>
                <div>
                  <strong>{blueprint.solution_blueprint_translations.find((item) => item.locale === "en")?.title ?? blueprint.slug}</strong>
                  <small>{blueprint.slug} · {blueprint.business_domain} · {blueprint.option_tier}</small>
                  <small>Status: {blueprint.status} / {blueprint.test_status}</small>
                  <small>Components: {blueprint.solution_blueprint_components.length} · Tests: {blueprint.solution_blueprint_tests.length}</small>
                </div>
                <span className="status-pill">Not quote-ready</span>
              </article>
            ))}
          </section>
        </>
      )}
      {message && <p role="status" className="admin-message">{message}</p>}
    </main>
  );
}
