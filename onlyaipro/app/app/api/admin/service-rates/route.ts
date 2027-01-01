import { getBearerToken } from "@/lib/auth-header";
import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";
import { readBoundedJson } from "@/lib/request-body";

const intervals = new Set(["one_time", "month", "year"]);
const isRecord = (value: unknown): value is Record<string, unknown> =>
  Boolean(value) && typeof value === "object" && !Array.isArray(value);
const clean = (value: unknown, max: number) =>
  typeof value === "string" ? value.trim().slice(0, max) : "";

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

async function authorizedAdmin(request: NextRequest) {
  const pair = clients();
  if (!pair) return { error: "Service price book is not configured.", status: 503 as const };
  const token = getBearerToken(request.headers.get("authorization"));
  if (!token) return { error: "Authentication required.", status: 401 as const };
  const { data, error } = await pair.auth.auth.getUser(token);
  if (error || !data.user) return { error: "Invalid session.", status: 401 as const };
  if (data.user.app_metadata?.role !== "admin") {
    return { error: "Administrator access required.", status: 403 as const };
  }
  return { pair, userId: data.user.id };
}

export async function GET(request: NextRequest) {
  const auth = await authorizedAdmin(request);
  if ("error" in auth) return NextResponse.json({ error: auth.error }, { status: auth.status });
  const { data, error } = await auth.pair.admin.from("solution_service_rates")
    .select("id,service_code,service_name,amount,currency,billing_interval,verified,active,effective_at,verified_by,verified_at,verification_notes,created_at")
    .order("created_at", { ascending: false })
    .limit(100);
  if (error) return NextResponse.json({ error: "Could not load the service price book." }, { status: 502 });
  return NextResponse.json({ rates: data ?? [] }, {
    headers: { "Cache-Control": "no-store", "Vary": "Authorization" }
  });
}

export async function POST(request: NextRequest) {
  const auth = await authorizedAdmin(request);
  if ("error" in auth) return NextResponse.json({ error: auth.error }, { status: auth.status });
  const body = await readBoundedJson(request, 4_096);
  if (!isRecord(body)) return NextResponse.json({ error: "Invalid or oversized request." }, { status: 400 });

  const serviceCode = clean(body.service_code, 80);
  const serviceName = clean(body.service_name, 160);
  const rawAmount = body.amount;
  const amount = typeof rawAmount === "number" ? rawAmount :
    typeof rawAmount === "string" && rawAmount.trim() ? Number(rawAmount) : Number.NaN;
  const currency = clean(body.currency, 3);
  const billingInterval = clean(body.billing_interval, 20);

  if (!/^[a-z0-9]+(?:_[a-z0-9]+)*$/.test(serviceCode) ||
      !serviceName || !Number.isFinite(amount) || amount < 0 || amount > 999999999.99 ||
      currency !== "USD" || !intervals.has(billingInterval)) {
    return NextResponse.json({ error: "Provide a valid service code/name, non-negative USD amount, and billing interval." }, { status: 400 });
  }

  const payload = {
    service_code: serviceCode,
    service_name: serviceName,
    amount: Number(amount.toFixed(2)),
    currency: "USD",
    billing_interval: billingInterval,
    verified: false,
    active: false,
    effective_at: null
  };

  const { data: existing, error: lookupError } = await auth.pair.admin.from("solution_service_rates")
    .select("id,verified,active")
    .eq("service_code", serviceCode)
    .maybeSingle();
  if (lookupError) return NextResponse.json({ error: "Could not check the existing service rate." }, { status: 502 });
  if (existing) {
    if (existing.verified || existing.active) {
      return NextResponse.json({ error: "Approved or active service rates cannot be changed through draft intake." }, { status: 409 });
    }
    const { data, error } = await auth.pair.admin.from("solution_service_rates")
      .update(payload)
      .eq("id", existing.id)
      .eq("verified", false)
      .eq("active", false)
      .select("id")
      .maybeSingle();
    if (error) return NextResponse.json({ error: "Could not update the draft service rate." }, { status: 502 });
    if (!data) return NextResponse.json({ error: "The service rate changed state and is no longer editable." }, { status: 409 });
    return NextResponse.json({ ok: true, rate_id: data.id, verified: false, active: false }, {
      headers: { "Cache-Control": "no-store" }
    });
  }

  const { data, error } = await auth.pair.admin.from("solution_service_rates")
    .insert(payload)
    .select("id")
    .single();
  if (error || !data) {
    const status = error?.code === "23505" ? 409 : 502;
    return NextResponse.json({ error: status === 409 ? "A service rate with this code already exists." : "Could not create the draft service rate." }, { status });
  }
  return NextResponse.json({ ok: true, rate_id: data.id, verified: false, active: false }, {
    status: 201,
    headers: { "Cache-Control": "no-store" }
  });
}

export async function PATCH(request: NextRequest) {
  const auth = await authorizedAdmin(request);
  if ("error" in auth) return NextResponse.json({ error: auth.error }, { status: auth.status });
  const body = await readBoundedJson(request, 4_096);
  if (!isRecord(body)) return NextResponse.json({ error: "Invalid or oversized request." }, { status: 400 });

  const rateId = clean(body.rate_id, 64);
  const verificationNotes = clean(body.verification_notes, 1_200);
  if (!/^[0-9a-f-]{36}$/i.test(rateId) || verificationNotes.length < 20) {
    return NextResponse.json({ error: "A valid rate_id and an approval note of at least 20 characters are required." }, { status: 400 });
  }

  const now = new Date().toISOString();
  const { data, error } = await auth.pair.admin.from("solution_service_rates")
    .update({
      verified: true,
      active: true,
      effective_at: now,
      verified_by: auth.userId,
      verified_at: now,
      verification_notes: verificationNotes
    })
    .eq("id", rateId)
    .eq("verified", false)
    .eq("active", false)
    .select("id,service_code,service_name,amount,currency,billing_interval,verified,active,effective_at,verified_by,verified_at,verification_notes")
    .maybeSingle();

  if (error) return NextResponse.json({ error: "Could not approve the service rate." }, { status: 502 });
  if (!data) return NextResponse.json({ error: "Only an inactive, unverified draft can be approved. Refresh the price book and check its status." }, { status: 409 });
  return NextResponse.json({ ok: true, rate: data }, {
    headers: { "Cache-Control": "no-store" }
  });
}
