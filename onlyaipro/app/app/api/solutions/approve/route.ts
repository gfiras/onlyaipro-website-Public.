import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";
import { readBoundedJson } from "@/lib/request-body";

function getClients() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  const secret = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key || !secret) return null;
  return {
    auth: createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } }),
    admin: createClient(url, secret, { auth: { persistSession: false, autoRefreshToken: false } })
  };
}

export async function POST(request: NextRequest) {
  const pair = getClients();
  if (!pair) {
    return NextResponse.json({ error: "Customer approval service is not configured." }, { status: 503 });
  }

  const token = request.headers.get("authorization")?.match(/^Bearer\\s+(.+)$/i)?.[1];
  if (!token) {
    return NextResponse.json({ error: "Sign in before approving a solution." }, { status: 401 });
  }

  const { data: authData, error: authError } = await pair.auth.auth.getUser(token);
  if (authError || !authData.user) {
    return NextResponse.json({ error: "Your session is invalid." }, { status: 401 });
  }

  const body = await readBoundedJson(request, 1_024);
  if (!body || typeof body !== "object" || Array.isArray(body)) {
    return NextResponse.json({ error: "A valid proposal_id is required." }, { status: 400 });
  }

  const proposalId = (body as Record<string, unknown>).proposal_id;
  if (typeof proposalId !== "string" || !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(proposalId)) {
    return NextResponse.json({ error: "Invalid proposal_id." }, { status: 400 });
  }

  const { data, error } = await pair.admin.rpc("approve_solution_proposal", {
    p_proposal_id: proposalId,
    p_user_id: authData.user.id
  });

  if (error || !data || typeof data !== "object") {
    const status = error?.code === "P0002" ? 404 : error?.code === "55000" ? 409 : error?.code === "42501" ? 403 : 502;
    return NextResponse.json({
      error: status === 404
        ? "Selected proposal not found."
        : status === 409
          ? "Approval is unavailable until the selected solution has a current, successfully tested preview."
          : status === 403
            ? "You do not have permission to approve this project."
            : "Could not complete the customer approval."
    }, { status });
  }

  return NextResponse.json(data, {
    headers: { "Cache-Control": "no-store", "Vary": "Authorization" }
  });
}
