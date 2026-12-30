"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { createClient, type Session } from "@supabase/supabase-js";

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
const publishableKey = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
const authClient = supabaseUrl && publishableKey
  ? createClient(supabaseUrl, publishableKey, { auth: { persistSession: true, autoRefreshToken: true } })
  : null;

type Locale = "en" | "fr" | "ar";
type Draft = { name: string; tagline: string; description: string };
type DraftListing = { id: string; slug: string; website_url: string | null; tool_translations: { locale: string; name: string }[] };
const emptyDraft = (): Record<Locale, Draft> => ({
  en: { name: "", tagline: "", description: "" },
  fr: { name: "", tagline: "", description: "" },
  ar: { name: "", tagline: "", description: "" }
});

export default function AdminPage() {
  const [session, setSession] = useState<Session | null>(null);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [slug, setSlug] = useState("");
  const [websiteUrl, setWebsiteUrl] = useState("");
  const [sourceUrl, setSourceUrl] = useState("");
  const [categorySlug, setCategorySlug] = useState("chatbots-assistants");
  const [taskSlugs, setTaskSlugs] = useState("research-information");
  const [translations, setTranslations] = useState(emptyDraft);
  const [drafts, setDrafts] = useState<DraftListing[]>([]);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");

  useEffect(() => {
    if (!authClient) return;
    authClient.auth.getSession().then(({ data }) => setSession(data.session));
    const { data } = authClient.auth.onAuthStateChange((_event, nextSession) => setSession(nextSession));
    return () => data.subscription.unsubscribe();
  }, []);

  const isAdmin = useMemo(() => session?.user.app_metadata?.role === "admin", [session]);

  useEffect(() => {
    if (!session || !isAdmin) { setDrafts([]); return; }
    let active = true;
    fetch("/api/admin/tools", { headers: { Authorization: `Bearer ${session.access_token}` }, cache: "no-store" })
      .then((response) => response.json())
      .then((payload: { drafts?: DraftListing[] }) => { if (active) setDrafts(payload.drafts ?? []); })
      .catch(() => { if (active) setMessage("Could not load the draft review queue."); });
    return () => { active = false; };
  }, [session, isAdmin]);

  async function publishDraft(draftSlug: string) {
    if (!session) return;
    setBusy(true); setMessage("");
    try {
      const response = await fetch(`/api/admin/tools/${encodeURIComponent(draftSlug)}/publish`, {
        method: "POST", headers: { Authorization: `Bearer ${session.access_token}` }
      });
      const payload = await response.json() as { error?: string };
      if (!response.ok) throw new Error(payload.error ?? "Could not publish the listing.");
      setDrafts((current) => current.filter((draft) => draft.slug !== draftSlug));
      setMessage(`Published ${draftSlug}.`);
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Unexpected error.");
    } finally {
      setBusy(false);
    }
  }

  async function signIn(event: React.FormEvent) {
    event.preventDefault();
    if (!authClient) return setMessage("Supabase Auth is not configured.");
    setBusy(true); setMessage("");
    const { data, error } = await authClient.auth.signInWithPassword({ email, password });
    if (error) setMessage("Sign-in failed. Check the account and password.");
    else if (data.user?.app_metadata?.role !== "admin") {
      await authClient.auth.signOut();
      setMessage("This account does not have the administrator role.");
    } else setMessage("Administrator session active.");
    setBusy(false);
  }

  async function saveDraft(event: React.FormEvent) {
    event.preventDefault();
    if (!session) return;
    setBusy(true); setMessage("");
    try {
      const response = await fetch("/api/admin/tools", {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${session.access_token}` },
        body: JSON.stringify({
          slug, website_url: websiteUrl, source_url: sourceUrl, category_slug: categorySlug,
          task_slugs: taskSlugs.split(",").map((item) => item.trim()).filter(Boolean),
          translations
        })
      });
      const payload = await response.json() as { message?: string; error?: string };
      if (!response.ok) throw new Error(payload.error ?? "Could not save the draft.");
      setMessage(payload.message ?? "Draft saved.");
      setSlug(""); setWebsiteUrl(""); setSourceUrl(""); setTranslations(emptyDraft());
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Unexpected error.");
    } finally {
      setBusy(false);
    }
  }

  return <main className="content-page admin-page">
    <Link href="/">← OnlyAiPro</Link>
    <span className="kicker">PRIVATE WORKSPACE</span>
    <h1>Catalog administration</h1>
    <p className="lead">Only approved administrator accounts can create draft listings. New records remain unpublished until separately reviewed.</p>
    {!session ? <form className="admin-form detail-panel" onSubmit={signIn}>
      <h2>Administrator sign in</h2>
      <label>Email<input type="email" autoComplete="username" required value={email} onChange={(e) => setEmail(e.target.value)} /></label>
      <label>Password<input type="password" autoComplete="current-password" required value={password} onChange={(e) => setPassword(e.target.value)} /></label>
      <button className="primary-link" disabled={busy}>{busy ? "Please wait…" : "Sign in"}</button>
    </form> : !isAdmin ? <section className="detail-panel"><p>This account is not authorized.</p></section> : <form className="admin-form detail-panel" onSubmit={saveDraft}>
      <div className="admin-row"><h2>New tool draft</h2><button type="button" onClick={() => authClient?.auth.signOut()}>Sign out</button></div>
      <label>Tool slug<input required pattern="[a-z0-9]+(-[a-z0-9]+)*" value={slug} onChange={(e) => setSlug(e.target.value)} placeholder="example-tool" /></label>
      <label>Official website URL<input type="url" required value={websiteUrl} onChange={(e) => setWebsiteUrl(e.target.value)} placeholder="https://example.com" /></label>
      <label>Official evidence URL<input type="url" required value={sourceUrl} onChange={(e) => setSourceUrl(e.target.value)} placeholder="https://example.com/product" /></label>
      <label>Category slug<input required value={categorySlug} onChange={(e) => setCategorySlug(e.target.value)} /></label>
      <label>Task slugs (comma separated)<input required value={taskSlugs} onChange={(e) => setTaskSlugs(e.target.value)} /></label>
      {(["en", "fr", "ar"] as const).map((locale) => <fieldset key={locale}>
        <legend>{locale.toUpperCase()} content</legend>
        <label>Name<input required value={translations[locale].name} onChange={(e) => setTranslations((old) => ({ ...old, [locale]: { ...old[locale], name: e.target.value } }))} /></label>
        <label>Tagline<input required value={translations[locale].tagline} onChange={(e) => setTranslations((old) => ({ ...old, [locale]: { ...old[locale], tagline: e.target.value } }))} /></label>
        <label>Description<textarea required rows={4} value={translations[locale].description} onChange={(e) => setTranslations((old) => ({ ...old, [locale]: { ...old[locale], description: e.target.value } }))} /></label>
      </fieldset>)}
      <button className="primary-link" disabled={busy}>{busy ? "Saving…" : "Save unpublished draft"}</button>
    </form>}
    {session && isAdmin && <section className="detail-panel admin-queue">
      <h2>Draft review queue</h2>
      {!drafts.length ? <p>No unpublished drafts waiting for review.</p> : drafts.map((draft) => <div className="admin-row" key={draft.id}>
        <div><strong>{draft.tool_translations.find((item) => item.locale === "en")?.name ?? draft.slug}</strong><small>{draft.slug}</small></div>
        <button type="button" disabled={busy} onClick={() => publishDraft(draft.slug)}>Publish after review</button>
      </div>)}
    </section>}
    {message && <p role="status" className="admin-message">{message}</p>}
  </main>;
}
