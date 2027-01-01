export type Locale = "en" | "fr" | "ar";
export type SolutionTier = "starter" | "balanced" | "advanced";

export type Intake = {
  description: string;
  businessType?: string;
  locale: Locale;
};

export type BlueprintCostLine = {
  name: string;
  amount: number | null;
  currency: string;
  interval: "one_time" | "month" | "year";
  verified: boolean;
  sourceUrl: string | null;
  sourceRequired?: boolean;
};

export type BlueprintCandidate = {
  id: string;
  slug: string;
  tier: SolutionTier;
  title: string;
  summary: string;
  estimatedDaysMin: number | null;
  estimatedDaysMax: number | null;
  status: string;
  testStatus: string;
  lastTestedAt: string | null;
  componentsVerified: boolean;
  integrationsVerified: boolean;
  costs: BlueprintCostLine[];
  serviceFee: BlueprintCostLine | null;
};

export function parsePositiveAmount(value: unknown): number | null {
  if (typeof value !== "number" && typeof value !== "string") return null;
  if (typeof value === "string" && value.trim() === "") return null;
  const amount = typeof value === "number" ? value : Number(value);
  return Number.isFinite(amount) && amount > 0 ? amount : null;
}

export function canEditRequestRequirements(status: string): boolean {
  return ["intake", "clarifying"].includes(status);
}

export function canGenerateProposals(status: string): boolean {
  return ["intake", "clarifying"].includes(status);
}

export type QuoteEstimate = {
  currency: string;
  oneTimeTotal: number;
  monthlyTotal: number;
  annualOnlyCosts: number;
  lines: BlueprintCostLine[];
  verified: boolean;
};

const questions = {
  clinic: {
    en: [
      "How many doctors, staff members, and locations will use the system?",
      "Do you need appointment booking only, or also patient records and visit history?",
      "Which channels should send reminders: email, SMS, WhatsApp, or more than one?",
      "Do patients need to book online, and should staff approve appointments?",
      "Which country will the clinic operate in, and are there existing systems to connect?"
    ],
    fr: [
      "Combien de médecins, de membres du personnel et de sites utiliseront le système ?",
      "Avez-vous besoin uniquement des rendez-vous, ou aussi des dossiers patients et de l'historique des visites ?",
      "Quels canaux doivent envoyer les rappels : e-mail, SMS, WhatsApp ou plusieurs ?",
      "Les patients doivent-ils réserver en ligne et le personnel approuver les rendez-vous ?",
      "Dans quel pays la clinique exerce-t-elle et quels systèmes existants faut-il connecter ?"
    ],
    ar: [
      "كم طبيباً وموظفاً وموقعاً سيستخدم النظام؟",
      "هل تحتاج إلى حجز المواعيد فقط، أم إلى ملفات المرضى وسجل الزيارات أيضاً؟",
      "ما قنوات التذكير المطلوبة: البريد الإلكتروني أم الرسائل النصية أم واتساب؟",
      "هل تريد أن يحجز المرضى عبر الإنترنت، وهل تحتاج إلى موافقة الموظفين على المواعيد؟",
      "في أي بلد تعمل العيادة، وما الأنظمة الحالية التي تريد ربطها؟"
    ]
  },
  general: {
    en: [
      "Who will use the solution, and approximately how many users are expected?",
      "What are the three most important tasks the solution must complete?",
      "Which tools or systems do you already use and need to connect?",
      "What is your target budget and preferred delivery date?",
      "Are there any country, language, privacy, or compliance requirements?"
    ],
    fr: [
      "Qui utilisera la solution et combien d'utilisateurs sont prévus ?",
      "Quelles sont les trois tâches les plus importantes à accomplir ?",
      "Quels outils ou systèmes utilisez-vous déjà et souhaitez-vous connecter ?",
      "Quel est votre budget cible et votre date de livraison souhaitée ?",
      "Avez-vous des exigences de pays, de langue, de confidentialité ou de conformité ?"
    ],
    ar: [
      "من سيستخدم الحل، وكم عدد المستخدمين تقريباً؟",
      "ما أهم ثلاث مهام يجب أن ينجزها الحل؟",
      "ما الأدوات أو الأنظمة التي تستخدمها حالياً وتريد ربطها؟",
      "ما ميزانيتك المستهدفة وموعد التسليم الذي تفضله؟",
      "هل توجد متطلبات خاصة بالبلد أو اللغة أو الخصوصية أو الامتثال؟"
    ]
  }
} as const;

