"use client";

import Link from "next/link";
import { useCallback, useEffect, useState, type FormEvent } from "react";
import { createClient, type Session } from "@supabase/supabase-js";

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
const authClient = url && key ? createClient(url, key, {
  auth: { persistSession: true, autoRefreshToken: true }
}) : null;

type Appointment = {
  id: string;
  service_code: string;
  resource_key: string;
  customer_name: string;
  customer_email: string;
  business_time_zone: string;
  starts_at: string;
  ends_at: string;
  status: "requested" | "confirmed" | "cancelled";
  booking_consent_at: string;
  created_at: string;
  cancelled_at: string | null;
};
type Locale = "en" | "fr" | "ar";

const copy = {
  en: {
    back: "← OnlyAiPro", title: "Your appointment workspace", lead: "Create and manage appointment requests in one private place. Requests are not confirmed with an external calendar.",
    email: "Email", password: "Password", signIn: "Sign in", signUp: "Create account", newAccount: "New here? Create an account", existing: "Already registered? Sign in", signOut: "Sign out",
    name: "Customer name", customerEmail: "Customer email", service: "Service", resource: "Staff / resource key", start: "Start (your local time)", end: "End (your local time)", create: "Send appointment request", creating: "Saving…", requests: "Your requests", empty: "No appointment requests yet.",
    requested: "Requested — awaiting external confirmation", confirmed: "Confirmed by provider", cancelled: "Cancelled", reschedule: "New start (local time)", update: "Reschedule request", cancel: "Cancel request", save: "Save change", busy: "Working…", consent: "I agree to submit this appointment request and share the contact details above for its handling.",
    noCalendar: "Calendar connection is not active. This records a request only; it does not reserve a real calendar slot or send a notification.",
    setup: "Customer sign-in is not configured. Supabase public URL and publishable key are required.", authError: "Sign-in failed. Check your email and password.", invalid: "Please complete all fields and provide a valid future time range.", success: "Appointment request saved.", updated: "Appointment request updated.", cancelledMessage: "Appointment request cancelled.", error: "Something went wrong. Please try again.", timezone: "Times are entered in", status: "Status", date: "Scheduled time", consentSaved: "Consent recorded"
  },
  fr: {
    back: "← OnlyAiPro", title: "Votre espace de rendez-vous", lead: "Créez et gérez vos demandes de rendez-vous dans un espace privé. Les demandes ne sont pas confirmées par un calendrier externe.",
    email: "E-mail", password: "Mot de passe", signIn: "Se connecter", signUp: "Créer un compte", newAccount: "Nouveau ? Créez un compte", existing: "Déjà inscrit ? Connectez-vous", signOut: "Déconnexion",
    name: "Nom du client", customerEmail: "E-mail du client", service: "Service", resource: "Personnel / ressource", start: "Début (heure locale)", end: "Fin (heure locale)", create: "Envoyer la demande", creating: "Enregistrement…", requests: "Vos demandes", empty: "Aucune demande pour le moment.",
    requested: "Demandé — en attente de confirmation externe", confirmed: "Confirmé par le fournisseur", cancelled: "Annulé", reschedule: "Nouveau début (heure locale)", update: "Reprogrammer", cancel: "Annuler la demande", save: "Enregistrer", busy: "En cours…", consent: "J'accepte d'envoyer cette demande et de partager les coordonnées ci-dessus pour son traitement.",
    noCalendar: "Aucun calendrier n'est connecté. Cette action enregistre une demande uniquement ; elle ne réserve aucun créneau réel et n'envoie aucune notification.",
    setup: "La connexion client n'est pas configurée. L'URL et la clé publique Supabase sont nécessaires.", authError: "Échec de connexion. Vérifiez vos identifiants.", invalid: "Remplissez tous les champs et indiquez une période future valide.", success: "Demande enregistrée.", updated: "Demande modifiée.", cancelledMessage: "Demande annulée.", error: "Une erreur est survenue. Réessayez.", timezone: "Heures saisies selon", status: "Statut", date: "Horaire", consentSaved: "Consentement enregistré"
  },
  ar: {
    back: "← OnlyAiPro", title: "مساحة إدارة المواعيد", lead: "أنشئ طلبات المواعيد وأدرها في مساحة خاصة. الطلب لا يعني تأكيد الحجز في تقويم خارجي.",
    email: "البريد الإلكتروني", password: "كلمة المرور", signIn: "تسجيل الدخول", signUp: "إنشاء حساب", newAccount: "مستخدم جديد؟ أنشئ حساباً", existing: "لديك حساب؟ سجّل الدخول", signOut: "تسجيل الخروج",
    name: "اسم العميل", customerEmail: "بريد العميل", service: "الخدمة", resource: "الموظف / المورد", start: "بداية الموعد (توقيتك المحلي)", end: "نهاية الموعد (توقيتك المحلي)", create: "إرسال طلب الموعد", creating: "جارٍ الحفظ…", requests: "طلباتك", empty: "لا توجد طلبات مواعيد بعد.",
    requested: "مطلوب — بانتظار تأكيد خارجي", confirmed: "مؤكد من المزود", cancelled: "ملغى", reschedule: "البداية الجديدة (توقيتك المحلي)", update: "إعادة جدولة الطلب", cancel: "إلغاء الطلب", save: "حفظ التغيير", busy: "جارٍ التنفيذ…", consent: "أوافق على إرسال طلب الموعد ومشاركة بيانات الاتصال أعلاه لمعالجته.",
    noCalendar: "ربط التقويم غير مفعّل. هذه العملية تسجل طلباً فقط؛ ولا تحجز موعداً حقيقياً في تقويم خارجي ولا ترسل إشعاراً.",
    setup: "تسجيل دخول العملاء غير مهيأ. نحتاج عنوان Supabase والمفتاح العام.", authError: "تعذر تسجيل الدخول. تحقق من البريد وكلمة المرور.", invalid: "أكمل الحقول وأدخل فترة موعد مستقبلية صحيحة.", success: "تم حفظ طلب الموعد.", updated: "تم تحديث طلب الموعد.", cancelledMessage: "تم إلغاء طلب الموعد.", error: "حدث خطأ. حاول مرة أخرى.", timezone: "تُدخل الأوقات وفق المنطقة الزمنية", status: "الحالة", date: "موعد الطلب", consentSaved: "تم تسجيل الموافقة"
  }
};

