import { NextRequest, NextResponse } from "next/server";
import { authorizeAppointmentRequest, appointmentErrorStatus } from "@/lib/appointment-api";
import { readBoundedJson } from "@/lib/request-body";

const validUuid = (value: string) =>
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value);

type RouteContext = { params: Promise<{ appointmentId: string }> };

export async function PATCH(request: NextRequest, context: RouteContext) {
  const auth = await authorizeAppointmentRequest(request);
  if ("error" in auth) return NextResponse.json({ error: auth.error }, { status: auth.status });

  const { appointmentId } = await context.params;
  if (!validUuid(appointmentId)) return NextResponse.json({ error: "Invalid appointment ID." }, { status: 400 });

  const body = await readBoundedJson(request, 2_048);
  if (!body || typeof body !== "object" || Array.isArray(body)) {
    return NextResponse.json({ error: "Invalid or oversized request." }, { status: 400 });
  }
  const value = body as Record<string, unknown>;
  const start = typeof value.starts_at === "string" ? Date.parse(value.starts_at) : Number.NaN;
  const end = typeof value.ends_at === "string" ? Date.parse(value.ends_at) : Number.NaN;
  if (!Number.isFinite(start) || start <= Date.now() || !Number.isFinite(end) || end <= start) {
    return NextResponse.json({ error: "Provide a valid appointment start and end time." }, { status: 400 });
  }

  const { data, error } = await auth.pair.admin.rpc("reschedule_customer_appointment", {
    p_user_id: auth.userId,
    p_appointment_id: appointmentId,
    p_starts_at: new Date(start).toISOString(),
    p_ends_at: new Date(end).toISOString()
  });
  if (error) return NextResponse.json({ error: error.message }, { status: appointmentErrorStatus(error.code) });

  return NextResponse.json({
    appointment: (data as { appointment?: unknown } | null)?.appointment ?? null,
    message: "Appointment request rescheduled. External calendar synchronization is not active."
  }, { headers: { "Cache-Control": "no-store", "Vary": "Authorization" } });
}

export async function DELETE(request: NextRequest, context: RouteContext) {
  const auth = await authorizeAppointmentRequest(request);
  if ("error" in auth) return NextResponse.json({ error: auth.error }, { status: auth.status });

  const { appointmentId } = await context.params;
  if (!validUuid(appointmentId)) return NextResponse.json({ error: "Invalid appointment ID." }, { status: 400 });

  const { data, error } = await auth.pair.admin.rpc("cancel_customer_appointment", {
    p_user_id: auth.userId,
    p_appointment_id: appointmentId
  });
  if (error) return NextResponse.json({ error: error.message }, { status: appointmentErrorStatus(error.code) });

  const result = data as { appointment?: unknown; already_cancelled?: boolean } | null;
  return NextResponse.json({
    appointment: result?.appointment ?? null,
    already_cancelled: result?.already_cancelled === true,
    message: "Appointment request cancelled. External calendar synchronization is not active."
  }, { headers: { "Cache-Control": "no-store", "Vary": "Authorization" } });
}
