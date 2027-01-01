import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";
import { canGenerateProposals, getQuoteReadiness, parsePositiveAmount, type BlueprintCandidate, type BlueprintCostLine, type SolutionTier } from "@/lib/solution-architect";

const isRecord = (value: unknown): value is Record<string, unknown> =>
  Boolean(value) && typeof value === "object" && !Array.isArray(value);
const asRows = <T,>(value: T | T[] | null | undefined): T[] =>
  value ? (Array.isArray(value) ? value : [value]) : [];
const fresh = (value: string | null | undefined) =>
  Boolean(value && Number.isFinite(Date.parse(value)) && Date.now() >= Date.parse(value) && Date.now() - Date.parse(value) <= 90 * 86400000);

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

async function getUser(request: NextRequest) {
  const pair = clients();
  if (!pair) return { error: "Proposal service is not configured.", status: 503 as const };
  const token = request.headers.get("authorization")?.match(/^Bearer\s+(.+)$/i)?.[1];
  if (!token) return { error: "Sign in to request solution options.", status: 401 as const };
  const { data, error } = await pair.auth.auth.getUser(token);
  if (error || !data.user) return { error: "Your session is invalid.", status: 401 as const };
  return { pair, user: data.user };
}

function pickVendorPlan(tool: Record<string, unknown>): BlueprintCostLine | null {
  const plans = asRows(tool.pricing_plans as Record<string, unknown> | Record<string, unknown>[] | null);
  const sources = asRows(tool.tool_sources as Record<string, unknown> | Record<string, unknown>[] | null);
  const choices = plans.flatMap((plan) => {
    if (plan.active !== true || plan.verification !== "verified") return [];
    const source = sources.find((item) => {
      const claims = Array.isArray(item.supports_claims) ? item.supports_claims : [];
      const supportsPrice = plan.pricing === "paid"
        ? claims.includes("paid_plan_price") && (plan.billing_interval === "month" || plan.billing_interval === "year")
        : plan.pricing === "free"
          ? ["free_plan_availability", "free_standard_tier", "free_hobby_plan", "free_mode_no_cost"].some((claim) => claims.includes(claim))
          : false;
      return item.reliability === "official" &&
        typeof item.source_url === "string" &&
        item.source_url.startsWith("https://") &&
        fresh(item.checked_at as string | null) &&
        supportsPrice;
    });
    if (!source) return [];
    if (plan.pricing === "free") {
      return [{
        name: String(plan.plan_name ?? "Verified free plan"),
        amount: 0,
        currency: "USD",
        interval: "month" as const,
        verified: true,
        sourceUrl: String(source.source_url)
      }];
    }
    const amount = parsePositiveAmount(plan.amount);
    if (plan.pricing !== "paid" || amount === null || typeof plan.currency !== "string" || plan.currency !== "USD") return [];
    if (plan.billing_interval !== "month" && plan.billing_interval !== "year") return [];
    return [{
      name: String(plan.plan_name ?? "Verified paid plan"),
      amount,
      currency: plan.currency,
      interval: plan.billing_interval as "month" | "year",
      verified: true,
      sourceUrl: String(source.source_url)
    }];
  });
  return choices.sort((a, b) => {
    const monthlyA = a.amount / (a.interval === "year" ? 12 : 1);
    const monthlyB = b.amount / (b.interval === "year" ? 12 : 1);
    return monthlyA - monthlyB;
  })[0] ?? null;
}

function matchesRequest(domain: string, slug: string, outcome: string, requestText: string) {
  const haystack = `${domain} ${slug} ${outcome}`.toLocaleLowerCase();
  const terms = requestText.toLocaleLowerCase().split(/[^\p{L}\p{N}]+/u).filter((term) => term.length >= 3);
  return terms.some((term) => haystack.includes(term) || (term === "عيادة" && /clinic|medical|health/.test(haystack)) || (term === "clinique" && /clinic|medical/.test(haystack)));
}

