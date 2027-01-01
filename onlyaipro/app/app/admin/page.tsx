"use client";

import Link from "next/link";
import { Suspense, useEffect, useMemo, useState } from "react";
import { useSearchParams } from "next/navigation";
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

const labels = { en: {title:"Catalog administration",signin:"Administrator sign in",email:"Email",password:"Password",login:"Sign in",wait:"Please wait…",queue:"Draft review queue",empty:"No unpublished drafts waiting for review.",loading:"Loading drafts…",loadError:"Could not load the draft review queue.",draft:"New tool draft",slug:"Tool slug",website:"Official website URL",source:"Official evidence URL",category:"Category slug",tasks:"Task slugs (comma separated)",tagline:"Tagline",description:"Description",save:"Save unpublished draft",saving:"Saving…",publish:"Publish after review",signout:"Sign out",lead:"Only approved administrator accounts can create draft listings. New records remain unpublished until separately reviewed.",unauthorized:"This account is not authorized."}, fr:{title:"Administration du catalogue",signin:"Connexion administrateur",email:"E-mail",password:"Mot de passe",login:"Se connecter",wait:"Veuillez patienter…",queue:"File de validation des brouillons",empty:"Aucun brouillon en attente de validation.",loading:"Chargement des brouillons…",loadError:"Impossible de charger les brouillons.",draft:"Brouillon de nouvel outil",slug:"Identifiant de l’outil",website:"URL du site officiel",source:"URL de la source officielle",category:"Identifiant de catégorie",tasks:"Identifiants des tâches (séparés par des virgules)",tagline:"Slogan",description:"Description",save:"Enregistrer le brouillon",saving:"Enregistrement…",publish:"Publier après validation",signout:"Se déconnecter",lead:"Seuls les administrateurs autorisés peuvent créer des brouillons. Toute nouvelle fiche reste non publiée jusqu’à sa validation.",unauthorized:"Ce compte n’est pas autorisé."}, ar:{title:"إدارة الكتالوج",signin:"دخول المدير",email:"البريد الإلكتروني",password:"كلمة المرور",login:"تسجيل الدخول",wait:"يرجى الانتظار…",queue:"قائمة مراجعة المسودات",empty:"لا توجد مسودات بانتظار المراجعة.",loading:"جارٍ تحميل المسودات…",loadError:"تعذر تحميل قائمة المسودات.",draft:"مسودة أداة جديدة",slug:"المعرّف المختصر للأداة",website:"رابط الموقع الرسمي",source:"رابط المصدر الرسمي",category:"معرّف التصنيف",tasks:"معرّفات المهام (مفصولة بفواصل)",tagline:"عبارة تعريفية",description:"الوصف",save:"حفظ المسودة دون نشر",saving:"جارٍ الحفظ…",publish:"النشر بعد المراجعة",signout:"تسجيل الخروج",lead:"يمكن للمديرين المعتمدين فقط إنشاء مسودات الأدوات، وتظل غير منشورة إلى حين مراجعتها.",unauthorized:"هذا الحساب غير مخوّل."}} as const;

