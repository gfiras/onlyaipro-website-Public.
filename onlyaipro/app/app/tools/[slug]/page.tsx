import Link from "next/link";
import { notFound } from "next/navigation";
import { supabase } from "@/lib/supabase";

type Plan = { plan_name: string; pricing: string; amount: number | null; currency: string | null; billing_interval: string | null; verification: string; limits: Record<string, unknown> | null };
type Language = { language_code: string; capability: string; verification: string };
type CategoryTranslation = { locale: string; name: string };
type ToolCategory = { categories: { slug: string; category_translations: CategoryTranslation[] } | null };
type Evidence = { source_url: string; source_type: string; checked_at: string | null };
type ToolRecord = {
  id: string; slug: string; website_url: string | null; verification: string;
  tool_translations: { locale: string; name: string; tagline: string | null; description: string | null }[];
  pricing_plans: Plan[]; tool_categories: ToolCategory[]; tool_languages: Language[];
};

const copy = {
  en: { back: "← Back to discovery", kicker: "TOOL PROFILE", pricing: "Pricing", unknownPrice: "Pricing has not been verified yet.", languages: "Languages", unknownLanguages: "Language support has not been verified yet.", categories: "Categories", evidence: "Evidence", visit: "Visit official website ↗", source: "source", unknownEvidence: "Source references have not yet been added to this listing." },
  fr: { back: "← Retour à la découverte", kicker: "PROFIL DE L’OUTIL", pricing: "Tarifs", unknownPrice: "Les tarifs n’ont pas encore été vérifiés.", languages: "Langues", unknownLanguages: "La prise en charge des langues n’a pas encore été vérifiée.", categories: "Catégories", evidence: "Sources", visit: "Visiter le site officiel ↗", source: "source", unknownEvidence: "Aucune source n’a encore été ajoutée à cette fiche." },
  ar: { back: "← العودة إلى الاكتشاف", kicker: "ملف الأداة", pricing: "الأسعار", unknownPrice: "لم يتم التحقق من الأسعار بعد.", languages: "اللغات", unknownLanguages: "لم يتم التحقق من دعم اللغات بعد.", categories: "التصنيفات", evidence: "المصادر", visit: "زيارة الموقع الرسمي ↗", source: "مصدر", unknownEvidence: "لم تتم إضافة مصادر إلى هذا الملف بعد." }
};

export default async function ToolDetail({ params, searchParams }: {
  params: Promise<{ slug: string }>;
  searchParams: Promise<{ locale?: string }>;
}) {
  const [{ slug }, query] = await Promise.all([params, searchParams]);
  const locale = (["en", "fr", "ar"].includes(query.locale ?? "") ? query.locale : "en") as "en" | "fr" | "ar";
  const t = copy[locale];
  if (!supabase) return <main className="content-page"><h1>Catalog connection unavailable</h1><Link href={`/?locale=${locale}`}>{t.back}</Link></main>;
  const { data } = await supabase.from("tools")
    .select("id,slug,website_url,verification,tool_translations!inner(locale,name,tagline,description),pricing_plans(plan_name,pricing,amount,currency,billing_interval,verification,limits),tool_categories(categories(slug,category_translations(locale,name))),tool_languages(language_code,capability,verification)")
    .eq("slug", slug).eq("status", "published").eq("tool_translations.locale", locale).maybeSingle();
  if (!data) notFound();
  const tool = data as unknown as ToolRecord;
  const tr = tool.tool_translations.find((item) => item.locale === locale) ?? tool.tool_translations[0];
  const plans = tool.pricing_plans.filter((plan) => plan.verification === "verified");
  const { data: sourceData } = await supabase.from("tool_sources").select("source_url,source_type,checked_at")
    .eq("tool_id", tool.id).order("checked_at", { ascending: false }).limit(10);
  const sources = (sourceData ?? []) as unknown as Evidence[];
  return <main lang={locale} dir={locale === "ar" ? "rtl" : "ltr"} className="content-page">
    <Link href={`/?locale=${locale}`}>{t.back}</Link>
    <div className="detail-head"><span className="kicker">{t.kicker}</span><span className="verification">{tool.verification.replace("_", " ")}</span></div>
    <h1>{tr?.name}</h1><p className="lead">{tr?.tagline}</p><p>{tr?.description}</p>
    <div className="detail-grid">
      <section className="detail-panel"><h2>{t.pricing}</h2>{plans.length ? plans.map((plan) => {
        const unit = typeof plan.limits?.billing_unit === "string" ? ` / ${plan.limits.billing_unit}` : "";
        const monthlyEquivalent = typeof plan.limits?.monthly_equivalent_usd === "number" ? ` (~${plan.limits.monthly_equivalent_usd}/month, billed annually)` : "";
        const note = typeof plan.limits?.price_note === "string" ? plan.limits.price_note : "";
        return <div className="data-row" key={plan.plan_name}><b>{plan.plan_name}</b><span>{plan.pricing === "paid" ? `${plan.amount} ${plan.currency} / ${plan.billing_interval ?? "period"}${unit}${monthlyEquivalent}` : plan.pricing.replace("_", " ")}{note && <small className="price-note">{note}</small>}</span></div>;
      }) : <p>{t.unknownPrice}</p>}<small>Prices are official US list prices where marked; local pricing and taxes may vary. Verify at the vendor before purchase.</small></section>
      <section className="detail-panel"><h2>{t.languages}</h2>{tool.tool_languages.length ? tool.tool_languages.map((language) => <div className="data-row" key={language.language_code + language.capability}><span>{language.language_code.toUpperCase()} · {language.capability}</span><small>{language.verification}</small></div>) : <p>{t.unknownLanguages}</p>}</section>
      <section className="detail-panel"><h2>{t.categories}</h2>{tool.tool_categories.map((item) => item.categories && <span className="tag" key={item.categories.slug}>{item.categories.category_translations.find((translation) => translation.locale === locale)?.name ?? item.categories.category_translations.find((translation) => translation.locale === "en")?.name ?? item.categories.slug}</span>)}</section>
      <section className="detail-panel"><h2>{t.evidence}</h2>{sources.length ? sources.map((source) => <p key={source.source_url}><a href={source.source_url} target="_blank" rel="noreferrer">{source.source_type} {t.source} ↗</a><small> · {source.checked_at ? new Date(source.checked_at).toLocaleDateString(locale) : "—"}</small></p>) : <p>{t.unknownEvidence}</p>}</section>
    </div>
    {tool.website_url && <a className="primary-link" href={tool.website_url} target="_blank" rel="noreferrer">{t.visit}</a>}
  </main>;
}
