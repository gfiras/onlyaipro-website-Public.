import { NextRequest, NextResponse } from "next/server";
import { supabase } from "@/lib/supabase";

const allowedLocales = new Set(["en","fr","ar"]);
const normalize = (value: unknown, max = 180) => typeof value === "string" ? value.trim().slice(0,max) : "";

export async function POST(request: NextRequest) {
  if (!supabase) return NextResponse.json({ error: "Catalog connection is not configured." }, { status: 503 });
  let body: any;
  try { body = await request.json(); } catch { return NextResponse.json({ error: "Invalid request body." }, { status: 400 }); }
  const task = normalize(body.task, 240);
  const locale = normalize(body.locale, 2);
  const country = normalize(body.country, 2).toUpperCase();
  const language = normalize(body.language, 12);
  const pricing = normalize(body.pricing, 24);
  const category = normalize(body.category, 100);
  if (!task) return NextResponse.json({ error: "Describe the task you want to complete." }, { status: 400 });
  if (!allowedLocales.has(locale)) return NextResponse.json({ error: "Unsupported locale." }, { status: 400 });

  const { data, error } = await supabase.from("tools")
    .select("id,slug,website_url,verification,tool_translations!inner(locale,name,tagline,description),tool_categories(categories(slug)),tool_tasks(relevance,tasks(slug,task_translations(locale,name,synonyms))),pricing_plans(pricing,verification,active),tool_languages(language_code,capability,verification),tool_countries(country_code,availability)")
    .eq("status","published").eq("tool_translations.locale",locale).limit(100);
  if (error) return NextResponse.json({ error: "Catalog query failed." }, { status: 502 });

  const terms = task.toLocaleLowerCase().split(/[^\p{L}\p{N}]+/u).filter((x:string)=>x.length>2);
  const ranked = (data ?? []).map((tool:any) => {
    const tr = tool.tool_translations?.[0];
    const text = [tr?.name,tr?.tagline,tr?.description].filter(Boolean).join(" ").toLocaleLowerCase();
    const taskRows = (tool.tool_tasks ?? []).flatMap((x:any) => x.tasks?.task_translations ?? []);
    const taskMatch = taskRows.some((row:any) => [row.name,...(row.synonyms ?? [])].some((s:string)=>terms.some(term=>s.toLocaleLowerCase().includes(term))));
    const textMatches = terms.filter(term=>text.includes(term)).length;
    const categorySlugs = (tool.tool_categories ?? []).map((x:any)=>x.categories?.slug).filter(Boolean);
    const languageRows = (tool.tool_languages ?? []).filter((x:any)=>x.capability==="input" || x.capability==="output");
    const pricingRows = (tool.pricing_plans ?? []).filter((x:any)=>x.active && x.verification==="verified");
    const countryRows = (tool.tool_countries ?? []).filter((x:any)=>x.country_code===country && x.availability==="verified");
    const languageOK = !language || languageRows.some((x:any)=>x.language_code.toLowerCase()===language.toLowerCase());
    const pricingOK = !pricing || pricingRows.some((x:any)=>x.pricing===pricing);
    const countryOK = !country || countryRows.length>0;
    const categoryOK = !category || categorySlugs.includes(category);
    const eligible = languageOK && pricingOK && countryOK && categoryOK;
    const parts = {
      task_fit: taskMatch ? 30 : Math.min(24, textMatches*6),
      budget_fit: pricing ? (pricingOK?20:0) : 20,
      language_fit: language ? (languageOK?15:0) : 15,
      ease_and_metadata: tr?.description ? 10 : tr?.tagline ? 6 : 0,
      verification_quality: tool.verification==="verified" ? 10 : tool.verification==="needs_review" ? 5 : 0,
      feature_evidence: taskRows.length ? 5 : 0,
      availability: country ? (countryOK?10:0) : (tool.website_url?10:0)
    };
    const score = Object.values(parts).reduce((a:number,b:number)=>a+b,0);
    return { id:tool.id,slug:tool.slug,name:tr?.name,tagline:tr?.tagline,website_url:tool.website_url,verification:tool.verification,score,parts,eligible,matched_tasks:taskRows.map((x:any)=>x.name).filter(Boolean),categories:categorySlugs,pricing:pricingRows.map((x:any)=>x.pricing),languages:languageRows.map((x:any)=>x.language_code) };
  }).filter((x:any)=>x.eligible && x.score>0).sort((a:any,b:any)=>b.score-a.score).slice(0,20);

  return NextResponse.json({ results:ranked, count:ranked.length, method:"transparent-rule-based-v1", note:"Scores are relevance estimates, not quality ratings. Unverified claims are not treated as verified." });
}
