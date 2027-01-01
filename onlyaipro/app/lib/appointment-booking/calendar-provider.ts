/**
 * Provider-neutral contract for future calendar adapters.
 *
 * This file intentionally contains no HTTP client, OAuth flow, credentials, or
 * provider implementation. A provider must not be registered as available
 * until its adapter passes the documented sandbox acceptance matrix.
 */

export type CalendarTimeRange = {
  /** RFC 3339 timestamp normalized to UTC. */
  startAt: string;
  /** RFC 3339 timestamp normalized to UTC; must be after startAt. */
  endAt: string;
};

export type CalendarAvailabilityQuery = CalendarTimeRange & {
  calendarId: string;
  timeZone: string;
};

export type CalendarBusyPeriod = CalendarTimeRange;

export type CalendarAvailability = {
  providerId: string;
  calendarId: string;
  timeZone: string;
  checkedAt: string;
  busyPeriods: CalendarBusyPeriod[];
};

export type CalendarEventDraft = CalendarTimeRange & {
  calendarId: string;
  idempotencyKey: string;
  title: string;
  description?: string;
  timeZone: string;
  attendeeEmail?: string;
};

export type ProviderCalendarEvent = CalendarTimeRange & {
  providerId: string;
  calendarId: string;
  eventId: string;
  status: "confirmed" | "cancelled";
};

export class CalendarProviderError extends Error {
  readonly code: string;
  readonly retryable: boolean;
  readonly outcomeUnknown: boolean;

  constructor(input: {
    message: string;
    code: string;
    retryable: boolean;
    outcomeUnknown?: boolean;
  }) {
    super(input.message);
    this.name = "CalendarProviderError";
    this.code = input.code;
    this.retryable = input.retryable;
    this.outcomeUnknown = input.outcomeUnknown ?? false;
  }
}

/**
 * Implementations must:
 * - use customer-authorized, least-privilege delegated access;
 * - re-check availability immediately before create/reschedule;
 * - reconcile outcomeUnknown writes by idempotency key/provider event lookup
 *   before retrying, never blindly replay a potentially successful write;
 * - preserve UTC instants and the business IANA time zone;
 * - treat provider webhooks as untrusted until signatures and replay checks pass.
 */
export interface CalendarProvider {
  readonly providerId: "google-calendar" | "microsoft-graph";

  getAvailability(query: CalendarAvailabilityQuery): Promise<CalendarAvailability>;

  createEvent(draft: CalendarEventDraft): Promise<ProviderCalendarEvent>;

  rescheduleEvent(
    event: ProviderCalendarEvent,
    nextRange: CalendarTimeRange,
    idempotencyKey: string
  ): Promise<ProviderCalendarEvent>;

  cancelEvent(
    event: ProviderCalendarEvent,
    idempotencyKey: string
  ): Promise<ProviderCalendarEvent>;
}
