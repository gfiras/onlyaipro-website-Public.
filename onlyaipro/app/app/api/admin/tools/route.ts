import { getBearerToken } from "@/lib/auth-header";
import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";

const locales = ["en", "fr", "ar"] as const;
type Locale = (typeof locales)[number];
type Translation = { name: string; tagline: string; description: string };

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === "object" && !Array.isArray(value);
}
function clean(value: unknown, max: number) {
  return typeof value === "string" ? value.trim().slice(0, max) : "";
}
function validHttps(value: string) {
  try {
    const url = new URL(value);
    return url.protocol === "https:" && !url.username && !url.password;
  } catch {
    return false;
  }
}

export async function POST(request: NextRequest) {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const publishableKey = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !publishableKey || !serviceRoleKey) {
    return NextResponse.json({ error: "Admin service is not configured." }, { status: 503 });
  }

  const token = getBearerToken(request.headers.get("authorization"));
  if (!token) return NextResponse.json({ error: "Authentication required." }, { status: 401 });

  const authClient = createClient(url, publishableKey, {
    auth: { persistSession: false, autoRefreshToken: false }
  });
  const { data: authData, error: authError } = await authClient.auth.getUser(token);
  if (authError || !authData.user) {
    return NextResponse.json({ error: "Invalid session." }, { status: 401 });
  }
  if (authData.user.app_metadata?.role !== "admin") {
    return NextResponse.json({ error: "Administrator access required." }, { status: 403 });
  }

  const contentLength = Number(request.headers.get("content-length") ?? 0);
  if (contentLength > 24_000) return NextResponse.json({ error: "Request is too large." }, { status: 413 });

  let body: Record<string, unknown>;
  try {
    const parsed: unknown = await request.json();
    if (!isRecord(parsed)) return NextResponse.json({ error: "Invalid request body." }, { status: 400 });
    body = parsed;
  } catch {
    return NextResponse.json({ error: "Invalid request body." }, { status: 400 });
  }

  const slug = clean(body.slug, 80);
  const websiteUrl = clean(body.website_url, 500);
  const sourceUrl = clean(body.source_url, 700);
  const categorySlug = clean(body.category_slug, 100);
  const taskSlugs = Array.isArray(body.task_slugs)
    ? [...new Set(body.task_slugs.map((item) => clean(item, 100)).filter(Boolean))]
    : [];
  if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug) || !validHttps(websiteUrl) || !validHttps(sourceUrl)) {
    return NextResponse.json({ error: "Provide a valid slug and HTTPS official URLs." }, { status: 400 });
  }
  if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(categorySlug) || taskSlugs.length < 1 || taskSlugs.length > 12) {
    return NextResponse.json({ error: "Choose one category and between one and twelve tasks." }, { status: 400 });
  }

  if (!isRecord(body.translations)) return NextResponse.json({ error: "All three translations are required." }, { status: 400 });
  const translations = {} as Record<Locale, Translation>;
  for (const locale of locales) {
    const row = body.translations[locale];
    if (!isRecord(row)) return NextResponse.json({ error: "All three translations are required." }, { status: 400 });
    translations[locale] = {
      name: clean(row.name, 120),
      tagline: clean(row.tagline, 240),
      description: clean(row.description, 3000)
    };
    if (!translations[locale].name || !translations[locale].tagline || !translations[locale].description) {
      return NextResponse.json({ error: "Each language needs a name, tagline and description." }, { status: 400 });
    }
  }

  const adminClient = createClient(url, serviceRoleKey, {
    auth: { persistSession: false, autoRefreshToken: false }
  });
  const [{ data: category, error: categoryError }, { data: tasks, error: taskError }] = await Promise.all([
    adminClient.from("categories").select("id,slug").eq("slug", categorySlug).eq("is_active", true).maybeSingle(),
    adminClient.from("tasks").select("id,slug").in("slug", taskSlugs).eq("is_active", true)
  ]);
  if (categoryError || !category) return NextResponse.json({ error: "Selected category was not found." }, { status: 400 });
  if (taskError || !tasks || tasks.length !== taskSlugs.length) {
    return NextResponse.json({ error: "One or more selected tasks were not found." }, { status: 400 });
  }

  const { data: existingTool, error: existingToolError } = await adminClient.from("tools")
    .select("id,status").eq("slug", slug).maybeSingle();
  if (existingToolError) return NextResponse.json({ error: "Could not check the existing listing." }, { status: 500 });
  if (existingTool?.status === "published") {
    return NextResponse.json({ error: "Published listings cannot be overwritten through draft intake." }, { status: 409 });
  }

  const { data: tool, error: toolError } = await adminClient.from("tools")
    .upsert({ slug, website_url: websiteUrl, status: "draft", verification: "needs_review" }, { onConflict: "slug" })
    .select("id,slug").single();
  if (toolError || !tool) return NextResponse.json({ error: "Could not save the draft listing." }, { status: 500 });

  const translationRows = locales.map((locale) => ({
    tool_id: tool.id, locale, localized_slug: slug, ...translations[locale]
  }));
  const { error: translationError } = await adminClient.from("tool_translations")
    .upsert(translationRows, { onConflict: "tool_id,locale" });
  if (translationError) return NextResponse.json({ error: "Draft saved, but translations need repair." }, { status: 500 });

  const { data: existingSource } = await adminClient.from("tool_sources").select("id")
    .eq("tool_id", tool.id).eq("source_url", sourceUrl).maybeSingle();
  if (!existingSource) {
    const { error: sourceError } = await adminClient.from("tool_sources").insert({
      tool_id: tool.id, source_type: "official", source_url: sourceUrl,
      supports_claims: ["product_identity", "core_capabilities"],
      reliability: "official", checked_at: new Date().toISOString()
    });
    if (sourceError) return NextResponse.json({ error: "Draft saved, but official evidence could not be attached." }, { status: 500 });
  }

  const { error: categoryLinkError } = await adminClient.from("tool_categories")
    .upsert({ tool_id: tool.id, category_id: category.id }, { onConflict: "tool_id,category_id" });
  const taskLinks = tasks.map((task) => ({ tool_id: tool.id, task_id: task.id, relevance: 50 }));
  const { error: taskLinkError } = await adminClient.from("tool_tasks")
    .upsert(taskLinks, { onConflict: "tool_id,task_id" });
  if (categoryLinkError || taskLinkError) {
    return NextResponse.json({ error: "Draft saved, but taxonomy links need repair." }, { status: 500 });
  }

  return NextResponse.json({ ok: true, status: "draft", slug: tool.slug, message: "Draft saved for review. It is not publicly visible." }, { status: 201 });
}


