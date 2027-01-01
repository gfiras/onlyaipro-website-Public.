export type ConceptPreviewLocale = "ar" | "en" | "fr";

export type ConceptPreviewInput = {
  title: unknown;
  summary: unknown;
  scope: unknown;
  lineItems: unknown;
  locale: ConceptPreviewLocale;
};

export type ConceptPreviewStep = {
  number: number;
  title: string;
  description: string;
};

export type ConceptPreview = {
  kind: "concept";
  locale: ConceptPreviewLocale;
  title: string;
  summary: string;
  steps: ConceptPreviewStep[];
  costs: Array<{
    title: string;
    provider: string;
    amount: number | null;
    currency: string;
    interval: string;
  }>;
  limitations: string[];
  disclaimer: string;
};

const copy = {
  en: {
    disclaimer: "Visual concept only — this is not a deployed application and does not prove that external integrations work.",
    limitations: [
      "This preview is a visual workflow concept, not a live application.",
      "External services, authentication, payments, messaging, and data storage are not connected.",
      "Only synthetic information is shown; no customer or patient data is used."
    ],
    genericTitle: "Solution workflow",
    genericDescription: "A proposed step in the customer workflow, to be refined during implementation.",
    costs: "Cost item"
  },
  fr: {
    disclaimer: "Aperçu visuel uniquement — il ne s'agit pas d'une application déployée et cela ne prouve pas le fonctionnement des intégrations externes.",
    limitations: [
      "Cet aperçu présente un concept de flux visuel, pas une application en fonctionnement.",
      "Les services externes, l'authentification, les paiements, la messagerie et le stockage ne sont pas connectés.",
      "Seules des données synthétiques sont affichées ; aucune donnée client ou patient n'est utilisée."
    ],
    genericTitle: "Flux de solution",
    genericDescription: "Étape proposée du parcours client, à préciser pendant la mise en œuvre.",
    costs: "Poste de coût"
  },
  ar: {
    disclaimer: "هذه معاينة تصورية بصرية فقط، وليست تطبيقاً منشوراً ولا تثبت عمل التكاملات الخارجية.",
    limitations: [
      "تعرض هذه المعاينة تصوراً بصرياً لسير العمل، وليست تطبيقاً يعمل فعلياً.",
      "الخدمات الخارجية وتسجيل الدخول والمدفوعات والرسائل وتخزين البيانات غير متصلة.",
      "تُعرض بيانات اصطناعية فقط، ولا تُستخدم بيانات عملاء أو مرضى حقيقية."
    ],
    genericTitle: "سير عمل الحل",
    genericDescription: "خطوة مقترحة في مسار العمل، وسيتم تحديد تفاصيلها أثناء التنفيذ.",
    costs: "بند تكلفة"
  }
} as const;

const roleCopy: Record<string, Record<ConceptPreviewLocale, { title: string; description: string }>> = {
  booking: {
    en: { title: "Appointment booking", description: "A visitor chooses a service and a suitable appointment slot." },
    fr: { title: "Réservation de rendez-vous", description: "Le visiteur choisit un service et un créneau disponible." },
    ar: { title: "حجز المواعيد", description: "يختار الزائر الخدمة والموعد المناسب من المواعيد المتاحة." }
  },
  appointment: {
    en: { title: "Appointment management", description: "The team reviews, confirms, or reschedules a booking." },
    fr: { title: "Gestion des rendez-vous", description: "L'équipe examine, confirme ou reprogramme une réservation." },
    ar: { title: "إدارة المواعيد", description: "يراجع الفريق الحجز ويؤكده أو يغيّر موعده." }
  },
  lead: {
    en: { title: "Lead capture", description: "A visitor submits an enquiry through a structured form." },
    fr: { title: "Collecte de prospects", description: "Un visiteur envoie une demande via un formulaire structuré." },
    ar: { title: "استقبال العملاء المحتملين", description: "يرسل الزائر طلباً عبر نموذج منظم." }
  },
  crm: {
    en: { title: "Customer follow-up", description: "The team reviews enquiries and tracks the next action." },
    fr: { title: "Suivi client", description: "L'équipe consulte les demandes et suit la prochaine action." },
    ar: { title: "متابعة العملاء", description: "يراجع الفريق الطلبات ويتابع الإجراء التالي." }
  },
  support: {
    en: { title: "Customer support", description: "A customer submits a question and receives a guided response." },
    fr: { title: "Assistance client", description: "Un client pose une question et reçoit une réponse guidée." },
    ar: { title: "دعم العملاء", description: "يرسل العميل سؤاله ويحصل على إجابة إرشادية." }
  },
  knowledge: {
    en: { title: "Knowledge guidance", description: "The assistant uses an approved knowledge source to prepare an answer." },
    fr: { title: "Base de connaissances", description: "L'assistant utilise une source approuvée pour préparer une réponse." },
    ar: { title: "الإرشاد من قاعدة المعرفة", description: "يستند المساعد إلى مصدر معرفة معتمد لإعداد الإجابة." }
  },
  notification: {
    en: { title: "Notifications", description: "The workflow prepares a reminder or status update for the user." },
    fr: { title: "Notifications", description: "Le flux prépare un rappel ou une mise à jour pour l'utilisateur." },
    ar: { title: "الإشعارات", description: "يجهز النظام تذكيراً أو تحديثاً للحالة للمستخدم." }
  },
  payment: {
    en: { title: "Payment step (not connected)", description: "A payment step can be planned here; no payment provider is connected in this preview." },
    fr: { title: "Étape de paiement (non connectée)", description: "Une étape de paiement peut être prévue ici ; aucun prestataire n'est connecté." },
    ar: { title: "خطوة الدفع (غير متصلة)", description: "يمكن تخطيط خطوة للدفع هنا، لكن لا يوجد مزود دفع متصل في هذه المعاينة." }
  }
};

