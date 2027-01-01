import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";

function clients() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const publishableKey = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !publishableKey || !serviceRoleKey) return null;
  return {
    auth: createClient(url, publishableKey, { auth: { persistSession: false, autoRefreshToken: false } }),
    admin: createClient(url, serviceRoleKey, { auth: { persistSession: false, autoRefreshToken: false } })
  };
}

export async function GET(request: NextRequest) {
  const pair = clients();
  if (!pair) return NextResponse.json({ error: "Customer workspace is not configured." }, { status: 503 });
  const token = request.headers.get("authorization")?.match(/^Bearer\s+(.+)$/i)?.[1];
  if (!token) return NextResponse.json({ error: "Sign in to view your workspace." }, { status: 401 });
  const { data: authData, error: authError } = await pair.auth.auth.getUser(token);
  if (authError || !authData.user) return NextResponse.json({ error: "Your session is invalid." }, { status: 401 });

  const { data, error } = await pair.admin.from("customer_requests")
    .select(`
      id,request_title,request_description,business_type,locale,requirements,status,created_at,updated_at,
      solution_proposals(
        id,option_key,title,summary,status,cost_status,currency,
        estimated_days_min,estimated_days_max,total_setup_amount,
        recurring_monthly_amount,annual_billed_total,
        proposal_line_items(id,line_type,title,provider_name,amount,currency,billing_interval,verification,source_url),
        solution_previews(id,status,preview_url,test_report,limitations,expires_at,updated_at),
        customer_projects(id,project_name,status,updated_at)
      )
    `)
    .eq("user_id", authData.user.id)
    .order("created_at", { ascending: false })
    .limit(30);

  if (error) return NextResponse.json({ error: "Could not load your project portfolio." }, { status: 502 });
  return NextResponse.json({ requests: data ?? [] }, {
    headers: { "Cache-Control": "no-store", "Vary": "Authorization" }
  });
}
