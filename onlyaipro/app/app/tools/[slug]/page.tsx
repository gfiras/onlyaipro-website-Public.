import Link from "next/link";
import { notFound } from "next/navigation";
import { supabase } from "@/lib/supabase";

type Plan = { plan_name: string; pricing: string; amount: number | null; currency: string | null; billing_interval: string | null; verification: string };
type Language = { language_code: string; capability: string; verification: string };
type CategoryTranslation = { locale: string; name: string };
type ToolCategory = { categories: { slug: string; category_translations: CategoryTranslation[] } | null };
type Evidence = { source_url: string; source_type: string; checked_at: string | null };
type ToolRecord = {
  id: string; slug: string; website_url: string | null; verification: string;
  tool_translations: { locale: string; name: string; tagline: string | null; description: string | null }[];
  pricing_plans: Plan[]; tool_categories: ToolCategory[]; tool_languages: Language[];
};

export default async function ToolDetail({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  if (!supabase) return <main className="content-page"><h1>Catalog connection unavailable</h1><Link href="/">Back to discovery</Link></main>;
  const { data } = await supabase.from("tools").select("id,slug,website_url,verification,tool_translations!inner(locale,name,tagline,description),pricing_plans(plan_name,pricing,amount,currency,billing_interval,verification),tool_categories(categories(slug,category_translations(locale,name))),tool_languages(language_code,capability,verification),tool_tasks(tasks(slug,task_translations(locale,name)))").eq("slug", slug).eq("status", "published").eq("tool_translations.locale", "en").maybeSingle();
  if (!data) notFound();
  const tool = data as unknown as ToolRecord;
  const tr = tool.tool_translations[0];
  const plans = tool.pricing_plans.filter((plan) => plan.verification === "verified");
  const { data: sourceData } = await supabase.from("tool_sources").select("source_url,source_type,checked_at").eq("tool_id", tool.id).order("checked_at", { ascending: false }).limit(10);
  const sources = (sourceData ?? []) as unknown as Evidence[];
  return <main className="content-page"><Link href="/">← Back to discovery</Link><div className="detail-head"><span className="kicker">TOOL PROFILE</span><span className="verification">{tool.verification.replace("_", " ")}</span></div><h1>{tr?.name}</h1><p className="lead">{tr?.tagline}</p><p>{tr?.description}</p><div className="detail-grid"><section className="detail-panel"><h2>Pricing</h2>{plans.length ? plans.map((plan) => <div className="data-row" key={plan.plan_name}><b>{plan.plan_name}</b><span>{plan.pricing === "paid" ? `${plan.amount} ${plan.currency} / ${plan.billing_interval ?? "period"}` : plan.pricing.replace("_", " ")}</span></div>) : <p>Pricing has not been verified yet.</p>}</section><section className="detail-panel"><h2>Languages</h2>{tool.tool_languages.length ? tool.tool_languages.map((language) => <div className="data-row" key={language.language_code + language.capability}><span>{language.language_code.toUpperCase()} · {language.capability}</span><small>{language.verification}</small></div>) : <p>Language support has not been verified yet.</p>}</section><section className="detail-panel"><h2>Categories</h2>{tool.tool_categories.map((item) => item.categories && <span className="tag" key={item.categories.slug}>{item.categories.category_translations.find((translation) => translation.locale === "en")?.name ?? item.categories.slug}</span>)}</section><section className="detail-panel"><h2>Evidence</h2>{sources.length ? sources.map((source) => <p key={source.source_url}><a href={source.source_url} target="_blank" rel="noreferrer">{source.source_type} source ↗</a><small> · {source.checked_at ? new Date(source.checked_at).toLocaleDateString("en-US") : "Check date not recorded"}</small></p>) : <p>Source references have not yet been added to this listing.</p>}</section></div>{tool.website_url && <a className="primary-link" href={tool.website_url} target="_blank" rel="noreferrer">Visit official website ↗</a>}</main>;
}
