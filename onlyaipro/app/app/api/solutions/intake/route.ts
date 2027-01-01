import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";
import { generateClarificationQuestions } from "@/lib/ai-provider";
import { canEditRequestRequirements, hasPotentialSensitiveData, type Locale } from "@/lib/solution-architect";

const locales = new Set<Locale>(["en", "fr", "ar"]);
const isRecord = (value: unknown): value is Record<string, unknown> =>
  Boolean(value) && typeof value === "object" && !Array.isArray(value);
const clean = (value: unknown, max: number) =>
  typeof value === "string" ? value.trim().slice(0, max) : "";

function clients() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const publishableKey = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !publishableKey || !serviceRoleKey) return null;
  const auth = createClient(url, publishableKey, {
    auth: { persistSession: false, autoRefreshToken: false }
  });
  const admin = createClient(url, serviceRoleKey, {
    auth: { persistSession: false, autoRefreshToken: false }
  });
  return { auth, admin };
}

async function authorizedUser(request: NextRequest) {
  const pair = clients();
  if (!pair) return { error: "Solution service is not configured.", status: 503 as const };
  const token = request.headers.get("authorization")?.match(/^Bearer\s+(.+)$/i)?.[1];
  if (!token) return { error: "Sign in to save your solution request.", status: 401 as const };
  const { data, error } = await pair.auth.auth.getUser(token);
  if (error || !data.user) return { error: "Your session is invalid. Please sign in again.", status: 401 as const };
  return { pair, user: data.user };
}

async function readBody(request: NextRequest) {
  const contentLength = Number(request.headers.get("content-length") ?? 0);
  if (contentLength > 12_000) return null;
  const reader = request.body?.getReader();
  if (!reader) return null;
  const chunks: Uint8Array[] = [];
  let total = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      total += value.byteLength;
      if (total > 12_000) {
        await reader.cancel();
        return null;
      }
      chunks.push(value);
    }
    const bytes = new Uint8Array(total);
    let offset = 0;
    for (const chunk of chunks) {
      bytes.set(chunk, offset);
      offset += chunk.byteLength;
    }
    const body: unknown = JSON.parse(new TextDecoder().decode(bytes));
    return isRecord(body) ? body : null;
  } catch {
    return null;
  }
}

export async function POST(request: NextRequest) {
  const auth = await authorizedUser(request);
  if ("error" in auth) return NextResponse.json({ error: auth.error }, { status: auth.status });
  const body = await readBody(request);
  if (!body) return NextResponse.json({ error: "Invalid or oversized request." }, { status: 400 });

  const title = clean(body.title, 160);
  const description = clean(body.description, 6000);
  const businessType = clean(body.business_type, 80);
  const aiConsent = body.ai_processing_consent === true;
  const locale = clean(body.locale, 2) as Locale;
  if (title.length < 3 || description.length < 20 || !locales.has(locale)) {
    return NextResponse.json({ error: "Provide a title, at least 20 characters of detail, and a supported language." }, { status: 400 });
  }
  if (hasPotentialSensitiveData([title, description, businessType].join(" "))) {
    return NextResponse.json({ error: "Remove personal contact details, patient identifiers, payment details and API secrets. Describe the workflow using synthetic examples only." }, { status: 400 });
  }

  const since = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString();
  const { count, error: limitError } = await auth.pair.admin.from("customer_requests")
    .select("id", { count: "exact", head: true })
    .eq("user_id", auth.user.id)
    .gte("created_at", since);
  if (limitError) return NextResponse.json({ error: "Could not validate the request limit." }, { status: 502 });
  if ((count ?? 0) >= 10) return NextResponse.json({ error: "Daily solution request limit reached. Please try again tomorrow." }, { status: 429 });

  const { data, error } = await auth.pair.admin.from("customer_requests").insert({
    user_id: auth.user.id,
    locale,
    request_title: title,
    request_description: description,
    business_type: businessType || null,
    ai_processing_consent: aiConsent,
    status: "clarifying",
    requirements: {}
  }).select("id,request_title,status,created_at").single();

  if (error || !data) {
    return NextResponse.json({ error: "Could not save your request. Please try again." }, { status: 500 });
  }

  const agent = await generateClarificationQuestions({
    description,
    businessType,
    locale,
    consentToExternalProcessing: aiConsent
  });
  return NextResponse.json({
    request: data,
    questions: agent.questions,
    agent_mode: agent.mode,
    notice: "This first release saves your brief and clarifies scope. It does not yet create a purchase-ready quote or claim that integrations have been tested."
  }, { status: 201, headers: { "Cache-Control": "no-store" } });
}

export async function PATCH(request: NextRequest) {
  const auth = await authorizedUser(request);
  if ("error" in auth) return NextResponse.json({ error: auth.error }, { status: auth.status });
  const body = await readBody(request);
  if (!body || !isRecord(body.answers)) return NextResponse.json({ error: "Provide an answer for each clarification question." }, { status: 400 });

  const requestId = clean(body.request_id, 64);
  const answers: Record<string, string> = {};
  for (const [key, value] of Object.entries(body.answers).slice(0, 12)) {
    const safeKey = clean(key, 120);
    const safeValue = clean(value, 600);
    if (safeKey && safeValue) answers[safeKey] = safeValue;
  }
  if (!/^[0-9a-f-]{36}$/i.test(requestId) || Object.keys(answers).length < 1) {
    return NextResponse.json({ error: "The request or answers are invalid." }, { status: 400 });
  }
  if (hasPotentialSensitiveData(Object.entries(answers).flatMap(([key, value]) => [key, value]).join(" "))) {
    return NextResponse.json({ error: "Remove personal contact details, patient identifiers, payment details and API secrets from your answers. Use synthetic examples only." }, { status: 400 });
  }

  const { data: existing, error: lookupError } = await auth.pair.admin.from("customer_requests")
    .select("id,requirements,status").eq("id", requestId).eq("user_id", auth.user.id).maybeSingle();
  if (lookupError || !existing) return NextResponse.json({ error: "Request not found." }, { status: 404 });
  if (!canEditRequestRequirements(existing.status)) {
    return NextResponse.json({ error: "This request can no longer be changed after proposals are presented, preview, selection, execution, delivery, or archiving." }, { status: 409 });
  }

  const { data: updated, error } = await auth.pair.admin.from("customer_requests")
    .update({ requirements: answers, status: "clarifying", updated_at: new Date().toISOString() })
    .eq("id", requestId).eq("user_id", auth.user.id)
    .in("status", ["intake", "clarifying"])
    .select("id").maybeSingle();
  if (error) return NextResponse.json({ error: "Could not save your answers." }, { status: 500 });
  if (!updated) return NextResponse.json({ error: "This request changed state and can no longer be edited." }, { status: 409 });

  return NextResponse.json({
    ok: true,
    request_id: requestId,
    status: "clarifying",
    notice: "Your requirements are saved. A solution option will only be quoted after a matching blueprint, integration checks, vendor prices, and service rates are verified."
  }, { headers: { "Cache-Control": "no-store" } });
}

export async function GET(request: NextRequest) {
  const auth = await authorizedUser(request);
  if ("error" in auth) return NextResponse.json({ error: auth.error }, { status: auth.status });
  const { data, error } = await auth.pair.admin.from("customer_requests")
    .select("id,request_title,status,created_at,updated_at")
    .eq("user_id", auth.user.id)
    .order("created_at", { ascending: false })
    .limit(30);
  if (error) return NextResponse.json({ error: "Could not load your saved requests." }, { status: 500 });
  return NextResponse.json({ requests: data ?? [] }, { headers: { "Cache-Control": "no-store" } });
}