function localInputValue(date: string) {
  const value = new Date(date);
  const offset = value.getTimezoneOffset() * 60_000;
  return new Date(value.getTime() - offset).toISOString().slice(0, 16);
}
function statusLabel(status: Appointment["status"], t: typeof copy.en) {
  return status === "requested" ? t.requested : status === "confirmed" ? t.confirmed : t.cancelled;
}

export default function AppointmentsPage() {
  const [locale, setLocale] = useState<Locale>("en");
  const [session, setSession] = useState<Session | null>(null);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [isSignUp, setIsSignUp] = useState(false);
  const [appointments, setAppointments] = useState<Appointment[]>([]);
  const [customerName, setCustomerName] = useState("");
  const [customerEmail, setCustomerEmail] = useState("");
  const [serviceCode, setServiceCode] = useState("consultation");
  const [resourceKey, setResourceKey] = useState("primary");
  const [startsAt, setStartsAt] = useState("");
  const [endsAt, setEndsAt] = useState("");
  const [rescheduleStarts, setRescheduleStarts] = useState<Record<string, string>>({});
  const [consent, setConsent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [timezone, setTimezone] = useState("UTC");
  const t = copy[locale];
  const rtl = locale === "ar";

  const refresh = useCallback(async (accessToken: string) => {
    const response = await fetch("/api/appointments", {
      headers: { Authorization: `Bearer ${accessToken}` }, cache: "no-store"
    });
    const payload = await response.json() as { appointments?: Appointment[]; error?: string };
    if (!response.ok) throw new Error(payload.error ?? t.error);
    setAppointments(payload.appointments ?? []);
  }, [t.error]);

  useEffect(() => {
    try { setTimezone(Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC"); }
    catch { setTimezone("UTC"); }
    const requested = new URLSearchParams(window.location.search).get("locale");
    if (requested && ["en", "fr", "ar"].includes(requested)) setLocale(requested as Locale);
    if (!authClient) return;
    authClient.auth.getSession().then(({ data }) => setSession(data.session));
    const { data } = authClient.auth.onAuthStateChange((_event, next) => setSession(next));
    return () => data.subscription.unsubscribe();
  }, []);

  useEffect(() => {
    if (!session) { setAppointments([]); return; }
    refresh(session.access_token).catch((error: unknown) => setMessage(error instanceof Error ? error.message : t.error));
  }, [session, refresh, t.error]);

  async function authenticate(event: FormEvent) {
    event.preventDefault();
    if (!authClient) { setMessage(t.setup); return; }
    setBusy(true); setMessage("");
    const result = isSignUp
      ? await authClient.auth.signUp({ email, password })
      : await authClient.auth.signInWithPassword({ email, password });
    if (result.error) setMessage(t.authError);
    else if (isSignUp && !result.data.session) setMessage(locale === "ar" ? "تحقق من بريدك لتأكيد الحساب ثم سجّل الدخول." : locale === "fr" ? "Confirmez votre compte par e-mail puis connectez-vous." : "Check your email to confirm your account, then sign in.");
    else setMessage("");
    setBusy(false);
  }

  async function createAppointment(event: FormEvent) {
    event.preventDefault();
    if (!session || !customerName.trim() || !customerEmail.trim() || !serviceCode.trim() || !resourceKey.trim() ||
        !startsAt || !endsAt || new Date(startsAt).getTime() <= Date.now() ||
        new Date(endsAt).getTime() <= new Date(startsAt).getTime() || !consent) {
      setMessage(t.invalid); return;
    }
    setBusy(true); setMessage("");
    try {
      const response = await fetch("/api/appointments", {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${session.access_token}` },
        body: JSON.stringify({
          service_code: serviceCode.trim(), resource_key: resourceKey.trim(),
          customer_name: customerName.trim(), customer_email: customerEmail.trim(),
          business_time_zone: timezone, starts_at: new Date(startsAt).toISOString(),
          ends_at: new Date(endsAt).toISOString(), idempotency_key: crypto.randomUUID(),
          booking_consent: true
        })
      });
      const payload = await response.json() as { error?: string };
      if (!response.ok) throw new Error(payload.error ?? t.error);
      setMessage(t.success); setConsent(false); setStartsAt(""); setEndsAt("");
      await refresh(session.access_token);
    } catch (error) {
      setMessage(error instanceof Error ? error.message : t.error);
    } finally { setBusy(false); }
  }

  async function reschedule(appointmentId: string) {
    if (!session) return;
    const startValue = rescheduleStarts[appointmentId];
    if (!startValue || new Date(startValue).getTime() <= Date.now()) { setMessage(t.invalid); return; }
    const start = new Date(startValue);
    const current = appointments.find(item => item.id === appointmentId);
    if (!current) return;
    const duration = new Date(current.ends_at).getTime() - new Date(current.starts_at).getTime();
    setBusy(true); setMessage("");
    try {
      const response = await fetch(`/api/appointments/${appointmentId}`, {
        method: "PATCH", headers: { "Content-Type": "application/json", Authorization: `Bearer ${session.access_token}` },
        body: JSON.stringify({ starts_at: start.toISOString(), ends_at: new Date(start.getTime() + duration).toISOString() })
      });
      const payload = await response.json() as { error?: string };
      if (!response.ok) throw new Error(payload.error ?? t.error);
      setMessage(t.updated); await refresh(session.access_token);
    } catch (error) { setMessage(error instanceof Error ? error.message : t.error); }
    finally { setBusy(false); }
  }

  async function cancel(appointmentId: string) {
    if (!session) return;
    setBusy(true); setMessage("");
    try {
      const response = await fetch(`/api/appointments/${appointmentId}`, {
        method: "DELETE", headers: { Authorization: `Bearer ${session.access_token}` }
      });
      const payload = await response.json() as { error?: string };
      if (!response.ok) throw new Error(payload.error ?? t.error);
      setMessage(t.cancelledMessage); await refresh(session.access_token);
    } catch (error) { setMessage(error instanceof Error ? error.message : t.error); }
    finally { setBusy(false); }
  }

  return <main dir={rtl ? "rtl" : "ltr"} className={rtl ? "rtl" : ""}>
    <header className="topbar">
      <Link className="brand" href="/"><span className="brand-mark">O</span>OnlyAiPro</Link>
      <nav className="primary-nav"><Link href={`/solutions?locale=${locale}`}>{locale === "ar" ? "استوديو الحلول" : locale === "fr" ? "Studio de solutions" : "Solution studio"}</Link></nav>
      <div className="header-actions">
        <select aria-label="Language" value={locale} onChange={event => setLocale(event.target.value as Locale)}>
          <option value="en">EN</option><option value="fr">FR</option><option value="ar">AR</option>
        </select>
        {session && <button type="button" className="signin" onClick={() => authClient?.auth.signOut()}>{t.signOut}</button>}
      </div>
    </header>
    <div className="content-page admin-page" dir={rtl ? "rtl" : "ltr"}>
      <span className="kicker">ONLYAIPRO · CUSTOMER WORKSPACE</span>
      <h1>{t.title}</h1>
      <p className="lead">{t.lead}</p>
      {!session ? <section className="detail-panel">
        <form className="admin-form" onSubmit={authenticate}>
          <label>{t.email}<input type="email" autoComplete="email" required value={email} onChange={event => setEmail(event.target.value)} /></label>
          <label>{t.password}<input type="password" autoComplete={isSignUp ? "new-password" : "current-password"} minLength={8} required value={password} onChange={event => setPassword(event.target.value)} /></label>
          <button className="primary-link" type="submit" disabled={busy}>{busy ? t.busy : isSignUp ? t.signUp : t.signIn}</button>
        </form>
        <button className="solution-switch" type="button" onClick={() => setIsSignUp(value => !value)}>{isSignUp ? t.existing : t.newAccount}</button>
      </section> : <>
        <section className="detail-panel">
          <h2>{t.create}</h2>
          <form className="admin-form" onSubmit={createAppointment}>
            <label>{t.name}<input maxLength={160} required value={customerName} onChange={event => setCustomerName(event.target.value)} /></label>
            <label>{t.customerEmail}<input type="email" maxLength={254} required value={customerEmail} onChange={event => setCustomerEmail(event.target.value)} /></label>
            <label>{t.service}<input minLength={2} maxLength={120} required value={serviceCode} onChange={event => setServiceCode(event.target.value)} /></label>
            <label>{t.resource}<input minLength={2} maxLength={160} required value={resourceKey} onChange={event => setResourceKey(event.target.value)} /></label>
            <p className="price-note">{t.timezone}: <strong>{timezone}</strong>.</p>
            <div className="detail-grid">
              <label>{t.start}<input type="datetime-local" required value={startsAt} onChange={event => setStartsAt(event.target.value)} /></label>
              <label>{t.end}<input type="datetime-local" required value={endsAt} onChange={event => setEndsAt(event.target.value)} /></label>
            </div>
            <label className="consent-row"><input type="checkbox" checked={consent} onChange={event => setConsent(event.target.checked)} required />{t.consent}</label>
            <button className="primary-link" type="submit" disabled={busy}>{busy ? t.creating : t.create}</button>
          </form>
          <p className="price-note">{t.noCalendar}</p>
        </section>
        <section className="detail-panel admin-queue">
          <h2>{t.requests}</h2>
          {appointments.length === 0 ? <p>{t.empty}</p> : appointments.map(item => <article className="solution-history" key={item.id}>
            <div className="admin-row"><strong>{item.customer_name} · {item.service_code}</strong><span className="verification">{statusLabel(item.status, t)}</span></div>
            <div className="data-row"><span>{t.customerEmail}</span><strong>{item.customer_email}</strong></div>
            <div className="data-row"><span>{t.date}</span><strong>{new Intl.DateTimeFormat(locale, { dateStyle: "medium", timeStyle: "short", timeZone: item.business_time_zone }).format(new Date(item.starts_at))} – {new Intl.DateTimeFormat(locale, { timeStyle: "short", timeZone: item.business_time_zone }).format(new Date(item.ends_at))}</strong></div>
            <small>{t.consentSaved}: {new Date(item.booking_consent_at).toLocaleString(locale)}</small>
            {item.status !== "cancelled" && <>
              <label className="admin-form">{t.reschedule}<input type="datetime-local" value={rescheduleStarts[item.id] ?? localInputValue(item.starts_at)} onChange={event => setRescheduleStarts(current => ({ ...current, [item.id]: event.target.value }))} /></label>
              <div className="admin-row">
                <button type="button" disabled={busy} onClick={() => reschedule(item.id)}>{t.update}</button>
                <button type="button" disabled={busy} onClick={() => cancel(item.id)}>{t.cancel}</button>
              </div>
            </>}
          </article>)}
        </section>
      </>}
      {message && <p className="admin-message" role="status">{message}</p>}
    </div>
  </main>;
}
