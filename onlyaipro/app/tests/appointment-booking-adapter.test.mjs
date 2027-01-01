import test from "node:test";
import assert from "node:assert/strict";
import {
  BookingConflictError,
  BookingValidationError,
  InMemoryAppointmentAdapter
} from "../lib/appointment-booking/in-memory-adapter.ts";

const fixedNow = () => new Date("2027-01-01T12:00:00.000Z");
const adapter = () => new InMemoryAppointmentAdapter(fixedNow);
const input = (overrides = {}) => ({
  idempotencyKey: "booking-key-0001",
  serviceId: "consultation",
  customerName: "Test Customer",
  customerEmail: "customer@example.com",
  businessTimeZone: "Africa/Tunis",
  startAt: "2027-01-03T09:00:00.000Z",
  endAt: "2027-01-03T09:30:00.000Z",
  ...overrides
});

test("creates a booking with UTC instants and the business IANA time zone", async () => {
  const store = adapter();
  const booking = await store.createBooking(input());
  assert.equal(booking.status, "confirmed");
  assert.equal(booking.startAt, "2027-01-03T09:00:00.000Z");
  assert.equal(booking.businessTimeZone, "Africa/Tunis");
  assert.equal(booking.createdAt, "2027-01-01T12:00:00.000Z");
});

test("same idempotency key and same payload returns the original booking", async () => {
  const store = adapter();
  const first = await store.createBooking(input());
  const second = await store.createBooking(input());
  assert.equal(second.id, first.id);
  assert.equal(second.createdAt, first.createdAt);
});

test("idempotency replay normalizes harmless surrounding whitespace", async () => {
  const store = adapter();
  const first = await store.createBooking(input());
  const replay = await store.createBooking(input({
    serviceId: " consultation ",
    customerName: " Test Customer ",
    customerEmail: " CUSTOMER@example.com "
  }));
  assert.equal(replay.id, first.id);
});

test("idempotent retry still returns the original booking after its start time", async () => {
  let now = new Date("2027-01-01T12:00:00.000Z");
  const store = new InMemoryAppointmentAdapter(() => now);
  const first = await store.createBooking(input());
  now = new Date("2027-01-03T09:05:00.000Z");
  const replay = await store.createBooking(input());
  assert.equal(replay.id, first.id);
  assert.equal(replay.status, "confirmed");
});

test("reusing an idempotency key with a different payload is rejected", async () => {
  const store = adapter();
  await store.createBooking(input());
  await assert.rejects(
    store.createBooking(input({ customerEmail: "other@example.com" })),
    BookingConflictError
  );
});

test("overlapping bookings are rejected while adjacent bookings are allowed", async () => {
  const store = adapter();
  await store.createBooking(input());
  await assert.rejects(
    store.createBooking(input({
      idempotencyKey: "booking-key-0002",
      startAt: "2027-01-03T09:15:00.000Z",
      endAt: "2027-01-03T09:45:00.000Z"
    })),
    BookingConflictError
  );
  const adjacent = await store.createBooking(input({
    idempotencyKey: "booking-key-0003",
    startAt: "2027-01-03T09:30:00.000Z",
    endAt: "2027-01-03T10:00:00.000Z"
  }));
  assert.equal(adjacent.status, "confirmed");
});

test("concurrent overlapping mock requests allow only one booking", async () => {
  const store = adapter();
  const results = await Promise.allSettled([
    store.createBooking(input({ idempotencyKey: "booking-concurrent-0001" })),
    store.createBooking(input({ idempotencyKey: "booking-concurrent-0002" }))
  ]);
  assert.equal(results.filter((result) => result.status === "fulfilled").length, 1);
  assert.equal(results.filter((result) => result.status === "rejected" &&
    result.reason instanceof BookingConflictError).length, 1);
});

