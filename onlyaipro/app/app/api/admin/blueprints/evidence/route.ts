import { getBearerToken } from "@/lib/auth-header";
import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";
import { readBoundedJson } from "@/lib/request-body";

const isRecord = (value: unknown): value is Record<string, unknown> =>
  Boolean(value) && typeof value === "object" && !Array.isArray(value);
const clean = (value: unknown, max: number) =>
  typeof value === "string" ? value.trim().slice(0, max) : "";
const validUuid = (value: string) =>
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value);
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
  if (!pair) return { error: "Blueprint evidence service is not configured.", status: 503 as const };
  const token = getBearerToken(request.headers.get("authorization"));
  if (!token) return { error: "Authentication required.", status: 401 as const };
  const { data, error } = await pair.auth.auth.getUser(token);
  if (error || !data.user) return { error: "Invalid session.", status: 401 as const };
  if (data.user.app_metadata?.role !== "admin") {
    return { error: "Administrator access required.", status: 403 as const };
  }
  return { pair };
}

export async function POST(request: NextRequest) {
  const auth = await authorizedAdmin(request);
  if ("error" in auth) return NextResponse.json({ error: auth.error }, { status: auth.status });

  const body = await readBoundedJson(request, 8_192);
  if (!isRecord(body)) return NextResponse.json({ error: "Invalid or oversized request." }, { status: 400 });

  const blueprintId = clean(body.blueprint_id, 64);
  const kind = clean(body.kind, 20);
  if (!validUuid(blueprintId) || !["component", "test"].includes(kind)) {
    return NextResponse.json({ error: "Provide a valid blueprint_id and evidence kind." }, { status: 400 });
  }

  const { data: blueprint, error: blueprintError } = await auth.pair.admin.from("solution_blueprints")
    .select("id,status")
    .eq("id", blueprintId)
    .maybeSingle();
  if (blueprintError) return NextResponse.json({ error: "Could not load the blueprint." }, { status: 502 });
  if (!blueprint || !["draft", "in_review"].includes(blueprint.status)) {
    return NextResponse.json({ error: "Evidence can only be added to draft or in-review blueprints." }, { status: 409 });
  }

  if (kind === "component") {
    const toolId = clean(body.tool_id, 64);
    const integrationId = clean(body.integration_id, 64);
    const role = clean(body.component_role, 80);
    const integrationMethod = clean(body.integration_method, 80);
    const setupNotes = clean(body.setup_notes, 800);
    const sourceUrl = clean(body.source_url, 700);

    if (!validUuid(toolId) || !validUuid(integrationId) ||
        !/^[a-z0-9][a-z0-9_-]{1,79}$/i.test(role) ||
        (sourceUrl && !validHttps(sourceUrl))) {
      return NextResponse.json({ error: "Provide valid tool and integration IDs, a component role, and an optional HTTPS source URL." }, { status: 400 });
    }

    const [{ data: tool, error: toolError }, { data: integration, error: integrationError }] = await Promise.all([
      auth.pair.admin.from("tools").select("id,status,verification").eq("id", toolId).maybeSingle(),
      auth.pair.admin.from("tool_integrations").select("id,tool_id,status").eq("id", integrationId).maybeSingle()
    ]);
    if (toolError || integrationError) return NextResponse.json({ error: "Could not validate the component references." }, { status: 502 });
    if (!tool || tool.status !== "published" || tool.verification !== "verified") {
      return NextResponse.json({ error: "The linked catalog tool must be published and verified." }, { status: 409 });
    }
    if (!integration || integration.tool_id !== toolId || !["draft", "verified"].includes(integration.status)) {
      return NextResponse.json({ error: "The integration must belong to the selected tool and be active in the registry." }, { status: 409 });
    }

    const { data, error } = await auth.pair.admin.from("solution_blueprint_components")
      .insert({
        blueprint_id: blueprintId,
        tool_id: toolId,
        integration_id: integrationId,
        component_role: role,
        integration_method: integrationMethod || null,
        setup_notes: setupNotes || null,
        verification: "unconfirmed",
        source_url: sourceUrl || null
      })
      .select("id,blueprint_id,tool_id,integration_id,component_role,verification")
      .single();
    if (error || !data) {
      const status = error?.code === "23505" ? 409 : 502;
      return NextResponse.json({ error: status === 409 ? "This tool already has that role in the blueprint." : "Could not add the blueprint component." }, { status });
    }
    return NextResponse.json({ ok: true, component: data, message: "Component added as unconfirmed. It cannot be used in customer quotes yet." }, {
      status: 201, headers: { "Cache-Control": "no-store" }
    });
  }

  const testName = clean(body.test_name, 120);
  const expectedResult = clean(body.expected_result, 800);
  if (testName.length < 3 || expectedResult.length < 5) {
    return NextResponse.json({ error: "Provide a test name and an expected result." }, { status: 400 });
  }

  const { data: test, error: testError } = await auth.pair.admin.from("solution_blueprint_tests")
    .insert({
      blueprint_id: blueprintId,
      test_name: testName,
      expected_result: expectedResult,
      actual_result: null,
      status: "not_run",
      evidence_url: null,
      tested_at: null
    })
    .select("id,blueprint_id,test_name,expected_result,status")
    .single();
  if (testError || !test) return NextResponse.json({ error: "Could not add the acceptance test." }, { status: 502 });

  return NextResponse.json({ ok: true, test, message: "Acceptance test added as not_run. Only a real test runner can record a passing result." }, {
    status: 201, headers: { "Cache-Control": "no-store" }
  });
}
