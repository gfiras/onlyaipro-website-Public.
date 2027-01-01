/**
 * Deterministic in-memory adapter for local tests and concept demonstrations only.
 * This is NOT a calendar provider and must never be used to confirm real bookings.
 */
export type BookingStatus = "confirmed" | "cancelled";

export type BookingSlot = {
  startAt: string;
  endAt: string;
};

export type AppointmentBooking = {
  id: string;
  idempotencyKey: string;
  serviceId: string;
  customerName: string;
  customerEmail: string;
  businessTimeZone: string;
  startAt: string;
  endAt: string;
  status: BookingStatus;
  createdAt: string;
};

export type CreateBookingInput = BookingSlot & {
  idempotencyKey: string;
  serviceId: string;
  customerName: string;
  customerEmail: string;
  businessTimeZone: string;
};

export class BookingConflictError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "BookingConflictError";
  }
}

export class BookingValidationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "BookingValidationError";
  }
}

function validTimeZone(value: string): boolean {
  try {
    new Intl.DateTimeFormat("en", { timeZone: value });
    return true;
  } catch {
    return false;
  }
}

function normalizedSlot(slot: BookingSlot): { start: number; end: number } {
  const start = Date.parse(slot.startAt);
  const end = Date.parse(slot.endAt);
  if (!Number.isFinite(start) || !Number.isFinite(end) || end <= start) {
    throw new BookingValidationError("A valid start and end time are required.");
  }
  return { start, end };
}

function sameRequest(a: AppointmentBooking, b: CreateBookingInput): boolean {
  return a.serviceId === b.serviceId.trim() &&
    a.customerName === b.customerName.trim() &&
    a.customerEmail === b.customerEmail.trim().toLowerCase() &&
    a.businessTimeZone === b.businessTimeZone &&
    a.startAt === new Date(b.startAt).toISOString() &&
    a.endAt === new Date(b.endAt).toISOString();
}

export class InMemoryAppointmentAdapter {
  private readonly bookings = new Map<string, AppointmentBooking>();
  private readonly idempotency = new Map<string, string>();
  private nextId = 1;
  private readonly clock: () => Date;

  constructor(now: () => Date = () => new Date()) {
    this.clock = now;
  }

  async getAvailableSlots(candidates: readonly BookingSlot[]): Promise<BookingSlot[]> {
    return candidates.filter((candidate) => {
      const slot = normalizedSlot(candidate);
      return ![...this.bookings.values()].some((booking) => {
        if (booking.status !== "confirmed") return false;
        const occupied = normalizedSlot(booking);
        return slot.start < occupied.end && slot.end > occupied.start;
      });
    }).map((slot) => ({ ...slot }));
  }

  async createBooking(input: CreateBookingInput): Promise<AppointmentBooking> {
    const { start, end } = normalizedSlot(input);
    if (!/^[A-Za-z0-9._:-]{8,128}$/.test(input.idempotencyKey)) {
      throw new BookingValidationError("A valid idempotency key is required.");
    }
    if (!input.serviceId.trim() || !input.customerName.trim() ||
        !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(input.customerEmail.trim())) {
      throw new BookingValidationError("Service and valid customer contact details are required.");
    }
    if (!validTimeZone(input.businessTimeZone)) {
      throw new BookingValidationError("A valid IANA business time zone is required.");
    }

    const existingId = this.idempotency.get(input.idempotencyKey);
    if (existingId) {
      const existing = this.bookings.get(existingId);
      if (!existing) throw new BookingConflictError("Idempotency record is inconsistent.");
      if (!sameRequest(existing, input)) {
        throw new BookingConflictError("Idempotency key was already used for a different booking.");
      }
      return { ...existing };
    }

    const now = this.clock().getTime();
    if (!Number.isFinite(now)) {
      throw new BookingValidationError("The adapter clock must return a valid date.");
    }
    if (start <= now) {
      throw new BookingValidationError("A booking must start in the future.");
    }

    const overlap = [...this.bookings.values()].some((booking) => {
      if (booking.status !== "confirmed") return false;
      const current = normalizedSlot(booking);
      return start < current.end && end > current.start;
    });
    if (overlap) throw new BookingConflictError("The requested slot is no longer available.");

    const createdAt = new Date(now).toISOString();
    const booking: AppointmentBooking = {
      id: `mock-booking-${this.nextId++}`,
      idempotencyKey: input.idempotencyKey,
      serviceId: input.serviceId.trim(),
      customerName: input.customerName.trim(),
      customerEmail: input.customerEmail.trim().toLowerCase(),
      businessTimeZone: input.businessTimeZone,
      startAt: new Date(start).toISOString(),
      endAt: new Date(end).toISOString(),
      status: "confirmed",
      createdAt
    };
    this.bookings.set(booking.id, booking);
    this.idempotency.set(input.idempotencyKey, booking.id);
    return { ...booking };
  }

  async rescheduleBooking(bookingId: string, slot: BookingSlot): Promise<AppointmentBooking> {
    const booking = this.bookings.get(bookingId);
    if (!booking) throw new BookingValidationError("Booking not found.");
    if (booking.status === "cancelled") {
      throw new BookingConflictError("A cancelled booking cannot be rescheduled.");
    }
    const { start, end } = normalizedSlot(slot);
    const now = this.clock().getTime();
    if (!Number.isFinite(now) || start <= now) {
      throw new BookingValidationError("A booking must start in the future.");
    }
    const overlap = [...this.bookings.values()].some((other) => {
      if (other.id === bookingId || other.status !== "confirmed") return false;
      const current = normalizedSlot(other);
      return start < current.end && end > current.start;
    });
    if (overlap) throw new BookingConflictError("The requested slot is no longer available.");

    const rescheduled = {
      ...booking,
      startAt: new Date(start).toISOString(),
      endAt: new Date(end).toISOString()
    };
    this.bookings.set(bookingId, rescheduled);
    return { ...rescheduled };
  }

  async cancelBooking(bookingId: string): Promise<AppointmentBooking> {
    const booking = this.bookings.get(bookingId);
    if (!booking) throw new BookingValidationError("Booking not found.");
    if (booking.status === "cancelled") return { ...booking };
    const cancelled = { ...booking, status: "cancelled" as const };
    this.bookings.set(bookingId, cancelled);
    return { ...cancelled };
  }

  async getBooking(bookingId: string): Promise<AppointmentBooking | null> {
    const booking = this.bookings.get(bookingId);
    return booking ? { ...booking } : null;
  }
}
