import { getBearerToken } from "@/lib/auth-header";
import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";
import { readBoundedJson } from "@/lib/request-body";
import { parseRecentIntegrationTestDate } from "@/lib/integration-verification";

const integrationTypes = new Set(["native_api", "native_app", "webhook", "automation_platform", "manual"]);
const authMethods = new Set(["api_key", "oauth2", "webhook_secret", "none", "manual"]);
const isRecord = (value: unknown): value is Record<string, unknown> =>
  Boolean(value) && typeof value === "object" && !Array.isArray(value);
const clean = (value: unknown, max: number) =>
  typeof value === "string" ? value.trim().slice(0, max) : "";
const validHttps = (value: string) => {
  try {
    const url = new URL(value);
    return url.protocol === "https:" && !url.username && !url.password;
  } catch {
    return false;
  }
};

function clients() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const publishableKey = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !publishableKey || !serviceRoleKey) return null;
  return {
    auth: createClient(url, publishableKey, { auth: { persistSession: false, autoRefreshToken: false } }),
    admin: createClient(url, serviceRoleKey, { auth: { persistSession: false, autoRefreshToken: false } })
  };
}

async function authorizedAdmin(request: NextRequest) {
  const pair = clients();
  if (!pair) return { error: "Integration registry is not configured.", status: 503 as const };
  const token = getBearerToken(request.headers.get("authorization"));
  if (!token) return { error: "Authentication required.", status: 401 as const };
  const { data, error } = await pair.auth.auth.getUser(token);
  if (error || !data.user) return { error: "Invalid session.", status: 401 as const };
  if (data.user.app_metadata?.role !== "admin") {
    return { error: "Administrator access required.", status: 403 as const };
  }
  return { pair, userId: data.user.id };
}

export async function GET(request: NextRequest) {
  const auth = await authorizedAdmin(request);
  if ("error" in auth) return NextResponse.json({ error: auth.error }, { status: auth.status });

  const [{ data: integrations, error: integrationError }, { data: tools, error: toolsError }] = await Promise.all([
    auth.pair.admin.from("tool_integrations")
      .select("id,tool_id,integration_name,integration_type,auth_method,status,docs_url,supports_actions,rate_limit_notes,data_processing_notes,last_tested_at,test_evidence_url,verified_by,verified_at,verification_notes,created_at,updated_at,tools(slug,status,verification,tool_translations(locale,name))")
      .order("updated_at", { ascending: false })
      .limit(200),
    auth.pair.admin.from("tools")
      .select("id,slug,status,verification,tool_translations(locale,name)")
      .eq("status", "published")
      .eq("verification", "verified")
      .order("slug")
      .limit(200)
  ]);
  if (integrationError || toolsError) {
    return NextResponse.json({ error: "Could not load the integration registry." }, { status: 502 });
  }
  return NextResponse.json({ integrations: integrations ?? [], tools: tools ?? [] }, {
    headers: { "Cache-Control": "no-store", "Vary": "Authorization" }
  });
}