function safeText(value: unknown, max: number): string {
  if (typeof value !== "string") return "";
  return value.replace(/[\u0000-\u001f\u007f]/g, " ").replace(/\s+/g, " ").trim().slice(0, max);
}

function safeAmount(value: unknown): { valid: boolean; amount: number | null } {
  if (value === null) return { valid: true, amount: null };
  if ((typeof value !== "number" && typeof value !== "string") ||
      (typeof value === "string" && value.trim() === "")) {
    return { valid: false, amount: null };
  }
  const amount = Number(value);
  return Number.isFinite(amount) && amount >= 0
    ? { valid: true, amount }
    : { valid: false, amount: null };
}

export function buildConceptPreview(input: ConceptPreviewInput): ConceptPreview | null {
  const title = safeText(input.title, 120);
  const summary = safeText(input.summary, 500);
  if (!title || !summary || !Array.isArray(input.scope) || input.scope.length < 1 || input.scope.length > 12) return null;
  if (input.locale !== "ar" && input.locale !== "en" && input.locale !== "fr") return null;

  const text = copy[input.locale];
  const steps = input.scope.map((item, index) => {
    if (!item || typeof item !== "object" || Array.isArray(item)) return null;
    const row = item as Record<string, unknown>;
    const role = safeText(row.role, 80).toLowerCase();
    if (!/^[a-z0-9][a-z0-9_-]{1,79}$/.test(role)) return null;
    const known = roleCopy[role];
    const translated = known?.[input.locale];
    return {
      number: index + 1,
      title: translated?.title ?? text.genericTitle,
      description: translated?.description ?? text.genericDescription
    };
  });
  if (steps.some((step) => step === null)) return null;

  if (!Array.isArray(input.lineItems) || input.lineItems.length < 1 || input.lineItems.length > 20) return null;
  const lineItems = input.lineItems;
  const costs = lineItems.map((item) => {
    if (!item || typeof item !== "object" || Array.isArray(item)) return null;
    const row = item as Record<string, unknown>;
    const currency = safeText(row.currency, 3);
    const parsedAmount = safeAmount(row.amount);
    const interval = safeText(row.billing_interval, 12);
    const costTitle = safeText(row.title, 120);
    if (!parsedAmount.valid || !costTitle || !/^[A-Z]{3}$/.test(currency) || !["one_time", "month", "year"].includes(interval)) return null;
    return {
      title: costTitle,
      provider: safeText(row.provider_name, 80) || text.costs,
      amount: parsedAmount.amount,
      currency,
      interval
    };
  });
  if (costs.some((item) => item === null)) return null;

  return {
    kind: "concept",
    locale: input.locale,
    title,
    summary,
    steps: steps as ConceptPreviewStep[],
    costs: costs as ConceptPreview["costs"],
    limitations: [...text.limitations],
    disclaimer: text.disclaimer
  };
}

export function validateConceptPreview(preview: ConceptPreview) {
  const checks = [
    { name: "title_present", passed: preview.title.length > 0 },
    { name: "summary_present", passed: preview.summary.length > 0 },
    { name: "workflow_steps_present", passed: preview.steps.length > 0 && preview.steps.length <= 12 },
    { name: "cost_fields_safe", passed: preview.costs.every((item) => /^[A-Z]{3}$/.test(item.currency) && (item.amount === null || Number.isFinite(item.amount))) },
    { name: "limitations_disclosed", passed: preview.limitations.length >= 3 && preview.disclaimer.length > 0 }
  ];
  return {
    result: checks.every((check) => check.passed) ? "passed" as const : "failed" as const,
    test_type: "concept_preview_structure",
    checks
  };
}
