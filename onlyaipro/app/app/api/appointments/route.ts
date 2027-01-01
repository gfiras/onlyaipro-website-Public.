import { NextRequest, NextResponse } from "next/server";
import { authorizeAppointmentRequest, appointmentErrorStatus, isAppointmentRecord } from "@/lib/appointment-api";
import { readBoundedJson } from "@/lib/request-body";

const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export async function GET(request: NextRequest) {
  const auth = await authorizeAppointmentRequest(request);
  if ("error" in auth) return NextResponse.json({ error: auth.error }, { status: auth.status });

  const { data, error } = await auth.pair.admin.from("customer_appointments")
    .select("id,service_code,resource_key,customer_name,customer_email,business_time_zone,starts_at,ends_at,status,booking_consent_at,created_at,updated_at,cancelled_at")
    .eq("user_id", auth.userId)
    .order("starts_at", { ascending: true })
    .limit(100);

  if (error) return NextResponse.json({ error: "Could not load appointment requests." }, { status: 502 });
  return NextResponse.json({ appointments: data ?? [] }, {
    headers: { "Cache-Control": "no-store", "Vary": "Authorization" }
  });
}

export async function POST(request: NextRequest) {
  const auth = await authorizeAppointmentRequest(request);
  if ("error" in auth) return NextResponse.json({ error: auth.error }, { status: auth.status });

  const body = await readBoundedJson(request, 4_096);
  if (!isAppointmentRecord(body)) {
    return NextResponse.json({ error: "Invalid or oversized request." }, { status: 400 });
  }

  const serviceCode = typeof body.service_code === "string" ? body.service_code.trim() : "";
  const resourceKey = typeof body.resource_key === "string" ? body.resource_key.trim() : "";
  const customerName = typeof body.customer_name === "string" ? body.customer_name.trim() : "";
  const customerEmail = typeof body.customer_email === "string" ? body.customer_email.trim().toLowerCase() : "";
  const timeZone = typeof body.business_time_zone === "string" ? body.business_time_zone.trim() : "";
  const idempotencyKey = typeof body.idempotency_key === "string" ? body.idempotency_key.trim() : "";
  const startsAt = typeof body.starts_at === "string" ? Date.parse(body.starts_at) : Number.NaN;
  const endsAt = typeof body.ends_at === "string" ? Date.parse(body.ends_at) : Number.NaN;

  if (serviceCode.length < 2 || serviceCode.length > 120 ||
      resourceKey.length < 2 || resourceKey.length > 160 ||
      customerName.length < 1 || customerName.length > 160 ||
      !emailPattern.test(customerEmail) || !timeZone ||
      !/^[A-Za-z0-9._:-]{8,128}$/.test(idempotencyKey) ||
      !Number.isFinite(startsAt) || startsAt <= Date.now() || !Number.isFinite(endsAt) || endsAt <= startsAt ||
      body.booking_consent !== true) {
    return NextResponse.json({
      error: "Provide valid service, resource, customer details, time range, idempotency key, and explicit booking consent."
    }, { status: 400 });
  }

  const { data, error } = await auth.pair.admin.rpc("request_customer_appointment", {
    p_user_id: auth.userId,
    p_service_code: serviceCode,
    p_resource_key: resourceKey,
    p_customer_name: customerName,
    p_customer_email: customerEmail,
    p_business_time_zone: timeZone,
    p_starts_at: new Date(startsAt).toISOString(),
    p_ends_at: new Date(endsAt).toISOString(),
    p_idempotency_key: idempotencyKey
  });

  if (error) return NextResponse.json({ error: error.message }, { status: appointmentErrorStatus(error.code) });
  const result = data as { appointment?: unknown; replayed?: boolean } | null;
  return NextResponse.json({
    appointment: result?.appointment ?? null,
    replayed: result?.replayed === true,
    message: "Appointment request recorded. It is not confirmed by an external calendar."
  }, {
    status: result?.replayed ? 200 : 201,
    headers: { "Cache-Control": "no-store", "Vary": "Authorization" }
  });
}
