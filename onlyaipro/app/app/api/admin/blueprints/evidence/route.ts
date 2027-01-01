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
  if (!value.startsWith("https://")) return false;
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
  return { pair, userId: data.user.id };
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


export async function PATCH(request: NextRequest) {
  const auth = await authorizedAdmin(request);
  if ("error" in auth) return NextResponse.json({ error: auth.error }, { status: auth.status });

  const body = await readBoundedJson(request, 8_192);
  if (!isRecord(body)) return NextResponse.json({ error: "Invalid or oversized request." }, { status: 400 });

  const blueprintId = clean(body.blueprint_id, 64);
  const kind = clean(body.kind, 20);
  const evidenceUrl = clean(body.evidence_url, 700);
  const notes = clean(body.verification_notes, 1_200);
  if (!validUuid(blueprintId) || !["test", "component", "blueprint"].includes(kind) ||
      !validHttps(evidenceUrl) || notes.length < 30) {
    return NextResponse.json({
      error: "Provide a valid blueprint_id, evidence kind, HTTPS evidence URL, and verification notes of at least 30 characters."
    }, { status: 400 });
  }

  const { data: blueprint, error: blueprintError } = await auth.pair.admin.from("solution_blueprints")
    .select("id,status")
    .eq("id", blueprintId)
    .maybeSingle();
  if (blueprintError) return NextResponse.json({ error: "Could not load the blueprint." }, { status: 502 });
  if (!blueprint || !["draft", "in_review"].includes(blueprint.status)) {
    return NextResponse.json({ error: "Evidence can only be recorded for draft or in-review blueprints." }, { status: 409 });
  }

  const now = new Date().toISOString();

  if (kind === "blueprint") {
    const [{ data: components, error: componentError }, { data: tests, error: testsError }] = await Promise.all([
      auth.pair.admin.from("solution_blueprint_components")
        .select("id,tool_id,integration_id,verification,verification_evidence_url,verified_at,verified_by,verification_notes")
        .eq("blueprint_id", blueprintId),
      auth.pair.admin.from("solution_blueprint_tests")
        .select("id,status,evidence_url,tested_at,tested_by,verification_notes")
        .eq("blueprint_id", blueprintId)
    ]);
    if (componentError || testsError) return NextResponse.json({ error: "Could not load blueprint verification evidence." }, { status: 502 });
    const isFresh = (value: string | null) => Boolean(value && Number.isFinite(Date.parse(value)) &&
      Date.parse(value) <= Date.now() && Date.now() - Date.parse(value) <= 90 * 86400000);
    if (!components?.length || !tests?.length ||
        components.some((item) => item.verification !== "verified" ||
          !item.verification_evidence_url || !item.verified_by || !item.verification_notes ||
          !isFresh(item.verified_at)) ||
        tests.some((item) => item.status !== "passed" || !item.evidence_url ||
          !item.tested_by || !item.verification_notes || !isFresh(item.tested_at))) {
      return NextResponse.json({
        error: "Blueprint approval requires at least one component and one acceptance test, all verified or passed with current evidence from the last 90 days."
      }, { status: 409 });
    }

    // Re-check live catalog and integration state at approval time. A component's
    // earlier verification must not survive a later tool unpublish or integration retirement.
    const toolIds = [...new Set(components.map((item) => item.tool_id))];
    const integrationIds = [...new Set(components.map((item) => item.integration_id))];
    const [{ data: tools, error: toolsError }, { data: integrations, error: integrationsError }] = await Promise.all([
      auth.pair.admin.from("tools").select("id,status,verification").in("id", toolIds),
      auth.pair.admin.from("tool_integrations")
        .select("id,tool_id,status,test_evidence_url,last_tested_at")
        .in("id", integrationIds)
    ]);
    if (toolsError || integrationsError) {
      return NextResponse.json({ error: "Could not revalidate blueprint component dependencies." }, { status: 502 });
    }
    const toolById = new Map((tools ?? []).map((item) => [item.id, item]));
    const integrationById = new Map((integrations ?? []).map((item) => [item.id, item]));
    if (components.some((component) => {
      const tool = toolById.get(component.tool_id);
      const integration = integrationById.get(component.integration_id);
      return !tool || tool.status !== "published" || tool.verification !== "verified" ||
        !integration || integration.tool_id !== component.tool_id || integration.status !== "verified" ||
        !integration.test_evidence_url || !isFresh(integration.last_tested_at);
    })) {
      return NextResponse.json({
        error: "Blueprint approval requires every linked tool and integration to remain published and verified, with current integration evidence."
      }, { status: 409 });
    }
      return NextResponse.json({
        error: "Blueprint approval requires at least one component and one acceptance test, all verified or passed with current evidence from the last 90 days."
      }, { status: 409 });
    }

    const { data: approved, error: approvalError } = await auth.pair.admin.from("solution_blueprints")
      .update({
        status: "verified",
        test_status: "passed",
        last_tested_at: now,
        verified_by: auth.userId,
        verified_at: now,
        verification_notes: notes,
        verification_evidence_url: evidenceUrl,
        updated_at: now
      })
      .eq("id", blueprintId)
      .in("status", ["draft", "in_review"])
      .select("id,slug,status,test_status,last_tested_at,verified_by,verified_at,verification_notes,verification_evidence_url")
      .maybeSingle();
    if (approvalError) return NextResponse.json({ error: "Could not approve the blueprint." }, { status: 502 });
    if (!approved) return NextResponse.json({ error: "The blueprint changed state. Refresh before retrying." }, { status: 409 });
    return NextResponse.json({ ok: true, blueprint: approved, message: "Blueprint approved using current, human-attested component and acceptance-test evidence." }, {
      headers: { "Cache-Control": "no-store", "Vary": "Authorization" }
    });
  }

  if (kind === "test") {
    const testId = clean(body.test_id, 64);
    const status = clean(body.status, 20);
    const actualResult = clean(body.actual_result, 1_000);
    if (!validUuid(testId) || !["passed", "failed", "blocked"].includes(status) || actualResult.length < 5) {
      return NextResponse.json({ error: "Provide a valid test_id, result status, and actual test result." }, { status: 400 });
    }

    const { data: test, error: testError } = await auth.pair.admin.from("solution_blueprint_tests")
      .select("id,blueprint_id,test_name,status")
      .eq("id", testId)
      .eq("blueprint_id", blueprintId)
      .maybeSingle();
    if (testError) return NextResponse.json({ error: "Could not load the acceptance test." }, { status: 502 });
    if (!test) return NextResponse.json({ error: "Acceptance test not found for this blueprint." }, { status: 404 });

    const { data: run, error: runError } = await auth.pair.admin.from("solution_blueprint_test_runs")
      .insert({
        blueprint_test_id: testId,
        blueprint_id: blueprintId,
        status,
        actual_result: actualResult,
        evidence_url: evidenceUrl,
        tested_by: auth.userId,
        tested_at: now,
        verification_notes: notes
      })
      .select("id,blueprint_test_id,blueprint_id,status,actual_result,evidence_url,tested_by,tested_at,verification_notes")
      .single();
    if (runError || !run) return NextResponse.json({ error: "Could not append the acceptance-test evidence record." }, { status: 502 });

    const { data: updated, error: updateError } = await auth.pair.admin.from("solution_blueprint_tests")
      .update({
        actual_result: actualResult,
        status,
        evidence_url: evidenceUrl,
        tested_at: now,
        tested_by: auth.userId,
        verification_notes: notes
      })
      .eq("id", testId)
      .eq("blueprint_id", blueprintId)
      .select("id,blueprint_id,test_name,expected_result,actual_result,status,evidence_url,tested_at,tested_by,verification_notes")
      .maybeSingle();

    if (updateError || !updated) {
      return NextResponse.json({ error: "The evidence run was recorded, but the current test summary could not be updated. Refresh and reconcile the test record." }, { status: 502 });
    }

    return NextResponse.json({ ok: true, test: updated, run, message: "Evidence recorded as a human-attested test result. The platform did not execute the test itself." }, {
      headers: { "Cache-Control": "no-store", "Vary": "Authorization" }
    });
  }

  const componentId = clean(body.component_id, 64);
  if (!validUuid(componentId)) return NextResponse.json({ error: "A valid component_id is required." }, { status: 400 });

  const { data: component, error: componentError } = await auth.pair.admin.from("solution_blueprint_components")
    .select("id,tool_id,integration_id,verification")
    .eq("id", componentId)
    .eq("blueprint_id", blueprintId)
    .maybeSingle();
  if (componentError) return NextResponse.json({ error: "Could not load the blueprint component." }, { status: 502 });
  if (!component) return NextResponse.json({ error: "Component not found for this blueprint." }, { status: 404 });
  if (!["unconfirmed", "needs_review"].includes(component.verification)) {
    return NextResponse.json({ error: "Only unconfirmed or needs-review components can be verified." }, { status: 409 });
  }

  const [{ data: tool, error: toolError }, { data: integration, error: integrationError }] = await Promise.all([
    auth.pair.admin.from("tools").select("id,status,verification").eq("id", component.tool_id).maybeSingle(),
    auth.pair.admin.from("tool_integrations").select("id,tool_id,status,test_evidence_url,last_tested_at").eq("id", component.integration_id).maybeSingle()
  ]);
  if (toolError || integrationError) return NextResponse.json({ error: "Could not validate component dependencies." }, { status: 502 });
  if (!tool || tool.status !== "published" || tool.verification !== "verified" ||
      !integration || integration.tool_id !== component.tool_id || integration.status !== "verified" ||
      !integration.test_evidence_url || !integration.last_tested_at ||
      !Number.isFinite(Date.parse(integration.last_tested_at)) ||
      Date.now() - Date.parse(integration.last_tested_at) > 90 * 86400000 ||
      Date.parse(integration.last_tested_at) > Date.now()) {
    return NextResponse.json({ error: "The linked tool and integration must be verified, with current integration test evidence." }, { status: 409 });
  }

  const { data: updated, error: updateError } = await auth.pair.admin.from("solution_blueprint_components")
    .update({
      verification: "verified",
      verification_evidence_url: evidenceUrl,
      verified_by: auth.userId,
      verified_at: now,
      verification_notes: notes
    })
    .eq("id", componentId)
    .eq("blueprint_id", blueprintId)
    .in("verification", ["unconfirmed", "needs_review"])
    .select("id,blueprint_id,tool_id,integration_id,component_role,verification,verification_evidence_url,verified_by,verified_at,verification_notes")
    .maybeSingle();

  if (updateError) return NextResponse.json({ error: "Could not verify the blueprint component." }, { status: 502 });
  if (!updated) return NextResponse.json({ error: "The component changed state. Refresh the blueprint and retry." }, { status: 409 });

  return NextResponse.json({ ok: true, component: updated, message: "Component verification evidence recorded by the authenticated administrator." }, {
    headers: { "Cache-Control": "no-store", "Vary": "Authorization" }
  });
}
