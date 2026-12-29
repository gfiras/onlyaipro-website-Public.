import Link from "next/link";
import { notFound } from "next/navigation";
import { supabase } from "@/lib/supabase";

type CategoryTranslation = { locale: string; name: string; description: string | null };
type ToolTranslation = { name: string; tagline: string | null };
type CategoryTool = { id: string; slug: string; website_url: string | null; verification: string; tool_translations: ToolTranslation[] };
type CategoryLink = { tools: CategoryTool | CategoryTool[] | null };

export default async function CategoryPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  if (!supabase) return <main className="content-page"><h1>Catalog unavailable</h1><Link href="/">Back</Link></main>;
  const { data: category } = await supabase.from("categories")
    .select("id,slug,category_translations(locale,name,description)")
    .eq("slug", slug).eq("is_active", true).maybeSingle();
  if (!category) notFound();
  const translations = (category.category_translations ?? []) as CategoryTranslation[];
  const tr = translations.find((item) => item.locale === "en");
  const { data: links } = await supabase.from("tool_categories")
    .select("tools!inner(id,slug,website_url,verification,tool_translations!inner(locale,name,tagline))")
    .eq("category_id", category.id).eq("tools.status", "published").eq("tools.tool_translations.locale", "en");
  const tools = ((links ?? []) as unknown as CategoryLink[]).flatMap((link) =>
    Array.isArray(link.tools) ? link.tools : link.tools ? [link.tools] : []
  );
  return <main className="content-page"><Link href="/">← Discover</Link><span className="kicker">CATEGORY</span><h1>{tr?.name ?? slug}</h1><p className="lead">{tr?.description ?? "Explore published AI tools in this category. Details are shown only when present in the verified catalog."}</p><div className="tool-grid">{tools.map((tool) => <article className="tool-card" key={tool.id}><span className="verification">{tool.verification.replace("_", " ")}</span><h3>{tool.tool_translations[0]?.name}</h3><p>{tool.tool_translations[0]?.tagline}</p><Link href={`/tools/${tool.slug}`}>View profile ↗</Link></article>)}</div>{!tools.length && <p>No published tools in this category yet. We are building the evidence-backed catalog.</p>}</main>;
}