export function getClarifyingQuestions(intake: Intake): string[] {
  const haystack = `${intake.businessType ?? ""} ${intake.description}`.toLocaleLowerCase();
  const clinicTerms = ["clinic", "medical", "doctor", "healthcare", "عيادة", "طبيب", "طبية", "مصحة", "clinique", "médical"];
  const isClinic = clinicTerms.some((term) => haystack.includes(term));
  return [...(isClinic ? questions.clinic[intake.locale] : questions.general[intake.locale])];
}

export function estimateBlueprintQuote(candidate: BlueprintCandidate): QuoteEstimate | null {
  if (
    candidate.status !== "verified" ||
    candidate.testStatus !== "passed" ||
    !candidate.lastTestedAt ||
    !Number.isFinite(Date.parse(candidate.lastTestedAt)) ||
    Date.parse(candidate.lastTestedAt) > Date.now() ||
    Date.now() - Date.parse(candidate.lastTestedAt) > 90 * 86400000 ||
    !candidate.componentsVerified ||
    !candidate.integrationsVerified ||
    !candidate.serviceFee ||
    !candidate.serviceFee.verified ||
    candidate.costs.length === 0
  ) return null;

  const lines = [...candidate.costs, candidate.serviceFee];
  if (lines.some((line) =>
    !line.verified ||
    line.amount === null ||
    !Number.isFinite(line.amount) ||
    line.amount < 0 ||
    (line.sourceRequired !== false && !line.sourceUrl?.startsWith("https://"))
  )) return null;

  const currencies = new Set(lines.map((line) => line.currency));
  if (currencies.size !== 1) return null;
  const currency = lines[0].currency;
  if (!/^[A-Z]{3}$/.test(currency)) return null;

  const oneTimeTotal = lines
    .filter((line) => line.interval === "one_time")
    .reduce((total, line) => total + (line.amount ?? 0), 0);
  const monthlyTotal = lines
    .filter((line) => line.interval === "month")
    .reduce((total, line) => total + (line.amount ?? 0), 0) +
    lines.filter((line) => line.interval === "year")
      .reduce((total, line) => total + (line.amount ?? 0) / 12, 0);
  const annualOnlyCosts = lines
    .filter((line) => line.interval === "year")
    .reduce((total, line) => total + (line.amount ?? 0), 0);

  return {
    currency,
    oneTimeTotal: Number(oneTimeTotal.toFixed(2)),
    monthlyTotal: Number(monthlyTotal.toFixed(2)),
    annualOnlyCosts: Number(annualOnlyCosts.toFixed(2)),
    lines,
    verified: true
  };
}

export function getQuoteReadiness(candidate: BlueprintCandidate) {
  const quote = estimateBlueprintQuote(candidate);
  const daysReady = candidate.estimatedDaysMin !== null &&
    candidate.estimatedDaysMax !== null &&
    candidate.estimatedDaysMin > 0 &&
    candidate.estimatedDaysMax >= candidate.estimatedDaysMin;
  return {
    ready: Boolean(quote && daysReady),
    quote,
    missing: [
      ...(candidate.status !== "verified" ? ["blueprint_not_verified"] : []),
      ...(candidate.testStatus !== "passed" ? ["acceptance_tests_not_passed"] : []),
      ...(!candidate.componentsVerified ? ["components_not_verified"] : []),
      ...(!candidate.integrationsVerified ? ["integrations_not_verified"] : []),
      ...(!quote ? ["complete_verified_cost_breakdown_missing"] : []),
      ...(!daysReady ? ["delivery_estimate_missing"] : [])
    ]
  };
}

export function hasPotentialSensitiveData(value: string): boolean {
  const patterns = [
    /\b[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}\b/i,
    /\b(?:sk-[A-Za-z0-9_-]{16,}|api[_ -]?key\s*[:=]\s*[^\s,;]{8,})/i,
    /\b(?:password|passwd|secret|access[_ -]?token|refresh[_ -]?token)\s*[:=]\s*[^\s,;]{8,}/i,
    /\b(?:gh[pousr]_[A-Za-z0-9]{20,}|xox[baprs]-[A-Za-z0-9-]{16,})\b/i,
    /\b(?:credit card|card number|iban|passport|national id|patient id)\s*[:#=]?\s*[A-Z0-9 -]{7,}/i,
    /\b(?:patient|client)\s+(?:name|record)\s*[:=]\s*[A-Z][A-Za-z -]{2,}/i,
    /(?:\+|00)\d[\d\s().-]{7,}\d/,
    /\b(?:phone|mobile|telephone|tel)\s*[:=]?\s*\+?[\d\s().-]{7,}\b/i,
    /(?:رقم\s*الهاتف|هاتف|جوال)\s*[:=：]?\s*\+?[\d\s().-]{7,}/i
  ];
  return patterns.some((pattern) => pattern.test(value));
}