function AdminContent() {
  const params = useSearchParams();
  const requested = params.get("locale") ?? "en";
  const locale = (["en","fr","ar"].includes(requested) ? requested : "en") as keyof typeof labels;
  const t = labels[locale];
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
  const [queueLoading, setQueueLoading] = useState(false);

  useEffect(() => {
    if (!authClient) return;
    authClient.auth.getSession().then(({ data }) => setSession(data.session));
    const { data } = authClient.auth.onAuthStateChange((_event, nextSession) => setSession(nextSession));
    return () => data.subscription.unsubscribe();
  }, []);

  const isAdmin = useMemo(() => session?.user.app_metadata?.role === "admin", [session]);

  useEffect(() => {
    if (!session || !isAdmin) { setDrafts([]); setQueueLoading(false); return; }
    let active = true;
    setQueueLoading(true);
    fetch("/api/admin/tools", { headers: { Authorization: `Bearer ${session.access_token}` }, cache: "no-store" })
      .then(async (response) => { const payload = await response.json() as { drafts?: DraftListing[] }; if (!response.ok) throw new Error(t.loadError); if (active) setDrafts(payload.drafts ?? []); })
      .catch(() => { if (active) setMessage(t.loadError); })
      .finally(() => { if (active) setQueueLoading(false); });
    return () => { active = false; };
  }, [session, isAdmin, t.loadError]);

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

  return <main lang={locale} dir={locale === "ar" ? "rtl" : "ltr"} className="content-page admin-page">
    <Link href={`/?locale=${locale}`}>← OnlyAiPro</Link>
    <span className="kicker">{locale === "ar" ? "مساحة عمل خاصة" : locale === "fr" ? "ESPACE PRIVÉ" : "PRIVATE WORKSPACE"}</span>
    <h1>{t.title}</h1>
    <p className="lead">{t.lead}</p>
    {session && isAdmin && <p><Link href="/admin/solutions">Open Solution Studio blueprint library →</Link> · <Link href="/admin/integrations">Open integration registry →</Link> · <Link href="/admin/service-rates">Open service price book →</Link></p>}
    {!session ? <form className="admin-form detail-panel" onSubmit={signIn}>
      <h2>{t.signin}</h2>
      <label>{t.email}<input type="email" autoComplete="username" required value={email} onChange={(e) => setEmail(e.target.value)} /></label>
      <label>{t.password}<input type="password" autoComplete="current-password" required value={password} onChange={(e) => setPassword(e.target.value)} /></label>
      <button className="primary-link" disabled={busy}>{busy ? t.wait : t.login}</button>
    </form> : !isAdmin ? <section className="detail-panel"><p>{t.unauthorized}</p></section> : <form className="admin-form detail-panel" onSubmit={saveDraft}>
      <div className="admin-row"><h2>{t.draft}</h2><button type="button" onClick={() => authClient?.auth.signOut()}>{t.signout}</button></div>
      <label>{t.slug}<input required pattern="[a-z0-9]+(-[a-z0-9]+)*" value={slug} onChange={(e) => setSlug(e.target.value)} placeholder="example-tool" /></label>
      <label>{t.website}<input type="url" required value={websiteUrl} onChange={(e) => setWebsiteUrl(e.target.value)} placeholder="https://example.com" /></label>
      <label>{t.source}<input type="url" required value={sourceUrl} onChange={(e) => setSourceUrl(e.target.value)} placeholder="https://example.com/product" /></label>
      <label>{t.category}<input required value={categorySlug} onChange={(e) => setCategorySlug(e.target.value)} /></label>
      <label>{t.tasks}<input required value={taskSlugs} onChange={(e) => setTaskSlugs(e.target.value)} /></label>
      {(["en", "fr", "ar"] as const).map((locale) => <fieldset key={locale}>
        <legend>{locale.toUpperCase()} content</legend>
        <label>{locale === "ar" ? "الاسم" : locale === "fr" ? "Nom" : "Name"}<input required value={translations[locale].name} onChange={(e) => setTranslations((old) => ({ ...old, [locale]: { ...old[locale], name: e.target.value } }))} /></label>
        <label>{t.tagline}<input required value={translations[locale].tagline} onChange={(e) => setTranslations((old) => ({ ...old, [locale]: { ...old[locale], tagline: e.target.value } }))} /></label>
        <label>{t.description}<textarea required rows={4} value={translations[locale].description} onChange={(e) => setTranslations((old) => ({ ...old, [locale]: { ...old[locale], description: e.target.value } }))} /></label>
      </fieldset>)}
      <button className="primary-link" disabled={busy}>{busy ? t.saving : t.save}</button>
    </form>}
    {session && isAdmin && <section className="detail-panel admin-queue">
      <h2>{t.queue}</h2>
      {queueLoading ? <p>{t.loading}</p> : !drafts.length ? <p>{t.empty}</p> : drafts.map((draft) => <div className="admin-row" key={draft.id}>
        <div><strong>{draft.tool_translations.find((item) => item.locale === "en")?.name ?? draft.slug}</strong><small>{draft.slug}</small></div>
        <button type="button" disabled={busy} onClick={() => publishDraft(draft.slug)}>{t.publish}</button>
      </div>)}
    </section>}
    {message && <p role="status" className="admin-message">{message}</p>}
  </main>;
}

export default function AdminPage() { return <Suspense fallback={<main className="content-page">{labels.en.title}</main>}><AdminContent /></Suspense>; }