export async function POST(request: NextRequest) {
  const auth = await authorizedAdmin(request);
  if ("error" in auth) return NextResponse.json({ error: auth.error }, { status: auth.status });

  const body = await readBoundedJson(request, 12_000);
  if (!isRecord(body)) return NextResponse.json({ error: "Invalid or oversized request." }, { status: 400 });

  const toolId = clean(body.tool_id, 64);
  const integrationName = clean(body.integration_name, 120);
  const integrationType = clean(body.integration_type, 40);
  const authMethod = clean(body.auth_method, 40);
  const docsUrl = clean(body.docs_url, 700);
  const supportsActions = Array.isArray(body.supports_actions)
    ? [...new Set(body.supports_actions.map((item) => clean(item, 100)).filter(Boolean))]
    : [];
  const rateLimitNotes = clean(body.rate_limit_notes, 600);
  const dataProcessingNotes = clean(body.data_processing_notes, 800);

  if (!/^[0-9a-f-]{36}$/i.test(toolId) || !integrationName ||
      !integrationTypes.has(integrationType) || !authMethods.has(authMethod) ||
      !validHttps(docsUrl) || supportsActions.length < 1 || supportsActions.length > 12) {
    return NextResponse.json({ error: "Provide a verified catalog tool, integration name/type, auth method, HTTPS documentation URL, and one to twelve supported actions." }, { status: 400 });
  }

  const { data: tool, error: toolError } = await auth.pair.admin.from("tools")
    .select("id,status,verification")
    .eq("id", toolId)
    .maybeSingle();
  if (toolError || !tool || tool.status !== "published" || tool.verification !== "verified") {
    return NextResponse.json({ error: "Integrations can only be registered against published, verified catalog tools." }, { status: 400 });
  }

  const integrationId = clean(body.integration_id, 64);
  const payload = {
    tool_id: toolId,
    integration_name: integrationName,
    integration_type: integrationType,
    auth_method: authMethod,
    docs_url: docsUrl,
    supports_actions: supportsActions,
    rate_limit_notes: rateLimitNotes || null,
    data_processing_notes: dataProcessingNotes || null,
    status: "draft",
    last_tested_at: null,
    test_evidence_url: null,
    updated_at: new Date().toISOString()
  };

  if (integrationId) {
    if (!/^[0-9a-f-]{36}$/i.test(integrationId)) {
      return NextResponse.json({ error: "Invalid integration_id." }, { status: 400 });
    }
    const { data, error } = await auth.pair.admin.from("tool_integrations")
      .update(payload)
      .eq("id", integrationId)
      .eq("status", "draft")
      .select("id")
      .maybeSingle();
    if (error) return NextResponse.json({ error: "Could not update the draft integration." }, { status: 502 });
    if (!data) return NextResponse.json({ error: "Only draft integrations can be edited here." }, { status: 409 });
    return NextResponse.json({ ok: true, integration_id: data.id, status: "draft" }, {
      headers: { "Cache-Control": "no-store" }
    });
  }

  const { data, error } = await auth.pair.admin.from("tool_integrations")
    .insert(payload)
    .select("id")
    .single();
  if (error || !data) {
    const status = error?.code === "23505" ? 409 : 502;
    return NextResponse.json({
      error: status === 409 ? "An integration with this name already exists for the selected tool." : "Could not create the draft integration."
    }, { status });
  }
  return NextResponse.json({ ok: true, integration_id: data.id, status: "draft" }, {
    status: 201,
    headers: { "Cache-Control": "no-store" }
  });
}

export async function PATCH(request: NextRequest) {
  const auth = await authorizedAdmin(request);
  if ("error" in auth) return NextResponse.json({ error: auth.error }, { status: auth.status });

  const body = await readBoundedJson(request, 4_096);
  if (!isRecord(body)) return NextResponse.json({ error: "Invalid or oversized request." }, { status: 400 });

  const integrationId = clean(body.integration_id, 64);
  const evidenceUrl = clean(body.test_evidence_url, 700);
  const verificationNotes = clean(body.verification_notes, 1_200);
  const lastTestedAt = parseRecentIntegrationTestDate(body.last_tested_at);
  if (!/^[0-9a-f-]{36}$/i.test(integrationId) ||
      !validHttps(evidenceUrl) ||
      !lastTestedAt ||
      verificationNotes.length < 30) {
    return NextResponse.json({
      error: "Provide a valid integration_id, HTTPS evidence URL, a real test date within the last 90 days, and test notes of at least 30 characters."
    }, { status: 400 });
  }

  const { data: candidate, error: candidateError } = await auth.pair.admin.from("tool_integrations")
    .select("id,tool_id,status")
    .eq("id", integrationId)
    .maybeSingle();
  if (candidateError) return NextResponse.json({ error: "Could not load the integration record." }, { status: 502 });
  if (!candidate || candidate.status !== "draft") {
    return NextResponse.json({ error: "Only a draft integration can be verified." }, { status: 409 });
  }

  const { data: linkedTool, error: linkedToolError } = await auth.pair.admin.from("tools")
    .select("id,status,verification")
    .eq("id", candidate.tool_id)
    .maybeSingle();
  if (linkedToolError) return NextResponse.json({ error: "Could not validate the linked catalog tool." }, { status: 502 });
  if (!linkedTool || linkedTool.status !== "published" || linkedTool.verification !== "verified") {
    return NextResponse.json({ error: "The linked catalog tool must remain published and verified before integration approval." }, { status: 409 });
  }

  const now = new Date().toISOString();
  const { data, error } = await auth.pair.admin.from("tool_integrations")
    .update({
      status: "verified",
      last_tested_at: lastTestedAt,
      test_evidence_url: evidenceUrl,
      verified_by: auth.userId,
      verified_at: now,
      verification_notes: verificationNotes,
      updated_at: now
    })
    .eq("id", integrationId)
    .eq("status", "draft")
    .select("id,tool_id,integration_name,status,last_tested_at,test_evidence_url,verified_by,verified_at,verification_notes")
    .maybeSingle();

  if (error) return NextResponse.json({ error: "Could not verify the integration." }, { status: 502 });
  if (!data) return NextResponse.json({
    error: "Only a draft integration can be verified. Refresh the registry and check its status."
  }, { status: 409 });

  return NextResponse.json({ ok: true, integration: data }, {
    headers: { "Cache-Control": "no-store" }
  });
}
