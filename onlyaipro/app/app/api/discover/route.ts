import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";
import { supabase } from "@/lib/supabase";
import { calculateTaskFit } from "@/lib/recommendations";

const allowedLocales = new Set(["en", "fr", "ar"]);
const normalize = (value: unknown, max = 180) =>
  typeof value === "string" ? value.trim().slice(0, max) : "";

export async function POST(request: NextRequest) {
  if (!supabase) return NextResponse.json({ error: "Catalog connection is not configured." }, { status: 503 });
  const contentLength = Number(request.headers.get("content-length") ?? 0);
  if (contentLength > 8_192) return NextResponse.json({ error: "Request is too large." }, { status: 413 });

  let body: Record<string, unknown>;
  try {
    // Enforce the limit on bytes actually received, not only the optional
    // Content-Length header (which may be absent or inaccurate).
    const reader = request.body?.getReader();
    if (!reader) return NextResponse.json({ error: "Invalid request body." }, { status: 400 });

    const chunks: Uint8Array[] = [];
    let totalBytes = 0;
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      totalBytes += value.byteLength;
      if (totalBytes > 8_192) {
        await reader.cancel();
        return NextResponse.json({ error: "Request is too large." }, { status: 413 });
      }
      chunks.push(value);
    }

    const bytes = new Uint8Array(totalBytes);
    let offset = 0;
    for (const chunk of chunks) {
      bytes.set(chunk, offset);
      offset += chunk.byteLength;
    }

    const parsed: unknown = JSON.parse(new TextDecoder().decode(bytes));
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
      return NextResponse.json({ error: "Invalid request body." }, { status: 400 });
    }
    body = parsed as Record<string, unknown>;
  } catch {
    return NextResponse.json({ error: "Invalid request body." }, { status: 400 });
  }

  const task = normalize(body.task, 240);
  const locale = normalize(body.locale, 2);
  const country = normalize(body.country, 2).toUpperCase();
  const language = normalize(body.language, 12);
  const pricing = normalize(body.pricing, 24);
  const category = normalize(body.category, 100);

  if (!task) return NextResponse.json({ error: "Describe the task you want to complete." }, { status: 400 });
  if (!allowedLocales.has(locale)) return NextResponse.json({ error: "Unsupported locale." }, { status: 400 });

  const { data, error } = await supabase
    .from("tools")
    .select("id,slug,website_url,verification,tool_translations!inner(locale,name,tagline,description),tool_categories(categories(slug)),tool_tasks(relevance,tasks(slug,task_translations(locale,name,synonyms))),pricing_plans(pricing,verification,active),tool_languages(language_code,capability,verification),tool_countries(country_code,availability)")
    .eq("status", "published")
    .eq("tool_translations.locale", locale)
    .limit(100);

  if (error) return NextResponse.json({ error: "Catalog query failed." }, { status: 502 });

  // Evidence timestamps are intentionally not readable by public API roles.
  // Fetch only the freshness metadata server-side with the service-role key.
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  if (!serviceRoleKey || !supabaseUrl) {
    return NextResponse.json({ error: "Catalog verification service is not configured." }, { status: 503 });
  }
  const serviceClient = createClient(supabaseUrl, serviceRoleKey, {
    auth: { persistSession: false, autoRefreshToken: false }
  });
  const toolIds = (data ?? []).map((tool) => tool.id);
  const evidenceByTool = new Map<string, number>();
  if (toolIds.length > 0) {
    const { data: evidenceRows, error: evidenceError } = await serviceClient
      .from("tool_sources")
      .select("tool_id,checked_at")
      .in("tool_id", toolIds)
      .eq("reliability", "official");
    if (evidenceError) {
      return NextResponse.json({ error: "Catalog verification query failed." }, { status: 502 });
    }
    for (const row of evidenceRows ?? []) {
      const checkedAt = row.checked_at ? new Date(row.checked_at).getTime() : 0;
      if (Number.isFinite(checkedAt) && checkedAt > (evidenceByTool.get(row.tool_id) ?? 0)) {
        evidenceByTool.set(row.tool_id, checkedAt);
      }
    }
  }

  const now = Date.now();

  const ranked = (data ?? []).map((tool) => {
    const translation = tool.tool_translations?.[0];
    const searchableText = [translation?.name, translation?.tagline, translation?.description]
      .filter(Boolean).join(" ").toLocaleLowerCase();

    const taskRows = (tool.tool_tasks ?? []).flatMap((link) => {
      const taskRelation = link.tasks;
      const taskRecords = Array.isArray(taskRelation) ? taskRelation : taskRelation ? [taskRelation] : [];
      return taskRecords.flatMap((taskRecord) =>
        (taskRecord.task_translations ?? []).filter((row) => row.locale === locale)
      );
    });
    const taskFit = calculateTaskFit(
      task,
      taskRows.flatMap((row) => [row.name, ...(row.synonyms ?? [])]).filter(Boolean),
      searchableText
    );
    const categorySlugs = (tool.tool_categories ?? [])
      .flatMap((link) => {
        const categoryRelation = link.categories;
        const categoryRecords = Array.isArray(categoryRelation) ? categoryRelation : categoryRelation ? [categoryRelation] : [];
        return categoryRecords.map((item) => item.slug);
      }).filter(Boolean);

    const languageRows = (tool.tool_languages ?? []).filter((row) =>
      (row.capability === "input" || row.capability === "output") && row.verification === "verified"
    );
    const pricingRows = (tool.pricing_plans ?? []).filter((row) =>
      row.active && row.verification === "verified"
    );
    const countryRows = (tool.tool_countries ?? []).filter((row) =>
      row.country_code === country && row.availability === "verified"
    );

    const languageOK = !language || languageRows.some((row) =>
      row.language_code.toLowerCase() === language.toLowerCase()
    );
    const pricingOK = !pricing || pricingRows.some((row) => row.pricing === pricing);
    const countryOK = !country || countryRows.length > 0;
    const categoryOK = !category || categorySlugs.includes(category);
    const taskOK = taskFit.eligible;
    const eligible = taskOK && languageOK && pricingOK && countryOK && categoryOK;

    const latestCheck = evidenceByTool.get(tool.id) ?? 0;
    const fresh = latestCheck > 0 && now - latestCheck <= 90 * 24 * 60 * 60 * 1000;

    const parts = {
      task_fit: taskFit.score,
      budget_fit: pricing ? (pricingOK ? 20 : 0) : 20,
      language_fit: language ? (languageOK ? 15 : 0) : 15,
      ease_of_use: translation?.description ? 10 : translation?.tagline ? 6 : 0,
      quality_and_evidence: (tool.verification === "verified" ? 6 : tool.verification === "needs_review" ? 3 : 0) + (taskRows.length > 0 ? 4 : 0),
      availability: country ? (countryOK ? 10 : 0) : (tool.website_url ? 5 : 0),
      data_freshness: fresh ? 5 : 0
    };

    const score = Object.values(parts).reduce((sum, value) => sum + value, 0);
    return {
      id: tool.id,
      slug: tool.slug,
      name: translation?.name,
      tagline: translation?.tagline,
      website_url: tool.website_url,
      verification: tool.verification,
      score,
      parts,
      eligible,
      matched_tasks: taskRows.map((row) => row.name).filter(Boolean),
      categories: categorySlugs,
      pricing: pricingRows.map((row) => row.pricing),
      languages: languageRows.map((row) => row.language_code),
      data_freshness: fresh ? "checked_within_90_days" : "stale_or_unverified"
    };
  })
    .filter((candidate) => candidate.eligible && candidate.score > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, 20);

  return NextResponse.json({
    results: ranked,
    count: ranked.length,
    method: "transparent-rule-based-v2",
    score_weights: {
      task_fit: 30,
      budget_fit: 20,
      language_fit: 15,
      ease_of_use: 10,
      quality_and_evidence: 10,
      availability: 10,
      data_freshness: 5
    },
    note: "Scores are relevance estimates, not quality ratings. Unverified claims are not treated as verified."
  });
}