test("availability returns only candidates that do not overlap confirmed bookings", async () => {
  const store = adapter();
  await store.createBooking(input());
  const available = await store.getAvailableSlots([
    { startAt: "2027-01-03T09:00:00.000Z", endAt: "2027-01-03T09:30:00.000Z" },
    { startAt: "2027-01-03T09:15:00.000Z", endAt: "2027-01-03T09:45:00.000Z" },
    { startAt: "2027-01-03T09:30:00.000Z", endAt: "2027-01-03T10:00:00.000Z" }
  ]);
  assert.equal(available.length, 1);
  assert.equal(available[0].startAt, "2027-01-03T09:30:00.000Z");
});

test("rescheduling moves a booking and rejects overlap or cancelled records", async () => {
  const store = adapter();
  const booking = await store.createBooking(input());
  const other = await store.createBooking(input({
    idempotencyKey: "booking-key-0004",
    startAt: "2027-01-03T10:00:00.000Z",
    endAt: "2027-01-03T10:30:00.000Z"
  }));

  const moved = await store.rescheduleBooking(booking.id, {
    startAt: "2027-01-03T11:00:00.000Z",
    endAt: "2027-01-03T11:30:00.000Z"
  });
  assert.equal(moved.id, booking.id);
  assert.equal(moved.startAt, "2027-01-03T11:00:00.000Z");

  const replayAfterReschedule = await store.createBooking(input());
  assert.equal(replayAfterReschedule.id, booking.id);
  assert.equal(replayAfterReschedule.startAt, "2027-01-03T11:00:00.000Z",
    "A create retry must return the current record without comparing against mutable booking fields");

  await assert.rejects(
    store.rescheduleBooking(booking.id, {
      startAt: "2027-01-03T10:15:00.000Z",
      endAt: "2027-01-03T10:45:00.000Z"
    }),
    BookingConflictError
  );

  await store.cancelBooking(booking.id);
  await assert.rejects(
    store.rescheduleBooking(booking.id, {
      startAt: "2027-01-03T12:00:00.000Z",
      endAt: "2027-01-03T12:30:00.000Z"
    }),
    BookingConflictError
  );
  assert.equal((await store.getBooking(other.id)).status, "confirmed");
});

test("cancellation is idempotent and releases the slot", async () => {
  const store = adapter();
  const booking = await store.createBooking(input());
  const firstCancel = await store.cancelBooking(booking.id);
  const secondCancel = await store.cancelBooking(booking.id);
  assert.equal(firstCancel.status, "cancelled");
  assert.equal(secondCancel.status, "cancelled");
  const available = await store.getAvailableSlots([
    { startAt: booking.startAt, endAt: booking.endAt }
  ]);
  assert.equal(available.length, 1);
});

test("invalid time ranges, contacts, time zones, and idempotency keys fail closed", async () => {
  const store = adapter();
  await assert.rejects(
    store.createBooking(input({ endAt: "2027-01-03T08:00:00.000Z" })),
    BookingValidationError
  );
  await assert.rejects(
    store.createBooking(input({
      idempotencyKey: "booking-key-past-0001",
      startAt: "2027-01-01T11:59:59.000Z",
      endAt: "2027-01-01T12:30:00.000Z"
    })),
    BookingValidationError
  );
  await assert.rejects(
    store.createBooking(input({ customerEmail: "not-an-email" })),
    BookingValidationError
  );
  await assert.rejects(
    store.createBooking(input({ businessTimeZone: "Mars/Olympus" })),
    BookingValidationError
  );
  await assert.rejects(
    store.createBooking(input({ idempotencyKey: "x" })),
    BookingValidationError
  );
});

test("invalid adapter clock fails closed", async () => {
  const store = new InMemoryAppointmentAdapter(() => new Date("invalid"));
  await assert.rejects(store.createBooking(input()), BookingValidationError);
});

test("missing booking lookup returns null and unknown cancellation is rejected", async () => {
  const store = adapter();
  assert.equal(await store.getBooking("not-found"), null);
  await assert.rejects(store.cancelBooking("not-found"), BookingValidationError);
});
