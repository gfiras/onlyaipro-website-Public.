import { NextRequest, NextResponse } from "next/server";
import { supabase } from "@/lib/supabase";

const allowedLocales = new Set(["en", "fr", "ar"]);
const normalize = (value: unknown, max = 180) =>
  typeof value === "string" ? value.trim().slice(0, max) : "";

export async function POST(request: NextRequest) {
  if (!supabase) return NextResponse.json({ error: "Catalog connection is not configured." }, { status: 503 });

  let body: any;
  try {
    body = await request.json();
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
    .select("id,slug,website_url,verification,tool_translations!inner(locale,name,tagline,description),tool_categories(categories(slug)),tool_tasks(relevance,tasks(slug,task_translations(locale,name,synonyms))),pricing_plans(pricing,verification,active),tool_languages(language_code,capability,verification),tool_countries(country_code,availability),tool_sources(checked_at,reliability)")
    .eq("status", "published")
    .eq("tool_translations.locale", locale)
    .limit(100);

  if (error) return NextResponse.json({ error: "Catalog query failed." }, { status: 502 });

  const terms = task.toLocaleLowerCase().split(/[^\\p{L}\\p{N}]+/u).filter((term: string) => term.length > 2);
  const now = Date.now();

  const ranked = (data ?? []).map((tool: any) => {
    const translation = tool.tool_translations?.[0];
    const searchableText = [translation?.name, translation?.tagline, translation?.description]
      .filter(Boolean).join(" ").toLocaleLowerCase();

    const taskRows = (tool.tool_tasks ?? []).flatMap((link: any) =>
      (link.tasks?.task_translations ?? []).filter((row: any) => row.locale === locale)
    );
    const taskMatch = taskRows.some((row: any) =>
      [row.name, ...(row.synonyms ?? [])].some((value: string) =>
        terms.some((term: string) => value.toLocaleLowerCase().includes(term))
      )
    );
    const textMatches = terms.filter((term: string) => searchableText.includes(term)).length;
    const categorySlugs = (tool.tool_categories ?? [])
      .map((link: any) => link.categories?.slug).filter(Boolean);

    const languageRows = (tool.tool_languages ?? []).filter((row: any) =>
      (row.capability === "input" || row.capability === "output") && row.verification === "verified"
    );
    const pricingRows = (tool.pricing_plans ?? []).filter((row: any) =>
      row.active && row.verification === "verified"
    );
    const countryRows = (tool.tool_countries ?? []).filter((row: any) =>
      row.country_code === country && row.availability === "verified"
    );

    const languageOK = !language || languageRows.some((row: any) =>
      row.language_code.toLowerCase() === language.toLowerCase()
    );
    const pricingOK = !pricing || pricingRows.some((row: any) => row.pricing === pricing);
    const countryOK = !country || countryRows.length > 0;
    const categoryOK = !category || categorySlugs.includes(category);
    const eligible = languageOK && pricingOK && countryOK && categoryOK;

    const latestCheck = (tool.tool_sources ?? [])
      .map((source: any) => source.checked_at ? new Date(source.checked_at).getTime() : 0)
      .filter((value: number) => Number.isFinite(value) && value > 0)
      .reduce((latest: number, value: number) => Math.max(latest, value), 0);
    const fresh = latestCheck > 0 && now - latestCheck <= 90 * 24 * 60 * 60 * 1000;

    const parts = {
      task_fit: taskMatch ? 30 : Math.min(24, textMatches * 6),
      budget_fit: pricing ? (pricingOK ? 20 : 0) : 20,
      language_fit: language ? (languageOK ? 15 : 0) : 15,
      ease_of_use: translation?.description ? 10 : translation?.tagline ? 6 : 0,
      quality_and_evidence: (tool.verification === "verified" ? 6 : tool.verification === "needs_review" ? 3 : 0) + (taskRows.length > 0 ? 4 : 0),
      availability: country ? (countryOK ? 10 : 0) : (tool.website_url ? 5 : 0),
      data_freshness: fresh ? 5 : 0
    };

    const score = Object.values(parts).reduce((sum: number, value: number) => sum + value, 0);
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
      matched_tasks: taskRows.map((row: any) => row.name).filter(Boolean),
      categories: categorySlugs,
      pricing: pricingRows.map((row: any) => row.pricing),
      languages: languageRows.map((row: any) => row.language_code),
      data_freshness: fresh ? "checked_within_90_days" : "stale_or_unverified"
    };
  })
    .filter((candidate: any) => candidate.eligible && candidate.score > 0)
    .sort((a: any, b: any) => b.score - a.score)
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
