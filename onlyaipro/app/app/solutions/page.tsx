"use client";

import Link from "next/link";
import { useCallback, useEffect, useState, type FormEvent } from "react";
import { createClient, type Session } from "@supabase/supabase-js";
import { getClarifyingQuestions } from "@/lib/solution-architect";

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
const authClient = url && key
  ? createClient(url, key, { auth: { persistSession: true, autoRefreshToken: true } })
  : null;

type Locale = "en" | "fr" | "ar";
type ConceptPreviewView = { kind: "concept"; title: string; summary: string; steps: Array<{ number: number; title: string; description: string }>; costs: Array<{ title: string; provider: string; amount: number | null; currency: string; interval: string }>; limitations: string[]; disclaimer: string };
type SavedPreview = { id: string; status: string; preview_url: string | null; test_report: { result?: string; test_type?: string; preview_provider?: string; preview?: ConceptPreviewView }; limitations: string[]; expires_at: string | null; updated_at: string };
type SavedProject = { id: string; project_name: string; status: string; updated_at: string };
type SavedProposal = { id: string; option_key: string; title: string; summary: string; status: string; cost_status: string; currency: string; estimated_days_min: number | null; estimated_days_max: number | null; total_setup_amount: number | null; recurring_monthly_amount: number | null; annual_billed_total: number | null; proposal_line_items: ProposalLine[]; solution_previews: SavedPreview[]; customer_projects: SavedProject[] };
type SavedRequest = { id: string; request_title: string; request_description?: string; business_type?: string | null; locale?: Locale; requirements?: Record<string, string>; status: string; created_at: string; solution_proposals?: SavedProposal[] };
type ProposalLine = { id: string; line_type: string; title: string; provider_name: string | null; amount: number | null; currency: string; billing_interval: string; verification: string; source_url: string | null };
type Proposal = { id: string; option_key: string; title: string; summary: string; estimated_days_min: number; estimated_days_max: number; currency: string; total_setup_amount: number; recurring_monthly_amount: number; annual_billed_total: number; status: string; lines: ProposalLine[] };
type IntakeResult = { request: { id: string; request_title: string; status: string; created_at: string }; questions: string[]; agent_mode: "model_assisted" | "guided_intake"; notice: string };
const copy = {
  en: {
    back:"← OnlyAiPro", kicker:"SOLUTION STUDIO", title:"Start with the outcome you need.",
    lead:"Describe the work you want done. OnlyAiPro will clarify the requirements before proposing a solution. You stay in control of every choice.",
    email:"Email", password:"Password", signIn:"Sign in", signUp:"Create customer account", switchSignUp:"New here? Create an account", switchSignIn:"Already have an account? Sign in",
    titleField:"What should we call this project?", business:"Business type", businessPlaceholder:"e.g. Clinic, online store, agency", description:"Describe what you want to achieve", descPlaceholder:"Explain the current process, what should change, who will use the system, and any tools you already use. Do not include patient or other sensitive personal data.",
    locale:"Language", submit:"Save request and clarify scope", saving:"Saving…", signOut:"Sign out", authRequired:"Sign in or create an account to save your request in your private workspace.",
    questions:"A few questions to define the scope", answers:"Your answers", saveAnswers:"Save answers", saved:"Your saved requests", empty:"No saved requests yet.",
    guidedMode:"Guided intake is active. No external AI provider is configured, so your description is not sent to a model.",
    modelMode:"AI-assisted clarification is active using the provider you consented to.",
    generatePreview:"Generate concept preview", generatingPreview:"Generating preview…", previewBuilding:"Concept preview is being prepared.", conceptOnly:"Concept preview only — not a live application or connected integration.",
    approve:"Approve scope and create project", approving:"Creating project…", approved:"Project created in your workspace. Payment is not activated.", approvalNeedsPreview:"Approval is available only after a current preview passes its acceptance tests.", approvalNeedsSandbox:"This is a concept preview only. Customer approval stays locked until an isolated sandbox preview passes server-side acceptance tests.",
    note:"No purchase or paid service is activated here. This first release saves the brief and clarifies scope; it does not yet generate a final quote or claim integrations have passed testing.",
    aiConsent:"I consent to sending this project description to the configured AI provider for analysis. If no provider is configured, the request stays in guided mode.",
    privacy:"Privacy note: do not enter real patient records, health details, passwords, payment data, or API keys.",
    setup:"Customer sign-in is not configured yet. The service needs its Supabase public URL and publishable key.",
    authError:"Authentication failed. Check your details and try again.", success:"Request saved in your private workspace.", answersSaved:"Your answers were saved.", loading:"Loading…", error:"Something went wrong. Please try again."
  },
  fr: {
    back:"← OnlyAiPro", kicker:"STUDIO DE SOLUTIONS", title:"Commencez par le résultat souhaité.",
    lead:"Décrivez le travail à réaliser. OnlyAiPro clarifiera les besoins avant de proposer une solution. Vous gardez le contrôle de chaque décision.",
    email:"E-mail", password:"Mot de passe", signIn:"Se connecter", signUp:"Créer un compte client", switchSignUp:"Nouveau ? Créez un compte", switchSignIn:"Déjà inscrit ? Connectez-vous",
    titleField:"Comment nommer ce projet ?", business:"Type d'activité", businessPlaceholder:"Ex. : clinique, boutique en ligne, agence", description:"Décrivez votre objectif", descPlaceholder:"Expliquez le processus actuel, le résultat souhaité, les utilisateurs et les outils existants. N'incluez aucune donnée personnelle sensible.",
    locale:"Langue", submit:"Enregistrer et préciser le besoin", saving:"Enregistrement…", signOut:"Déconnexion", authRequired:"Connectez-vous ou créez un compte pour enregistrer votre demande dans votre espace privé.",
    questions:"Quelques questions pour définir le périmètre", answers:"Vos réponses", saveAnswers:"Enregistrer les réponses", saved:"Vos demandes enregistrées", empty:"Aucune demande enregistrée.",
    guidedMode:"Le mode guidé est actif. Aucun fournisseur d'IA externe n'est configuré ; votre description n'est donc pas envoyée à un modèle.",
    modelMode:"La clarification assistée par IA est active avec le fournisseur auquel vous avez consenti.",
    generatePreview:"Générer un aperçu conceptuel", generatingPreview:"Génération de l'aperçu…", previewBuilding:"L'aperçu conceptuel est en préparation.", conceptOnly:"Aperçu conceptuel uniquement — application non opérationnelle et intégrations non connectées.",
    approve:"Approuver le périmètre et créer le projet", approving:"Création du projet…", approved:"Projet créé dans votre espace. Aucun paiement n'est activé.", approvalNeedsPreview:"L'approbation nécessite un aperçu actuel dont les tests d'acceptation ont réussi.", approvalNeedsSandbox:"Cet aperçu est conceptuel. L'approbation reste verrouillée jusqu'à la réussite des tests serveur dans un environnement isolé.",
    note:"Aucun achat ni service payant n'est activé ici. Cette première version enregistre le besoin et le clarifie ; elle ne génère pas encore de devis final et ne prétend pas que les intégrations ont été testées.",
    aiConsent:"J'accepte l'envoi de cette description au fournisseur d'IA configuré pour analyse. Sans fournisseur configuré, la demande reste en mode guidé.",
    privacy:"Confidentialité : n'ajoutez aucun dossier patient, détail médical, mot de passe, donnée bancaire ou clé API.",
    setup:"La connexion client n'est pas configurée. L'URL Supabase et la clé publique sont nécessaires.",
    authError:"Échec de l'authentification. Vérifiez vos informations.", success:"Demande enregistrée dans votre espace privé.", answersSaved:"Vos réponses ont été enregistrées.", loading:"Chargement…", error:"Une erreur est survenue. Réessayez."
  },
  ar: {
    back:"← OnlyAiPro", kicker:"استوديو الحلول", title:"ابدأ بالنتيجة التي تحتاج إليها.",
    lead:"اشرح العمل الذي تريد إنجازه. ستحدد OnlyAiPro احتياجاتك وتطرح الأسئلة الضرورية قبل اقتراح الحل. القرار النهائي يبقى لك.",
    email:"البريد الإلكتروني", password:"كلمة المرور", signIn:"تسجيل الدخول", signUp:"إنشاء حساب عميل", switchSignUp:"مستخدم جديد؟ أنشئ حساباً", switchSignIn:"لديك حساب؟ سجّل الدخول",
    titleField:"ما اسم المشروع؟", business:"نوع النشاط", businessPlaceholder:"مثال: عيادة، متجر إلكتروني، وكالة", description:"اشرح النتيجة التي تريد تحقيقها", descPlaceholder:"اشرح طريقة العمل الحالية، وما تريد تغييره، ومن سيستخدم النظام، والأدوات التي تستعملها حالياً. لا تكتب بيانات مرضى أو معلومات شخصية حساسة.",
    locale:"اللغة", submit:"حفظ الطلب وتحديد الاحتياجات", saving:"جارٍ الحفظ…", signOut:"تسجيل الخروج", authRequired:"سجّل الدخول أو أنشئ حساباً لحفظ طلبك في مساحة عملك الخاصة.",
    questions:"بعض الأسئلة لتحديد نطاق العمل", answers:"إجاباتك", saveAnswers:"حفظ الإجابات", saved:"طلباتك المحفوظة", empty:"لا توجد طلبات محفوظة بعد.",
    guidedMode:"وضع التوجيه الأساسي نشط. لا يوجد مزود ذكاء اصطناعي خارجي مهيأ، لذلك لا يُرسل وصفك إلى أي نموذج.",
    modelMode:"تحليل الاحتياجات بمساعدة الذكاء الاصطناعي نشط باستخدام المزود الذي وافقت عليه.",
    generatePreview:"إنشاء معاينة تصورية", generatingPreview:"جارٍ إنشاء المعاينة…", previewBuilding:"جارٍ إعداد المعاينة التصورية.", conceptOnly:"معاينة تصورية فقط؛ ليست تطبيقاً يعمل فعلياً ولا تتضمن تكاملات متصلة.",
    approve:"أوافق على نطاق الحل وأنشئ المشروع", approving:"جارٍ إنشاء المشروع…", approved:"تم إنشاء المشروع في مساحة عملك. لم يتم تفعيل أي دفع.", approvalNeedsPreview:"تظهر الموافقة بعد نجاح اختبارات المعاينة الحالية فقط.", approvalNeedsSandbox:"هذه معاينة تصورية فقط. تبقى موافقة العميل مقفلة حتى تنجح اختبارات القبول على معاينة فعلية معزولة من جهة الخادم.",
    note:"لا يتم هنا شراء أي خدمة أو تفعيل أي اشتراك مدفوع. هذه النسخة الأولية تحفظ الطلب وتوضح الاحتياجات؛ ولا تقدم بعد عرض سعر نهائياً أو تدّعي نجاح اختبارات التكامل.",
    aiConsent:"أوافق على إرسال وصف المشروع إلى مزود الذكاء الاصطناعي المهيأ لتحليله. إذا لم يكن هناك مزود مهيأ، يبقى الطلب في وضع التوجيه الأساسي.",
    privacy:"تنبيه الخصوصية: لا تدخل ملفات مرضى حقيقية أو تفاصيل صحية أو كلمات مرور أو بيانات دفع أو مفاتيح API.",
    setup:"تسجيل حسابات العملاء غير مهيأ بعد. يلزم إعداد رابط Supabase ومفتاح النشر العام.",
    authError:"تعذر تسجيل الدخول. تحقق من بياناتك وحاول مجدداً.", success:"تم حفظ الطلب في مساحة عملك الخاصة.", answersSaved:"تم حفظ إجاباتك.", loading:"جارٍ التحميل…", error:"حدث خطأ. حاول مرة أخرى."
  }
} as const;

