import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";
import { readBoundedJson } from "@/lib/request-body";
import { buildConceptPreview, validateConceptPreview, type ConceptPreviewLocale } from "@/lib/concept-preview";

const isRecord = (value: unknown): value is Record<string, unknown> =>
  Boolean(value) && typeof value === "object" && !Array.isArray(value);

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

function previewOrigin() {
  const configured = process.env.NEXT_PUBLIC_SITE_URL;
  if (!configured) return null;
  try {
    const parsed = new URL(configured);
    if (parsed.protocol !== "https:" || parsed.username || parsed.password) return null;
    return parsed.origin;
  } catch {
    return null;
  }
}

export async function POST(request: NextRequest) {
  const pair = clients();
  if (!pair) return NextResponse.json({ error: "Preview service is not configured." }, { status: 503 });
  const origin = previewOrigin();
  if (!origin) {
    return NextResponse.json({ error: "A trusted HTTPS site origin is required before generating customer previews." }, { status: 503 });
  }

  const token = request.headers.get("authorization")?.match(/^Bearer\s+(.+)$/i)?.[1];
  if (!token) return NextResponse.json({ error: "Sign in before generating a preview." }, { status: 401 });
  const { data: authData, error: authError } = await pair.auth.auth.getUser(token);
  if (authError || !authData.user) return NextResponse.json({ error: "Your session is invalid." }, { status: 401 });

  const body = await readBoundedJson(request, 1_024);
  if (!isRecord(body) || typeof body.proposal_id !== "string" ||
      !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(body.proposal_id)) {
    return NextResponse.json({ error: "A valid proposal_id is required." }, { status: 400 });
  }

  const { data: proposal, error: proposalError } = await pair.admin.from("solution_proposals")
    .select("id,request_id,user_id,title,summary,scope,status,currency,estimated_days_min,estimated_days_max,total_setup_amount,recurring_monthly_amount,annual_billed_total,proposal_line_items(id,title,provider_name,amount,currency,billing_interval)")
    .eq("id", body.proposal_id)
    .eq("user_id", authData.user.id)
    .maybeSingle();

  if (proposalError) return NextResponse.json({ error: "Could not load the selected proposal." }, { status: 502 });
  if (!proposal) return NextResponse.json({ error: "Proposal not found." }, { status: 404 });
  if (proposal.status !== "selected") {
    return NextResponse.json({ error: "Select this proposal before generating its preview." }, { status: 409 });
  }

  const [{ data: requestRow, error: requestError }, { data: preview, error: previewError }] = await Promise.all([
    pair.admin.from("customer_requests").select("id,locale").eq("id", proposal.request_id).eq("user_id", authData.user.id).maybeSingle(),
    pair.admin.from("solution_previews").select("id,status,started_at,preview_url,test_report,expires_at").eq("proposal_id", proposal.id).eq("user_id", authData.user.id).maybeSingle()
  ]);
  if (requestError || previewError) return NextResponse.json({ error: "Could not load preview ownership records." }, { status: 502 });
  if (!requestRow || !preview) return NextResponse.json({ error: "The selected proposal has no preview record." }, { status: 409 });

  if (preview.status === "ready" && preview.preview_url &&
      (preview.expires_at && Date.parse(preview.expires_at) > Date.now()) &&
      preview.test_report?.result === "passed") {
    return NextResponse.json({ ok: true, preview, already_ready: true }, {
      headers: { "Cache-Control": "no-store", "Vary": "Authorization" }
    });
  }

  let currentStatus = preview.status;
  if (currentStatus === "ready") {
    const { error } = await pair.admin.from("solution_previews")
      .update({ status: "expired", updated_at: new Date().toISOString() })
      .eq("id", preview.id).eq("user_id", authData.user.id).eq("status", "ready");
    if (error) return NextResponse.json({ error: "Could not expire the previous preview." }, { status: 502 });
    currentStatus = "expired";
  } else if (currentStatus === "building") {
    const startedAt = preview.started_at ? Date.parse(preview.started_at) : 0;
    if (startedAt && Date.now() - startedAt < 15 * 60 * 1000) {
      return NextResponse.json({ error: "A preview build is already in progress." }, { status: 409 });
    }
    const now = new Date().toISOString();
    const { error } = await pair.admin.from("solution_previews")
      .update({ status: "failed", completed_at: now, failure_code: "build_timeout", updated_at: now })
      .eq("id", preview.id).eq("user_id", authData.user.id).eq("status", "building");
    if (error) return NextResponse.json({ error: "Could not recover the expired preview build." }, { status: 502 });
    currentStatus = "failed";
  }

  if (!["not_started", "failed", "expired"].includes(currentStatus)) {
    return NextResponse.json({ error: "This preview cannot be restarted from its current state." }, { status: 409 });
  }

  const startedAt = new Date().toISOString();
  const { data: claimed, error: claimError } = await pair.admin.from("solution_previews")
    .update({
      status: "building",
      preview_provider: "static-concept",
      started_at: startedAt,
      completed_at: null,
      failure_code: null,
      preview_url: null,
      test_report: {},
      limitations: [],
      updated_at: startedAt
    })
    .eq("id", preview.id)
    .eq("user_id", authData.user.id)
    .eq("status", currentStatus)
    .select("id")
    .maybeSingle();

  if (claimError) return NextResponse.json({ error: "Could not start the preview build." }, { status: 502 });
  if (!claimed) return NextResponse.json({ error: "Another preview request has already claimed this build." }, { status: 409 });

  const locale = (["ar", "en", "fr"].includes(requestRow.locale) ? requestRow.locale : "en") as ConceptPreviewLocale;
  const concept = buildConceptPreview({
    title: proposal.title,
    summary: proposal.summary,
    scope: proposal.scope,
    lineItems: proposal.proposal_line_items,
    locale
  });

  if (!concept) {
    const now = new Date().toISOString();
    await pair.admin.from("solution_previews")
      .update({
        status: "failed",
        completed_at: now,
        failure_code: "concept_validation_failed",
        test_report: { result: "failed", test_type: "concept_preview_structure", checks: [] },
        updated_at: now
      })
      .eq("id", preview.id).eq("user_id", authData.user.id).eq("status", "building");
    return NextResponse.json({ error: "The selected proposal does not contain enough structured information for a safe concept preview." }, { status: 422 });
  }

  const report = {
    ...validateConceptPreview(concept),
    generated_at: new Date().toISOString(),
    preview_provider: "static-concept",
    preview: concept
  };

  if (report.result !== "passed") {
    const now = new Date().toISOString();
    await pair.admin.from("solution_previews")
      .update({
        status: "failed",
        completed_at: now,
        failure_code: "concept_checks_failed",
        test_report: report,
        updated_at: now
      })
      .eq("id", preview.id).eq("user_id", authData.user.id).eq("status", "building");
    return NextResponse.json({ error: "The concept preview did not pass its render checks." }, { status: 422 });
  }

  const previewUrl = new URL("/solutions", origin);
  previewUrl.searchParams.set("preview", preview.id);
  const completedAt = new Date().toISOString();
  const expiresAt = new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString();

  const { data: ready, error: readyError } = await pair.admin.from("solution_previews")
    .update({
      status: "ready",
      preview_url: previewUrl.toString(),
      test_report: report,
      limitations: concept.limitations,
      completed_at: completedAt,
      expires_at: expiresAt,
      failure_code: null,
      updated_at: completedAt
    })
    .eq("id", preview.id)
    .eq("user_id", authData.user.id)
    .eq("status", "building")
    .select("id,status,preview_provider,preview_url,test_report,limitations,expires_at,completed_at")
    .maybeSingle();

  if (readyError || !ready) {
    return NextResponse.json({ error: "The preview passed its checks but could not be saved. Please refresh your workspace." }, { status: 502 });
  }

  return NextResponse.json({ ok: true, preview: ready, already_ready: false }, {
    headers: { "Cache-Control": "no-store", "Vary": "Authorization" }
  });
}
