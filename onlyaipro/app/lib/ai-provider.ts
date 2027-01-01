import { readBoundedJson } from "./request-body.ts";
import { getClarifyingQuestions, hasPotentialSensitiveData, type Locale } from "./solution-architect.ts";

type Input = {
  description: string;
  businessType?: string;
  locale: Locale;
  consentToExternalProcessing: boolean;
};

type Result = {
  questions: string[];
  mode: "model_assisted" | "guided_intake";
};

function parseQuestions(content: unknown): string[] | null {
  if (typeof content !== "string") return null;
  const cleaned = content.trim().replace(/^\x60{3}(?:json)?\s*/i, "").replace(/\s*\x60{3}$/i, "");
  try {
    const parsed: unknown = JSON.parse(cleaned);
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return null;
    const questions = (parsed as Record<string, unknown>).questions;
    if (!Array.isArray(questions) || questions.length < 4 || questions.length > 6) return null;
    const normalized = questions
      .filter((item): item is string => typeof item === "string")
      .map((item) => item.trim().slice(0, 240))
      .filter((item) => item.length >= 8);
    const unsafe = /patient record|medical record|health details?|medical history|password|api key|credit card|dossier patient|données médicales|mot de passe|clé api|ملفات المرضى|بيانات المرضى|تفاصيل صحية|السجل الطبي|كلمة المرور|مفتاح api/i;
    return normalized.length === questions.length && !normalized.some((question) => unsafe.test(question))
      ? normalized
      : null;
  } catch {
    return null;
  }
}

export async function generateClarificationQuestions(input: Input): Promise<Result> {
  const fallback = getClarifyingQuestions(input);
  const baseUrl = process.env.ONLYAIPRO_AI_BASE_URL;
  const apiKey = process.env.ONLYAIPRO_AI_API_KEY;
  const model = process.env.ONLYAIPRO_AI_MODEL;

  if (hasPotentialSensitiveData(input.description) || !input.consentToExternalProcessing || !baseUrl || !apiKey || !model) {
    return { questions: fallback, mode: "guided_intake" };
  }

  let endpoint: URL;
  try {
    endpoint = new URL(baseUrl);
    if (endpoint.protocol !== "https:") return { questions: fallback, mode: "guided_intake" };
  } catch {
    return { questions: fallback, mode: "guided_intake" };
  }

  try {
    const response = await fetch(new URL("chat/completions", endpoint.toString().replace(/\/$/, "") + "/"), {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json"
      },
      body: JSON.stringify({
        model,
        temperature: 0.2,
        messages: [
          {
            role: "system",
            content: "You are the OnlyAiPro requirements analyst. Return only JSON: {\"questions\":[...]} with 4 to 6 concise clarification questions in the requested language. Ask only about project scope, users, workflow, existing systems, integrations, budget, timing, country and compliance. Never request patient records, health details, passwords, payment-card data, API keys or other sensitive personal data. Do not recommend vendors, invent tools, quote prices or promise delivery dates."
          },
          {
            role: "user",
            content: JSON.stringify({
              locale: input.locale,
              business_type: input.businessType ?? "",
              project_description: input.description
            })
          }
        ],
        response_format: { type: "json_object" }
      }),
      cache: "no-store",
      redirect: "error",
      signal: AbortSignal.timeout(10_000)
    });
    if (!response.ok) return { questions: fallback, mode: "guided_intake" };
    const payload = await readBoundedJson(response, 32_768);
    if (!payload) return { questions: fallback, mode: "guided_intake" };
    if (!payload || typeof payload !== "object") return { questions: fallback, mode: "guided_intake" };
    const choices = (payload as Record<string, unknown>).choices;
    if (!Array.isArray(choices) || !choices[0] || typeof choices[0] !== "object") return { questions: fallback, mode: "guided_intake" };
    const message = (choices[0] as Record<string, unknown>).message;
    if (!message || typeof message !== "object") return { questions: fallback, mode: "guided_intake" };
    const questions = parseQuestions((message as Record<string, unknown>).content);
    return questions ? { questions, mode: "model_assisted" } : { questions: fallback, mode: "guided_intake" };
  } catch {
    return { questions: fallback, mode: "guided_intake" };
  }
}
