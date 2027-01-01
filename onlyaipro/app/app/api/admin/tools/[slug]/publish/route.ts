import { getBearerToken } from "@/lib/auth-header";
import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";

export async function POST(request: NextRequest, { params }: { params: Promise<{ slug: string }> }) {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const publishableKey = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !publishableKey || !serviceRoleKey) return NextResponse.json({ error: "Admin service is not configured." }, { status: 503 });

  const token = getBearerToken(request.headers.get("authorization"));
  if (!token) return NextResponse.json({ error: "Authentication required." }, { status: 401 });
  const authClient = createClient(url, publishableKey, { auth: { persistSession: false, autoRefreshToken: false } });
  const { data: authData, error: authError } = await authClient.auth.getUser(token);
  if (authError || !authData.user) return NextResponse.json({ error: "Invalid session." }, { status: 401 });
  if (authData.user.app_metadata?.role !== "admin") return NextResponse.json({ error: "Administrator access required." }, { status: 403 });

  const { slug } = await params;
  const adminClient = createClient(url, serviceRoleKey, { auth: { persistSession: false, autoRefreshToken: false } });
  const { data: tool, error: toolError } = await adminClient.from("tools").select("id,status").eq("slug", slug).maybeSingle();
  if (toolError || !tool || tool.status !== "draft") return NextResponse.json({ error: "Draft listing not found." }, { status: 404 });

  const [translations, sources, categories, tasks] = await Promise.all([
    adminClient.from("tool_translations").select("locale,name,tagline,description").eq("tool_id", tool.id),
    adminClient.from("tool_sources").select("id,checked_at").eq("tool_id", tool.id).eq("reliability", "official"),
    adminClient.from("tool_categories").select("category_id").eq("tool_id", tool.id),
    adminClient.from("tool_tasks").select("task_id").eq("tool_id", tool.id)
  ]);
  const locales = new Set((translations.data ?? []).map((row) => row.locale));
  if (translations.error || !["en", "fr", "ar"].every((locale) => locales.has(locale)) ||
      !(translations.data ?? []).every((row) => row.name?.trim() && row.tagline?.trim() && row.description?.trim()) ||
      sources.error || !sources.data?.some((source) => source.checked_at) || categories.error || !categories.data?.length ||
      tasks.error || !tasks.data?.length) {
    return NextResponse.json({ error: "The draft is incomplete. Add all translations, official evidence, category and task mappings." }, { status: 400 });
  }

  const { error: publishError } = await adminClient.from("tools").update({
    status: "published", verification: "verified", published_at: new Date().toISOString()
  }).eq("id", tool.id).eq("status", "draft");
  if (publishError) return NextResponse.json({ error: "Could not publish the reviewed listing." }, { status: 500 });
  return NextResponse.json({ ok: true, status: "published", slug });
}
