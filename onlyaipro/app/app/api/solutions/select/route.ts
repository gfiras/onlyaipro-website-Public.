import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";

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
  const clients = getClients();
  if (!clients) return NextResponse.json({ error: "Selection service is not configured." }, { status: 503 });
  const token = request.headers.get("authorization")?.match(/^Bearer\s+(.+)$/i)?.[1];
  if (!token) return NextResponse.json({ error: "Sign in to select an option." }, { status: 401 });
  const { data: authData, error: authError } = await clients.auth.auth.getUser(token);
  if (authError || !authData.user) return NextResponse.json({ error: "Invalid session." }, { status: 401 });

  let body: unknown;
  try { body = await request.json(); } catch { return NextResponse.json({ error: "Invalid request body." }, { status: 400 }); }
  if (!body || typeof body !== "object" || Array.isArray(body) || typeof (body as Record<string, unknown>).proposal_id !== "string") {
    return NextResponse.json({ error: "A valid proposal_id is required." }, { status: 400 });
  }
  const proposalId = (body as Record<string, string>).proposal_id;
  if (!/^[0-9a-f-]{36}$/i.test(proposalId)) return NextResponse.json({ error: "Invalid proposal_id." }, { status: 400 });

  const { data: selection, error: selectionError } = await clients.admin.rpc("select_solution_proposal", {
    p_proposal_id: proposalId,
    p_user_id: authData.user.id
  });
  if (selectionError || !selection || typeof selection !== "object") {
    const status = selectionError?.code === "P0002" ? 404 : selectionError?.code === "55000" ? 409 : 502;
    return NextResponse.json({
      error: status === 404
        ? "Proposal not found."
        : status === 409
          ? "This request or proposal is no longer available for selection."
          : "Could not save the selection and pending preview. No partial selection was committed."
    }, { status });
  }

  return NextResponse.json(selection, {
    headers: { "Cache-Control": "no-store" }
  });
}
