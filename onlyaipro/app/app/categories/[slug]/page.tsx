import Link from "next/link";
import { notFound } from "next/navigation";
import { supabase } from "@/lib/supabase";

type CategoryTranslation = { locale: string; name: string; description: string | null };
type ToolTranslation = { locale: string; name: string; tagline: string | null };
type CategoryTool = { id: string; slug: string; website_url: string | null; verification: string; tool_translations: ToolTranslation[] };
type CategoryLink = { tools: CategoryTool | CategoryTool[] | null };

const copy = {
  en: { back: "← Discover", kicker: "CATEGORY", fallback: "Explore published AI tools in this category.", profile: "View profile ↗", empty: "No published tools in this category yet." },
  fr: { back: "← Découvrir", kicker: "CATÉGORIE", fallback: "Découvrez les outils IA publiés dans cette catégorie.", profile: "Voir le profil ↗", empty: "Aucun outil publié dans cette catégorie pour le moment." },
  ar: { back: "← اكتشف", kicker: "التصنيف", fallback: "استكشف أدوات الذكاء الاصطناعي المنشورة في هذا التصنيف.", profile: "عرض الملف ↗", empty: "لا توجد أدوات منشورة في هذا التصنيف حالياً." }
};

export default async function CategoryPage({ params, searchParams }: {
  params: Promise<{ slug: string }>;
  searchParams: Promise<{ locale?: string }>;
}) {
  const [{ slug }, query] = await Promise.all([params, searchParams]);
  const locale = (["en", "fr", "ar"].includes(query.locale ?? "") ? query.locale : "en") as "en" | "fr" | "ar";
  const t = copy[locale];
  if (!supabase) return <main className="content-page"><h1>Catalog unavailable</h1><Link href={`/?locale=${locale}`}>{t.back}</Link></main>;
  const { data: category } = await supabase.from("categories")
    .select("id,slug,category_translations(locale,name,description)")
    .eq("slug", slug).eq("is_active", true).maybeSingle();
  if (!category) notFound();
  const translations = (category.category_translations ?? []) as CategoryTranslation[];
  const tr = translations.find((item) => item.locale === locale) ?? translations.find((item) => item.locale === "en");
  const { data: links } = await supabase.from("tool_categories")
    .select("tools!inner(id,slug,website_url,verification,tool_translations!inner(locale,name,tagline))")
    .eq("category_id", category.id).eq("tools.status", "published").eq("tools.tool_translations.locale", locale);
  const tools = ((links ?? []) as unknown as CategoryLink[]).flatMap((link) =>
    Array.isArray(link.tools) ? link.tools : link.tools ? [link.tools] : []
  );
  return <main lang={locale} dir={locale === "ar" ? "rtl" : "ltr"} className="content-page">
    <Link href={`/?locale=${locale}`}>{t.back}</Link><span className="kicker">{t.kicker}</span>
    <h1>{tr?.name ?? slug}</h1><p className="lead">{tr?.description ?? t.fallback}</p>
    <div className="tool-grid">{tools.map((tool) => <article className="tool-card" key={tool.id}>
      <span className="verification">{tool.verification.replace("_", " ")}</span>
      <h3>{tool.tool_translations[0]?.name}</h3><p>{tool.tool_translations[0]?.tagline}</p>
      <Link href={`/tools/${tool.slug}?locale=${locale}`}>{t.profile}</Link>
    </article>)}</div>
    {!tools.length && <p>{t.empty}</p>}
  </main>;
}
