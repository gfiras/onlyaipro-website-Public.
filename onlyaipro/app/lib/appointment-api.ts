import { NextRequest } from "next/server";
import { createClient } from "@supabase/supabase-js";
import { getBearerToken } from "@/lib/auth-header";

export function appointmentClients() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const publishableKey = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !publishableKey || !serviceRoleKey) return null;
  return {
    auth: createClient(url, publishableKey, {
      auth: { persistSession: false, autoRefreshToken: false }
    }),
    admin: createClient(url, serviceRoleKey, {
      auth: { persistSession: false, autoRefreshToken: false }
    })
  };
}

export async function authorizeAppointmentRequest(request: NextRequest) {
  const pair = appointmentClients();
  if (!pair) return { error: "Appointment service is not configured.", status: 503 as const };
  const token = getBearerToken(request.headers.get("authorization"));
  if (!token) return { error: "Authentication required.", status: 401 as const };
  const { data, error } = await pair.auth.auth.getUser(token);
  if (error || !data.user) return { error: "Invalid session.", status: 401 as const };
  return { pair, userId: data.user.id };
}

export function isAppointmentRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === "object" && !Array.isArray(value);
}

export function appointmentErrorStatus(code?: string): number {
  if (code === "P0002") return 404;
  if (code === "22023" || code === "23514") return 400;
  if (code === "23P01" || code === "23505" || code === "55000") return 409;
  return 502;
}
