import type { MetadataRoute } from "next";
import { createClient } from "@supabase/supabase-js";

export const dynamic = "force-dynamic";

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const siteUrl = process.env.NEXT_PUBLIC_SITE_URL?.replace(/\/$/, "");
  if (!siteUrl) return [];

  const routes: MetadataRoute.Sitemap = [
    "/", "/about", "/guides", "/privacy", "/terms", "/editorial-policy"
  ].map((route) => ({
    url: `${siteUrl}${route}`,
    changeFrequency: route === "/" ? "daily" : "monthly",
    priority: route === "/" ? 1 : 0.5
  }));

  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const publishableKey = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  if (!supabaseUrl || !publishableKey) return routes;

  try {
    const supabase = createClient(supabaseUrl, publishableKey, {
      auth: { persistSession: false, autoRefreshToken: false }
    });
    const [tools, categories] = await Promise.all([
      supabase.from("tools").select("slug,updated_at").eq("status", "published"),
      supabase.from("categories").select("slug").eq("is_active", true)
    ]);
    if (!tools.error) {
      routes.push(...(tools.data ?? []).map((tool) => ({
        url: `${siteUrl}/tools/${tool.slug}`,
        lastModified: tool.updated_at ? new Date(tool.updated_at) : undefined,
        changeFrequency: "weekly" as const,
        priority: 0.7
      })));
    }
    if (!categories.error) {
      routes.push(...(categories.data ?? []).map((category) => ({
        url: `${siteUrl}/categories/${category.slug}`,
        changeFrequency: "weekly" as const,
        priority: 0.6
      })));
    }
    return routes;
  } catch {
    return routes;
  }
}