export async function POST(request: NextRequest) {
  const auth = await getUser(request);
  if ("error" in auth) return NextResponse.json({ error: auth.error }, { status: auth.status });
  let body: unknown;
  try { body = await request.json(); } catch { return NextResponse.json({ error: "Invalid request body." }, { status: 400 }); }
  if (!isRecord(body) || typeof body.request_id !== "string" || !/^[0-9a-f-]{36}$/i.test(body.request_id)) {
    return NextResponse.json({ error: "A valid request_id is required." }, { status: 400 });
  }

  const { data: customerRequest, error: requestError } = await auth.pair.admin.from("customer_requests")
    .select("id,user_id,request_title,request_description,business_type,locale,requirements,status")
    .eq("id", body.request_id).eq("user_id", auth.user.id).maybeSingle();
  if (requestError || !customerRequest) return NextResponse.json({ error: "Request not found." }, { status: 404 });
  if (!canGenerateProposals(customerRequest.status)) {
    return NextResponse.json({ error: "Solution options can only be generated while this request is in intake or clarification. Previewed, selected, active, delivered, and archived requests cannot be repriced." }, { status: 409 });
  }

  const { data: blueprints, error: blueprintError } = await auth.pair.admin.from("solution_blueprints")
    .select("id,slug,business_domain,option_tier,outcome,status,test_status,last_tested_at,estimated_days_min,estimated_days_max,solution_blueprint_translations(locale,title,summary),solution_blueprint_components(id,component_role,verification,source_url,integration_method,tool_integrations!solution_blueprint_components_integration_tool_fkey(id,integration_name,status,docs_url,last_tested_at,test_evidence_url,supports_actions),tools(id,slug,status,verification,tool_translations(locale,name),tool_sources(source_url,reliability,checked_at,supports_claims),pricing_plans(id,plan_name,pricing,amount,currency,billing_interval,verification,active))),solution_blueprint_tests(id,status,tested_at,evidence_url)")
    .eq("status", "verified").eq("test_status", "passed")
    .order("estimated_days_min", { ascending: true });
  if (blueprintError) return NextResponse.json({ error: "Could not load the verified solution library." }, { status: 502 });

  const { data: rates, error: ratesError } = await auth.pair.admin.from("solution_service_rates")
    .select("service_code,service_name,amount,currency,billing_interval,verified,effective_at")
    .eq("active", true).eq("verified", true).lte("effective_at", new Date().toISOString());
  if (ratesError) return NextResponse.json({ error: "Could not load the current service price book." }, { status: 502 });

  const answers = isRecord(customerRequest.requirements) ? customerRequest.requirements : {};
  if (Object.values(answers).filter((value) => typeof value === "string" && value.trim().length > 0).length < 3) {
    return NextResponse.json({ status: "clarifying", proposals: [], message: "Please answer at least three clarification questions before requesting solution options." }, { status: 409 });
  }
  const requestText = [customerRequest.request_title, customerRequest.request_description, customerRequest.business_type ?? "", JSON.stringify(answers)].join(" ");
  const eligible: Array<{ tier: SolutionTier; blueprint: Record<string, unknown>; candidate: BlueprintCandidate; title: string; summary: string; components: Record<string, unknown>[] }> = [];

  for (const raw of blueprints ?? []) {
    const blueprint = raw as unknown as Record<string, unknown>;
    const domain = String(blueprint.business_domain ?? "");
    const slug = String(blueprint.slug ?? "");
    const outcome = String(blueprint.outcome ?? "");
    if (!matchesRequest(domain, slug, outcome, requestText)) continue;
    if (!fresh(blueprint.last_tested_at as string | null)) continue;

    const components = asRows(blueprint.solution_blueprint_components as Record<string, unknown>[] | null);
    const tests = asRows(blueprint.solution_blueprint_tests as Record<string, unknown>[] | null);
    if (!components.length || !tests.length || tests.some((test) => test.status !== "passed" || !fresh(test.tested_at as string | null) || typeof test.evidence_url !== "string" || !test.evidence_url.startsWith("https://"))) continue;

    const componentTools = components.map((component) => {
      const tool = asRows(component.tools as Record<string, unknown> | Record<string, unknown>[] | null)[0];
      const integration = asRows(component.tool_integrations as Record<string, unknown> | Record<string, unknown>[] | null)[0];
      return { component, tool, integration };
    });
    if (componentTools.some(({ component, tool, integration }) =>
      component.verification !== "verified" ||
      typeof component.source_url !== "string" || !component.source_url.startsWith("https://") ||
      typeof component.integration_method !== "string" || !component.integration_method ||
      !tool || tool.status !== "published" || tool.verification !== "verified" ||
      !integration || integration.status !== "verified" ||
      typeof integration.docs_url !== "string" || !integration.docs_url.startsWith("https://") ||
      typeof integration.test_evidence_url !== "string" || !integration.test_evidence_url.startsWith("https://") ||
      !fresh(integration.last_tested_at as string | null) ||
      !Array.isArray(integration.supports_actions) || integration.supports_actions.length === 0
    )) continue;

    const vendorCosts = componentTools.map(({ component, tool }) => {
      const selected = pickVendorPlan(tool as Record<string, unknown>);
      if (!selected) return null;
      const translations = asRows(tool?.tool_translations as Record<string, unknown> | Record<string, unknown>[] | null);
      const toolName = String((translations.find((row) => row.locale === customerRequest.locale) ?? translations.find((row) => row.locale === "en"))?.name ?? tool?.slug ?? component.component_role);
      return { ...selected, name: `${selected.name} — ${toolName}` };
    });
    if (vendorCosts.some((line) => line === null)) continue;

    const setupRate = (rates ?? []).find((rate) => rate.service_code === "solution_setup" && rate.verified === true && rate.currency === "USD" && rate.billing_interval === "one_time");
    if (!setupRate) continue;
    const serviceFee: BlueprintCostLine = {
      name: String(setupRate.service_name),
      amount: Number(setupRate.amount),
      currency: String(setupRate.currency),
      interval: "one_time",
      verified: true,
      sourceUrl: null,
      sourceRequired: false
    };
    const tier = blueprint.option_tier as SolutionTier;
    if (!["starter", "balanced", "advanced"].includes(tier)) continue;
    const candidate: BlueprintCandidate = {
      id: String(blueprint.id),
      slug,
      tier,
      title: outcome,
      summary: outcome,
      estimatedDaysMin: typeof blueprint.estimated_days_min === "number" ? blueprint.estimated_days_min : null,
      estimatedDaysMax: typeof blueprint.estimated_days_max === "number" ? blueprint.estimated_days_max : null,
      status: String(blueprint.status),
      testStatus: String(blueprint.test_status),
      lastTestedAt: blueprint.last_tested_at as string | null,
      componentsVerified: true,
      integrationsVerified: true,
      costs: vendorCosts as BlueprintCostLine[],
      serviceFee
    };
    const readiness = getQuoteReadiness(candidate);
    if (!readiness.ready || !readiness.quote) continue;
    const translations = asRows(blueprint.solution_blueprint_translations as Record<string, unknown>[] | null);
    const translation = translations.find((item) => item.locale === customerRequest.locale) ?? translations.find((item) => item.locale === "en");
    eligible.push({
      tier,
      blueprint,
      candidate,
      title: String(translation?.title ?? outcome),
      summary: String(translation?.summary ?? outcome),
      components
    });
  }

  const tiers: SolutionTier[] = ["starter", "balanced", "advanced"];
  const selected = tiers.flatMap((tier) => {
    const options = eligible.filter((item) => item.tier === tier);
    return options.slice(0, 1);
  });
  if (!selected.length) {
    return NextResponse.json({
      status: "needs_research",
      proposals: [],
      message: "No verified, recently tested solution blueprint with complete vendor pricing and an approved OnlyAiPro service rate matches this request yet. No price or delivery promise has been invented."
    }, { headers: { "Cache-Control": "no-store" } });
  }

  const proposals = [];
  for (const option of selected) {
    const quote = getQuoteReadiness(option.candidate).quote;
    if (!quote) continue;
    const toolIds = option.components.map((component) => {
      const tool = asRows(component.tools as Record<string, unknown> | Record<string, unknown>[] | null)[0];
      return String(tool?.id ?? "");
    }).filter(Boolean);
    const tier = option.tier;
    const { data: proposal, error: proposalError } = await auth.pair.admin.from("solution_proposals")
      .upsert({
        request_id: customerRequest.id,
        user_id: auth.user.id,
        option_key: tier,
        title: option.title,
        summary: option.summary,
        scope: option.components.map((component) => ({ role: component.component_role, integration_method: component.integration_method })),
        tool_ids: toolIds,
        estimated_days_min: option.candidate.estimatedDaysMin,
        estimated_days_max: option.candidate.estimatedDaysMax,
        currency: quote.currency,
        total_setup_amount: null,
        recurring_monthly_amount: null,
        annual_billed_total: null,
        cost_status: "needs_verification",
        assumptions: ["All prices are based on current verified source records.", "Vendor subscriptions are billed separately by the respective providers.", "Monthly recurring amount is a comparison equivalent; vendor billing intervals are shown on each line item."],
        exclusions: ["No vendor account is purchased or activated by this proposal.", "No production deployment occurs before explicit customer approval."],
        status: "draft"
      }, { onConflict: "request_id,option_key" })
      .select("id,option_key,title,summary,estimated_days_min,estimated_days_max,currency,total_setup_amount,recurring_monthly_amount,cost_status,status")
      .single();
    if (proposalError || !proposal) continue;

    const { error: deleteLinesError } = await auth.pair.admin.from("proposal_line_items").delete().eq("proposal_id", proposal.id);
    if (deleteLinesError) continue;
    const lineItems = quote.lines.map((line, index) => ({
      proposal_id: proposal.id,
      tool_id: index < option.candidate.costs.length ? toolIds[index] : null,
      line_type: index < option.candidate.costs.length ? "third_party_tool" : "setup",
      title: line.name,
      provider_name: index < option.candidate.costs.length ? line.name.split(" — ").pop() ?? "Third-party provider" : "OnlyAiPro",
      amount: line.amount,
      currency: line.currency,
      billing_interval: line.interval,
      verification: "verified",
      source_url: line.sourceUrl
    }));
    const { data: savedLines, error: linesError } = await auth.pair.admin.from("proposal_line_items")
      .insert(lineItems).select("id,line_type,title,provider_name,amount,currency,billing_interval,verification,source_url");
    if (linesError) continue;
    const { error: presentError } = await auth.pair.admin.from("solution_proposals")
      .update({
        total_setup_amount: quote.oneTimeTotal,
        recurring_monthly_amount: quote.monthlyTotal,
        annual_billed_total: quote.annualOnlyCosts,
        cost_status: "verified",
        status: "presented"
      }).eq("id", proposal.id).eq("user_id", auth.user.id);
    if (presentError) continue;
    proposals.push({ ...proposal, total_setup_amount: quote.oneTimeTotal, recurring_monthly_amount: quote.monthlyTotal, annual_billed_total: quote.annualOnlyCosts, cost_status: "verified", status: "presented", lines: savedLines ?? [] });
  }

  if (proposals.length) {
    const { data: transitionedRequest, error: transitionError } = await auth.pair.admin.from("customer_requests")
      .update({ status: "proposed", updated_at: new Date().toISOString() })
      .eq("id", customerRequest.id).eq("user_id", auth.user.id)
      .in("status", ["intake", "clarifying"])
      .select("id").maybeSingle();
    if (transitionError) {
      return NextResponse.json({ error: "Options were assembled, but the request state could not be finalized. Refresh the workspace before continuing." }, { status: 502 });
    }
    if (!transitionedRequest) {
      return NextResponse.json({ error: "The request changed state while options were being assembled. Refresh the workspace before continuing." }, { status: 409 });
    }
  }
  return NextResponse.json({
    status: proposals.length ? "proposed" : "needs_research",
    proposals,
    message: proposals.length
      ? "These options passed the current blueprint, test, integration, price-source and service-rate checks. Review the assumptions and limitations before choosing."
      : "A verified quote could not be assembled. No price or delivery promise has been invented."
  }, { headers: { "Cache-Control": "no-store" } });
}
