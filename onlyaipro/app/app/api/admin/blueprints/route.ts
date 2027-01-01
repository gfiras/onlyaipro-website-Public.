import { getBearerToken } from "@/lib/auth-header";
import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";
import { readBoundedJson } from "@/lib/request-body";

const locales = ["en", "fr", "ar"] as const;
const tiers = new Set(["starter", "balanced", "advanced"]);
type Locale = (typeof locales)[number];

const isRecord = (value: unknown): value is Record<string, unknown> =>
  Boolean(value) && typeof value === "object" && !Array.isArray(value);

const clean = (value: unknown, max: number) =>
  typeof value === "string" ? value.trim().slice(0, max) : "";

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
  if (!pair) return { error: "Blueprint administration is not configured.", status: 503 as const };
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

  const { data, error } = await auth.pair.admin.from("solution_blueprints")
    .select(`
      id,slug,business_domain,option_tier,outcome,status,test_status,
      estimated_days_min,estimated_days_max,constraints,last_tested_at,
      verified_by,verified_at,verification_notes,verification_evidence_url,created_at,updated_at,
      solution_blueprint_translations(locale,title,summary),
      solution_blueprint_components(id,tool_id,integration_id,component_role,required,verification,source_url,setup_notes,verification_evidence_url,verified_by,verified_at,verification_notes),
      solution_blueprint_tests(id,test_name,expected_result,actual_result,status,evidence_url,tested_at,tested_by,verification_notes)
    `)
    .order("updated_at", { ascending: false })
    .limit(100);

  if (error) return NextResponse.json({ error: "Could not load the blueprint library." }, { status: 502 });
  return NextResponse.json({ blueprints: data ?? [] }, {
    headers: { "Cache-Control": "no-store", "Vary": "Authorization" }
  });
}

export async function POST(request: NextRequest) {
  const auth = await authorizedAdmin(request);
  if ("error" in auth) return NextResponse.json({ error: auth.error }, { status: auth.status });

  const body = await readBoundedJson(request, 16_000);
  if (!isRecord(body) || !isRecord(body.translations)) {
    return NextResponse.json({ error: "Provide a valid blueprint and all three translations." }, { status: 400 });
  }

  const slug = clean(body.slug, 100);
  const businessDomain = clean(body.business_domain, 80);
  const tier = clean(body.option_tier, 20);
  const outcome = clean(body.outcome, 1_200);
  const constraints = Array.isArray(body.constraints)
    ? body.constraints.slice(0, 12).map((item) => clean(item, 240)).filter(Boolean)
    : [];

  if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug) ||
      !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(businessDomain) ||
      !tiers.has(tier) || outcome.length < 20 || constraints.length > 12) {
    return NextResponse.json({ error: "Provide a valid slug, domain, tier, outcome, and up to twelve constraints." }, { status: 400 });
  }

  const translations = [] as { locale: Locale; title: string; summary: string }[];
  for (const locale of locales) {
    const row = body.translations[locale];
    if (!isRecord(row)) {
      return NextResponse.json({ error: "English, French, and Arabic translations are required." }, { status: 400 });
    }
    const title = clean(row.title, 160);
    const summary = clean(row.summary, 700);
    if (!title || summary.length < 20) {
      return NextResponse.json({ error: "Each language needs a title and a summary of at least 20 characters." }, { status: 400 });
    }
    translations.push({ locale, title, summary });
  }

  const { data: existing, error: lookupError } = await auth.pair.admin.from("solution_blueprints")
    .select("id,status").eq("slug", slug).maybeSingle();
  if (lookupError) return NextResponse.json({ error: "Could not check the existing blueprint." }, { status: 502 });
  if (existing && existing.status !== "draft") {
    return NextResponse.json({ error: "Only draft blueprints can be edited through this endpoint." }, { status: 409 });
  }

  let blueprintId = existing?.id as string | undefined;
  if (blueprintId) {
    const { data, error } = await auth.pair.admin.from("solution_blueprints")
      .update({
        business_domain: businessDomain,
        option_tier: tier,
        outcome,
        constraints,
        updated_at: new Date().toISOString()
      })
      .eq("id", blueprintId)
      .eq("status", "draft")
      .select("id")
      .maybeSingle();
    if (error) return NextResponse.json({ error: "Could not update the draft blueprint." }, { status: 502 });
    if (!data) return NextResponse.json({ error: "The blueprint changed state and is no longer editable." }, { status: 409 });
  } else {
    const { data, error } = await auth.pair.admin.from("solution_blueprints")
      .insert({
        slug,
        business_domain: businessDomain,
        option_tier: tier,
        outcome,
        constraints,
        status: "draft",
        test_status: "untested",
        estimated_days_min: null,
        estimated_days_max: null,
        last_tested_at: null
      })
      .select("id")
      .single();
    if (error || !data) {
      const status = error?.code === "23505" ? 409 : 502;
      return NextResponse.json({ error: status === 409 ? "A blueprint with this slug already exists." : "Could not create the draft blueprint." }, { status });
    }
    blueprintId = data.id;
  }

  const { error: translationError } = await auth.pair.admin.from("solution_blueprint_translations")
    .upsert(translations.map((row) => ({ blueprint_id: blueprintId, ...row })), { onConflict: "blueprint_id,locale" });
  if (translationError) {
    return NextResponse.json({ error: "Blueprint saved, but translations need repair." }, { status: 502 });
  }

  return NextResponse.json({
    ok: true,
    blueprint_id: blueprintId,
    slug,
    status: "draft",
    test_status: "untested",
    quote_ready: false,
    message: "Draft saved. No integrations, prices, tests, or delivery estimates have been verified."
  }, { status: existing ? 200 : 201, headers: { "Cache-Control": "no-store" } });
}
