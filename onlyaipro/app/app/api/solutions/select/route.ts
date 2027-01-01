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

  const { data: proposal, error: proposalError } = await clients.admin.from("solution_proposals")
    .select("id,request_id,user_id,title,status,cost_status")
    .eq("id", proposalId).eq("user_id", authData.user.id).maybeSingle();
  if (proposalError || !proposal) return NextResponse.json({ error: "Proposal not found." }, { status: 404 });
  const { data: customerRequest, error: requestError } = await clients.admin.from("customer_requests")
    .select("id,status")
    .eq("id", proposal.request_id).eq("user_id", authData.user.id).maybeSingle();
  if (requestError || !customerRequest) return NextResponse.json({ error: "Request not found." }, { status: 404 });
  if (customerRequest.status !== "proposed") {
    return NextResponse.json({ error: "This request is no longer open for option selection." }, { status: 409 });
  }
  if (proposal.status !== "presented" || proposal.cost_status !== "verified") {
    return NextResponse.json({ error: "Only a verified proposal that has been presented can be selected." }, { status: 409 });
  }

  // Claim this proposal before creating its preview. The conditional update
  // prevents duplicate concurrent selections of the same proposal.
  const { data: updatedProposal, error: updateError } = await clients.admin.from("solution_proposals")
    .update({ status: "selected" })
    .eq("id", proposal.id).eq("user_id", authData.user.id).eq("status", "presented")
    .select("id").maybeSingle();
  if (updateError || !updatedProposal) {
    return NextResponse.json({ error: "This proposal was already selected or is no longer available." }, { status: 409 });
  }

  const { data: preview, error: previewError } = await clients.admin.from("solution_previews")
    .upsert({
      proposal_id: proposal.id,
      request_id: proposal.request_id,
      user_id: authData.user.id,
      status: "not_started",
      test_report: { status: "pending", note: "A sandbox preview must be configured and tested before payment is enabled." },
      limitations: ["No payment is available until a working preview and acceptance checks are recorded."]
    }, { onConflict: "proposal_id" })
    .select("id,status,test_report,limitations")
    .single();
  if (previewError || !preview) {
    await clients.admin.from("solution_proposals").update({ status: "presented" })
      .eq("id", proposal.id).eq("user_id", authData.user.id).eq("status", "selected");
    return NextResponse.json({ error: "Could not create the pending preview record. Your proposal remains unchanged." }, { status: 500 });
  }

  const { data: lockedRequest, error: requestUpdateError } = await clients.admin.from("customer_requests")
    .update({ status: "selected", updated_at: new Date().toISOString() })
    .eq("id", proposal.request_id).eq("user_id", authData.user.id).eq("status", "proposed")
    .select("id").maybeSingle();
  if (requestUpdateError || !lockedRequest) {
    await clients.admin.from("solution_proposals").update({ status: "presented" }).eq("id", proposal.id).eq("user_id", authData.user.id);
    await clients.admin.from("solution_previews").delete().eq("id", preview.id).eq("user_id", authData.user.id);
    return NextResponse.json({ error: "This request was selected elsewhere or could not be updated. The selection was rolled back." }, { status: 409 });
  }

  return NextResponse.json({
    ok: true,
    selected_proposal_id: proposal.id,
    preview,
    payment_enabled: false,
    message: "Your preferred option is saved. The pre-payment preview is not ready yet, so no payment or purchase can proceed."
  }, { headers: { "Cache-Control": "no-store" } });
}