export async function GET(request: NextRequest) {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const publishableKey = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !publishableKey || !serviceRoleKey) return NextResponse.json({ error: "Admin service is not configured." }, { status: 503 });
  const token = request.headers.get("authorization")?.match(/^Bearer\s+(.+)$/i)?.[1];
  if (!token) return NextResponse.json({ error: "Authentication required." }, { status: 401 });
  const authClient = createClient(url, publishableKey, { auth: { persistSession: false, autoRefreshToken: false } });
  const { data, error } = await authClient.auth.getUser(token);
  if (error || !data.user) return NextResponse.json({ error: "Invalid session." }, { status: 401 });
  if (data.user.app_metadata?.role !== "admin") return NextResponse.json({ error: "Administrator access required." }, { status: 403 });
  const adminClient = createClient(url, serviceRoleKey, { auth: { persistSession: false, autoRefreshToken: false } });
  const { data: drafts, error: draftsError } = await adminClient.from("tools")
    .select("id,slug,website_url,created_at,tool_translations(locale,name)")
    .eq("status", "draft").order("created_at", { ascending: false }).limit(100);
  if (draftsError) return NextResponse.json({ error: "Could not load draft listings." }, { status: 500 });
  return NextResponse.json({ drafts: drafts ?? [] }, { headers: { "Cache-Control": "no-store" } });
}