export default function SolutionsPage() {
  const [locale, setLocale] = useState<Locale>("en");
  const [session, setSession] = useState<Session | null>(null);
  const [isSignUp, setIsSignUp] = useState(false);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [title, setTitle] = useState("");
  const [businessType, setBusinessType] = useState("");
  const [description, setDescription] = useState("");
  const [aiConsent, setAiConsent] = useState(false);
  const [questions, setQuestions] = useState<string[]>([]);
  const [agentMode, setAgentMode] = useState<"model_assisted" | "guided_intake">("guided_intake");
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const [requestId, setRequestId] = useState("");
  const [proposals, setProposals] = useState<Proposal[]>([]);
  const [proposalMessage, setProposalMessage] = useState("");
  const [selectedProposalId, setSelectedProposalId] = useState("");
  const [saved, setSaved] = useState<SavedRequest[]>([]);
  const [busy, setBusy] = useState(false);
  const [approvingProposalId, setApprovingProposalId] = useState("");
  const [generatingPreviewProposalId, setGeneratingPreviewProposalId] = useState("");
  const [message, setMessage] = useState("");
  const t = copy[locale];
  const rtl = locale === "ar";

  const refreshPortfolio = useCallback(async (accessToken: string) => {
    const response = await fetch("/api/solutions/portfolio", {
      headers: { Authorization: `Bearer ${accessToken}` },
      cache: "no-store"
    });
    const payload = await response.json() as { requests?: SavedRequest[] };
    if (response.ok) setSaved(payload.requests ?? []);
  }, []);

  useEffect(() => {
    const requested = new URLSearchParams(window.location.search).get("locale");
    if (requested && ["en","fr","ar"].includes(requested)) setLocale(requested as Locale);
    if (!authClient) return;
    authClient.auth.getSession().then(({ data }) => setSession(data.session));
    const { data } = authClient.auth.onAuthStateChange((_event, next) => setSession(next));
    return () => data.subscription.unsubscribe();
  }, []);

  useEffect(() => {
    if (!session) { setSaved([]); return; }
    refreshPortfolio(session.access_token).catch(() => setMessage(t.error));
  }, [session, t.error, refreshPortfolio]);

  async function authenticate(event: FormEvent) {
    event.preventDefault();
    if (!authClient) return setMessage(t.setup);
    setBusy(true); setMessage("");
    const result = isSignUp
      ? await authClient.auth.signUp({ email, password })
      : await authClient.auth.signInWithPassword({ email, password });
    if (result.error) setMessage(t.authError);
    else if (isSignUp && !result.data.session) setMessage(locale === "ar" ? "تحقق من بريدك الإلكتروني لتأكيد الحساب، ثم سجّل الدخول." : locale === "fr" ? "Vérifiez votre e-mail pour confirmer votre compte, puis connectez-vous." : "Check your email to confirm your account, then sign in.");
    else setMessage(locale === "ar" ? "تم تسجيل الدخول." : locale === "fr" ? "Connexion réussie." : "Signed in.");
    setBusy(false);
  }

  async function submitIntake(event: FormEvent) {
    event.preventDefault();
    if (!session) return setMessage(t.authRequired);
    setBusy(true); setMessage("");
    try {
      const response = await fetch("/api/solutions/intake", {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${session.access_token}` },
        body: JSON.stringify({ title, business_type: businessType, description, locale, ai_processing_consent: aiConsent })
      });
      const payload = await response.json() as IntakeResult & { error?: string };
      if (!response.ok) throw new Error(payload.error ?? t.error);
      setRequestId(payload.request.id);
      setProposals([]); setProposalMessage(""); setSelectedProposalId("");
      setQuestions(payload.questions);
      setAgentMode(payload.agent_mode);
      setAnswers({});
      setSaved((current) => [payload.request as SavedRequest, ...current]);
      setMessage(t.success);
    } catch (error) {
      setMessage(error instanceof Error ? error.message : t.error);
    } finally { setBusy(false); }
  }

  async function saveAnswers(event: FormEvent) {
    event.preventDefault();
    if (!session || !requestId) return;
    setBusy(true); setMessage("");
    try {
      const response = await fetch("/api/solutions/intake", {
        method: "PATCH",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${session.access_token}` },
        body: JSON.stringify({ request_id: requestId, answers })
      });
      const payload = await response.json() as { error?: string };
      if (!response.ok) throw new Error(payload.error ?? t.error);
      setMessage(t.answersSaved);
    } catch (error) {
      setMessage(error instanceof Error ? error.message : t.error);
    } finally { setBusy(false); }
  }

  function openSavedRequest(item: SavedRequest) {
    const savedLocale = item.locale && ["en", "fr", "ar"].includes(item.locale) ? item.locale : locale;
    const existingAnswers = item.requirements && typeof item.requirements === "object" ? item.requirements : {};
    const restoredProposals: Proposal[] = (item.solution_proposals ?? []).map((proposal) => ({
      id: proposal.id,
      option_key: proposal.option_key,
      title: proposal.title,
      summary: proposal.summary,
      estimated_days_min: proposal.estimated_days_min ?? 0,
      estimated_days_max: proposal.estimated_days_max ?? 0,
      currency: proposal.currency,
      total_setup_amount: proposal.total_setup_amount ?? 0,
      recurring_monthly_amount: proposal.recurring_monthly_amount ?? 0,
      annual_billed_total: proposal.annual_billed_total ?? 0,
      status: proposal.status,
      lines: proposal.proposal_line_items
    }));
    setLocale(savedLocale);
    setRequestId(item.id);
    setTitle(item.request_title);
    setBusinessType(item.business_type ?? "");
    setDescription(item.request_description ?? "");
    setAnswers(existingAnswers);
    setQuestions(restoredProposals.length > 0 ? [] : Object.keys(existingAnswers).length > 0
      ? Object.keys(existingAnswers)
      : getClarifyingQuestions({
          description: item.request_description ?? "",
          businessType: item.business_type ?? "",
          locale: savedLocale
        }));
    setProposals(restoredProposals);
    setSelectedProposalId(restoredProposals.find((proposal) => proposal.status === "selected")?.id ?? "");
    setProposalMessage("");
    setMessage("");
  }

  async function generateProposals() {
    if (!session || !requestId) return;
    setBusy(true); setProposalMessage("");
    try {
      const response = await fetch("/api/solutions/proposals", {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${session.access_token}` },
        body: JSON.stringify({ request_id: requestId })
      });
      const payload = await response.json() as { proposals?: Proposal[]; message?: string; error?: string };
      if (!response.ok) throw new Error(payload.error ?? t.error);
      setProposals(payload.proposals ?? []);
      setProposalMessage(payload.message ?? t.error);
      await refreshPortfolio(session.access_token);
    } catch (error) {
      setProposalMessage(error instanceof Error ? error.message : t.error);
    } finally { setBusy(false); }
  }

  async function selectOption(proposalId: string) {
    if (!session) return;
    setBusy(true); setProposalMessage("");
    try {
      const response = await fetch("/api/solutions/select", {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${session.access_token}` },
        body: JSON.stringify({ proposal_id: proposalId })
      });
      const payload = await response.json() as { message?: string; error?: string };
      if (!response.ok) throw new Error(payload.error ?? t.error);
      setSelectedProposalId(proposalId);
      setProposalMessage(payload.message ?? t.error);
      await refreshPortfolio(session.access_token);
    } catch (error) {
      setProposalMessage(error instanceof Error ? error.message : t.error);
    } finally { setBusy(false); }
  }

  async function generatePreview(proposalId: string) {
    if (!session) return setMessage(t.authRequired);
    setGeneratingPreviewProposalId(proposalId); setMessage("");
    try {
      const response = await fetch("/api/solutions/previews", {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${session.access_token}` },
        body: JSON.stringify({ proposal_id: proposalId })
      });
      const payload = await response.json() as { error?: string };
      if (!response.ok) throw new Error(payload.error ?? t.error);
      setMessage(t.conceptOnly);
      await refreshPortfolio(session.access_token);
    } catch (error) {
      setMessage(error instanceof Error ? error.message : t.error);
    } finally { setGeneratingPreviewProposalId(""); }
  }

  async function approveProposal(proposalId: string) {
    if (!session) return setMessage(t.authRequired);
    setApprovingProposalId(proposalId); setMessage("");
    try {
      const response = await fetch("/api/solutions/approve", {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${session.access_token}` },
        body: JSON.stringify({ proposal_id: proposalId })
      });
      const payload = await response.json() as { error?: string; project_id?: string };
      if (!response.ok) throw new Error(payload.error ?? t.error);
      setMessage(t.approved);
      await refreshPortfolio(session.access_token);
    } catch (error) {
      setMessage(error instanceof Error ? error.message : t.error);
    } finally { setApprovingProposalId(""); }
  }

  return <main className={`content-page solution-page ${rtl ? "rtl" : ""}`} dir={rtl ? "rtl" : "ltr"} lang={locale}>
    <Link href={`/?locale=${locale}`}>{t.back}</Link>
    <div className="solution-heading"><span className="kicker">{t.kicker}</span><h1>{t.title}</h1><p className="lead">{t.lead}</p></div>
    <div className="solution-locale"><label>{t.locale}<select value={locale} onChange={(event) => setLocale(event.target.value as Locale)}><option value="en">English</option><option value="fr">Français</option><option value="ar">العربية</option></select></label></div>
    <section className="detail-panel solution-panel">
      {!session ? <>
        <h2>{t.authRequired}</h2>
        <form className="admin-form" onSubmit={authenticate}>
          <label>{t.email}<input type="email" autoComplete="username" required value={email} onChange={(event) => setEmail(event.target.value)} /></label>
          <label>{t.password}<input type="password" autoComplete={isSignUp ? "new-password" : "current-password"} minLength={8} required value={password} onChange={(event) => setPassword(event.target.value)} /></label>
          <button className="primary-link" disabled={busy}>{busy ? t.saving : isSignUp ? t.signUp : t.signIn}</button>
          <button className="solution-switch" type="button" onClick={() => setIsSignUp((value) => !value)}>{isSignUp ? t.switchSignIn : t.switchSignUp}</button>
        </form>
      </> : <>
        <div className="admin-row"><h2>{t.titleField}</h2><button type="button" onClick={() => authClient?.auth.signOut()}>{t.signOut}</button></div>
        <form className="admin-form" onSubmit={submitIntake}>
          <label>{t.titleField}<input required minLength={3} maxLength={160} value={title} onChange={(event) => setTitle(event.target.value)} /></label>
          <label>{t.business}<input maxLength={80} placeholder={t.businessPlaceholder} value={businessType} onChange={(event) => setBusinessType(event.target.value)} /></label>
          <label>{t.description}<textarea required minLength={20} maxLength={6000} rows={7} placeholder={t.descPlaceholder} value={description} onChange={(event) => setDescription(event.target.value)} /></label>
          <label className="solution-consent"><input type="checkbox" checked={aiConsent} onChange={(event) => setAiConsent(event.target.checked)} /> <span>{t.aiConsent}</span></label>
          <button className="primary-link" disabled={busy}>{busy ? t.saving : t.submit}</button>
        </form>
      </>}
    </section>
    {questions.length > 0 && <section className="detail-panel solution-panel">
      <h2>{t.questions}</h2>
      <p className="solution-agent-mode">{agentMode === "model_assisted" ? t.modelMode : t.guidedMode}</p>
      <form className="admin-form" onSubmit={saveAnswers}>
        {questions.map((question) => <label key={question}>{question}<textarea rows={2} value={answers[question] ?? ""} onChange={(event) => setAnswers((current) => ({ ...current, [question]: event.target.value }))} /></label>)}
        <button className="primary-link" disabled={busy}>{busy ? t.saving : t.saveAnswers}</button>
      </form>
    </section>}
    {questions.length > 0 && <section className="detail-panel solution-panel">
      <h2>{locale === "ar" ? "الخطوة التالية: البحث عن حلول موثّقة" : locale === "fr" ? "Étape suivante : rechercher des solutions vérifiées" : "Next: find verified solution options"}</h2>
      <p>{locale === "ar" ? "بعد حفظ إجاباتك، يفحص المحرك مكتبة الحلول التي اجتازت الاختبار والأسعار الموثّقة. إذا لم يجد حلاً صالحاً، لن يخترع سعراً أو موعداً." : locale === "fr" ? "Après l'enregistrement, le moteur vérifie les solutions testées et les prix documentés. S'il ne trouve aucune option fiable, il n'invente ni prix ni délai." : "After saving your answers, the engine checks the tested solution library and verified prices. If no eligible option exists, it will not invent a price or delivery date."}</p>
      <button className="primary-link" type="button" disabled={busy || proposals.length > 0} onClick={generateProposals}>{busy ? t.saving : proposals.length > 0 ? (locale === "ar" ? "العروض محفوظة أدناه" : locale === "fr" ? "Options déjà enregistrées ci-dessous" : "Options already saved below") : (locale === "ar" ? "اعرض الحلول المتاحة" : locale === "fr" ? "Afficher les solutions disponibles" : "Find available solutions")}</button>
      {proposalMessage && <p role="status" className="admin-message">{proposalMessage}</p>}
      {proposals.map((proposal) => <article className="solution-option" key={proposal.id}>
        <div className="admin-row"><span className="kicker">{proposal.option_key.toUpperCase()}</span><strong>{proposal.estimated_days_min}–{proposal.estimated_days_max} {locale === "ar" ? "أيام" : locale === "fr" ? "jours" : "days"}</strong></div>
        <h3>{proposal.title}</h3><p>{proposal.summary}</p>
        <div className="data-row"><span>{locale === "ar" ? "تكلفة الإعداد" : locale === "fr" ? "Frais de mise en place" : "One-time setup"}</span><strong>{proposal.total_setup_amount} {proposal.currency}</strong></div>
        <div className="data-row"><span>{locale === "ar" ? "التكلفة الشهرية المكافئة" : locale === "fr" ? "Équivalent mensuel récurrent" : "Monthly recurring equivalent"}</span><strong>{proposal.recurring_monthly_amount} {proposal.currency}</strong></div>
        {proposal.annual_billed_total > 0 && <div className="data-row"><span>{locale === "ar" ? "اشتراكات تُدفع سنوياً" : locale === "fr" ? "Abonnements facturés annuellement" : "Annual-billed subscriptions"}</span><strong>{proposal.annual_billed_total} {proposal.currency}/year</strong></div>}
        <h4>{locale === "ar" ? "تفاصيل التكلفة" : locale === "fr" ? "Détail des coûts" : "Cost breakdown"}</h4>
        {proposal.lines.map((line) => <div className="data-row" key={line.id}><span>{line.title}<small>{line.provider_name} · {line.billing_interval}</small>{line.source_url && <a href={line.source_url} target="_blank" rel="noreferrer">Source ↗</a>}</span><strong>{line.amount ?? "—"} {line.currency}</strong></div>)}
        <button className="primary-link" type="button" disabled={busy || Boolean(selectedProposalId)} onClick={() => selectOption(proposal.id)}>{selectedProposalId === proposal.id ? (locale === "ar" ? "تم اختيار هذا الحل" : locale === "fr" ? "Option sélectionnée" : "Selected") : (locale === "ar" ? "اختيار هذا الحل" : locale === "fr" ? "Choisir cette solution" : "Select this option")}</button>
      </article>)}
      {selectedProposalId && <p className="solution-preview-pending">{locale === "ar" ? "اختيارك محفوظ. لا يمكن الدفع قبل إنشاء معاينة عملية واجتياز اختبارات القبول." : locale === "fr" ? "Votre choix est enregistré. Aucun paiement n'est possible avant la création d'un aperçu fonctionnel et la réussite des tests d'acceptation." : "Your choice is saved. Payment remains disabled until a working preview is available and acceptance tests pass."}</p>}
    </section>}
    {session && <section className="detail-panel solution-panel">
      <h2>{t.saved}</h2>
      {saved.length ? saved.map((item) => <article className="solution-history" key={item.id}>
        <div className="data-row"><strong>{item.request_title}</strong><small>{item.status}</small></div>
        <button className="solution-switch" type="button" onClick={() => openSavedRequest(item)}>{locale === "ar" ? "فتح الطلب ومتابعته" : locale === "fr" ? "Ouvrir et reprendre la demande" : "Open and resume request"}</button>
        {(item.solution_proposals ?? []).map((proposal) => <div className="solution-history-proposal" key={proposal.id}>
          <div className="data-row"><span>{proposal.title}<small>{proposal.option_key.toUpperCase()} · {proposal.status} · {proposal.cost_status}</small></span>
            <strong>{proposal.total_setup_amount === null ? "—" : `${proposal.total_setup_amount} ${proposal.currency}`}</strong></div>
          <div className="data-row"><span>{locale === "ar" ? "التكلفة الشهرية" : locale === "fr" ? "Coût mensuel" : "Monthly cost"}</span><strong>{proposal.recurring_monthly_amount ?? "—"} {proposal.currency}</strong></div>
          {proposal.proposal_line_items.map((line) => <div className="data-row solution-history-line" key={line.id}><span>{line.title}<small>{line.provider_name ?? line.line_type} · {line.verification}</small>{line.source_url && <a href={line.source_url} target="_blank" rel="noreferrer">Source ↗</a>}</span><strong>{line.amount ?? "—"} {line.currency}/{line.billing_interval}</strong></div>)}
          {proposal.solution_previews.map((preview) => <div className="solution-history-state" key={preview.id}>
            <strong>{locale === "ar" ? "المعاينة التصورية" : locale === "fr" ? "Aperçu conceptuel" : "Concept preview"}: {preview.status}</strong>
            {preview.preview_url && <a href={preview.preview_url} target="_blank" rel="noreferrer">{locale === "ar" ? "فتح صفحة المعاينة" : locale === "fr" ? "Ouvrir la page d'aperçu" : "Open preview page"} ↗</a>}
            {preview.test_report.preview && <div className="solution-concept-preview">
              <h4>{preview.test_report.preview.title}</h4>
              <p>{preview.test_report.preview.summary}</p>
              <small>{preview.test_report.preview.disclaimer}</small>
              <ol>{preview.test_report.preview.steps.map((step) => <li key={step.number}><strong>{step.title}</strong><span>{step.description}</span></li>)}</ol>
              {preview.test_report.preview.costs.length > 0 && <div className="solution-history-lines">
                {preview.test_report.preview.costs.map((line, index) => <div className="data-row" key={index}><span>{line.title}<small>{line.provider} · {line.interval}</small></span><strong>{line.amount === null ? "—" : line.amount} {line.currency}</strong></div>)}
              </div>}
            </div>}
            {preview.limitations?.length > 0 && <small>{preview.limitations.join(" · ")}</small>}
            {proposal.status === "selected" && (["not_started","failed","expired"].includes(preview.status) || (preview.status === "ready" && (!preview.expires_at || new Date(preview.expires_at).getTime() <= Date.now()))) &&
              <button className="primary-link" type="button" disabled={Boolean(generatingPreviewProposalId) || busy} onClick={() => generatePreview(proposal.id)}>
                {generatingPreviewProposalId === proposal.id ? t.generatingPreview : t.generatePreview}
              </button>}
            {proposal.status === "selected" && preview.status === "building" && <small>{t.previewBuilding}</small>}
            {proposal.status === "selected" && preview.status === "ready" && preview.test_report?.test_type !== "sandbox_acceptance" &&
              <small role="status">{t.approvalNeedsSandbox}</small>}
            {proposal.status === "selected" && preview.status === "ready" && preview.test_report?.result === "passed" && preview.test_report?.test_type === "sandbox_acceptance" && preview.test_report?.preview_provider === "sandbox" && (preview.expires_at && new Date(preview.expires_at).getTime() > Date.now()) && proposal.customer_projects.length === 0 &&
              <button className="primary-link" type="button" disabled={Boolean(approvingProposalId) || busy} onClick={() => approveProposal(proposal.id)}>
                {approvingProposalId === proposal.id ? t.approving : t.approve}
              </button>}
          </div>)}
          {proposal.customer_projects.map((project) => <div className="solution-history-state" key={project.id}>
            <strong>{project.project_name} · {project.status}</strong>
          </div>)}
        </div>)}
      </article>) : <p>{t.empty}</p>}
    </section>}
    <aside className="solution-notice"><strong>{t.note}</strong><p>{t.privacy}</p></aside>
    {message && <p className="admin-message" role="status">{message}</p>}
  </main>;
}
