# Appointment booking solution — implementation blueprint

Reviewed: 2027-01-01  
Status: **non-production implementation and design draft**. The local mock adapter, request ledger, API routes, and customer workspace are implemented on the feature branch. This document does not certify a provider, create a live integration, establish prices, or authorize production changes.

## 1. Customer outcome

Deliver a small-business appointment workflow that lets a customer:
- publish approved services, working hours, staff availability, and booking rules;
- let visitors request or book an available time in the business's chosen time zone;
- send a confirmation and reminders using an approved channel;
- let staff approve, reschedule, cancel, or mark an appointment complete;
- see an auditable record of changes and failed notifications.

The first release should serve low-risk general businesses (consultants, salons, repair services, and similar). It must not collect patient records, diagnoses, symptoms, or other health details. A clinic pilot must be restricted to generic appointment metadata and receive a separate privacy/security review before use.

## 2. Proposed first-release architecture

**Customer-owned calendar is the source of truth.** OnlyAiPro should orchestrate booking, not silently become the permanent owner of a customer's calendar.

1. **Booking experience:** responsive web booking page, service selection, staff choice (optional), available slots, customer contact details, consent, confirmation.
2. **Scheduling adapter:** provider interface with `getAvailability`, `createBooking`, `rescheduleBooking`, `cancelBooking`, and webhook reconciliation. Provider-specific code must remain behind this interface.
3. **Initial provider candidates:** Google Calendar (delegated OAuth) and Microsoft Graph Calendar (delegated OAuth). Calendly or Cal.com may be evaluated as hosted booking alternatives after endpoint, account-tier, and commercial constraints are confirmed. No candidate is verified by this design.
4. **Notifications:** transactional email first. SMS and WhatsApp remain optional, separately priced channels requiring destination-country coverage, sender approval, consent, and opt-out handling.
5. **Automation:** optional Make/Zapier connectors only for non-critical notifications or CRM enrichment. Booking state and idempotency must remain in OnlyAiPro's own database.
6. **Operations:** retry queue, webhook signature verification, idempotency keys, event audit trail, health checks, and administrator-visible integration status.

## 3. Minimum data and safety rules

Store only what the booking workflow needs:
- business and service identifiers;
- appointment start/end in UTC plus the business time-zone identifier;
- customer name and contact channel;
- booking status and provider event reference;
- consent/notification preferences and timestamps;
- idempotency key and audit metadata.

Do not store payment-card data, health details, free-text medical notes, or unnecessary identity documents. Do not expose provider access tokens to browsers. OAuth tokens belong in a server-side secret store, encrypted at rest, with least-privilege scopes, refresh-token rotation/revocation handling, and per-customer connection ownership.

## 4. Required booking invariants

- A slot must be rechecked with the calendar provider immediately before a booking write.
- Two simultaneous requests for the same resource/time must not both be confirmed.
- Every create/reschedule/cancel operation must be idempotent.
- Store UTC instants and the IANA time-zone name; show local time to the customer and handle daylight-saving transitions.
- A provider timeout after a write must be reconciled by idempotency key/provider event lookup before retrying.
- Webhooks must verify signatures, reject replayed events, and tolerate out-of-order delivery.
- A notification failure must not silently roll back a confirmed calendar booking; it must create a visible retry/error state.
- Cancellation windows, buffers, staff approval, capacity, holidays, and rescheduling rules must be explicit per business.
- No booking may be marked confirmed solely because a frontend success message was shown.

## 5. Required integration evidence before verification

For each provider, record:
- official API version and exact endpoints used;
- OAuth scopes and consent screen copy;
- sandbox/test account and non-production calendar;
- successful availability, create, reschedule, cancel, and webhook tests;
- duplicate-write, concurrent-booking, timeout, token-revocation, and rate-limit tests;
- data residency, retention, subprocessors, supported regions, and account-tier limits;
- official pricing/quotas with a dated source;
- HTTPS evidence URL, reviewer, notes, and last-tested timestamp (maximum 90 days old).

Desk research, a documentation link, or a manually entered URL is not itself proof that the integration works. Only an administrator who has completed the external test may attest to the evidence in the registry.

## 6. Acceptance-test matrix

| Test | Expected result |
|---|---|
| Available slot | Slot is displayed in the business time zone with correct UTC instant |
| Slot becomes occupied | Second booking is rejected or offered another slot |
| Duplicate request | Same idempotency key returns the original booking, not a second event |
| Provider timeout after write | Reconciliation finds the event before any retry |
| Reschedule | Old slot is released and new slot confirmed exactly once |
| Cancellation | Provider event and OnlyAiPro state reconcile; policy is applied |
| DST boundary | No ambiguous or duplicated local-time booking |
| OAuth revoked | Booking writes stop safely; customer sees reconnection instructions |
| Webhook replay | Duplicate/replayed event has no second side effect |
| Notification failure | Booking remains accurately represented and notification is retried |
| Cross-tenant access | Another customer cannot read or mutate this business's booking data |
| Data minimization | No health notes, payment-card data, or unnecessary fields are stored |

## 7. Local mock adapter (implemented; non-production; expanded tests passed in CI on 2027-01-01)

The application now has `app/lib/appointment-booking/in-memory-adapter.ts` and `app/tests/appointment-booking-adapter.test.mjs`. The adapter is deterministic, in-memory, and intended only for unit tests/concept demonstrations. It exercises UTC interval overlap, candidate-slot filtering, idempotency-key replay protection (including normalized retries, retries after the original slot time, and replay after rescheduling using an immutable request snapshot), future-time validation, rescheduling and conflict rejection, concurrent overlapping mock requests, cancellation, input validation, and IANA time-zone validation. It has no network client, OAuth, persistence, calendar provider, notification sender, or real booking capability. Its `confirmed` status is local mock state only and must never be presented to customers as an actual provider-confirmed appointment.

## 7A. Provider-neutral calendar contract (implemented; no provider adapter)

The code now defines `app/lib/appointment-booking/calendar-provider.ts`: typed availability, busy-period, event-draft, provider-event, and provider-error contracts for Google Calendar and Microsoft Graph. It is deliberately an interface only. It contains no OAuth flow, HTTP client, credentials, webhook receiver, provider API calls, or claim of connectivity. Implementations must reconcile uncertain writes by idempotency key/provider event lookup before retrying and must recheck availability before create/reschedule. Provider-specific adapter work remains blocked on approved test-account/OAuth setup and the sandbox acceptance plan.

## 8. Non-production database ledger (migration 0021; branch CI passed)

A proposed additive migration, `0021_customer_appointment_request_ledger.sql`, adds a customer-owned appointment request table and service-only RPCs for request, reschedule, and cancellation. It uses per-owner/resource transaction advisory locks to serialize overlapping slot checks, a per-owner idempotency key, half-open UTC intervals, IANA time-zone validation, and owner-scoped read RLS. The initial state is `requested`, not `confirmed`: only a future verified provider adapter may mark an appointment confirmed after external reconciliation. Browser roles receive read-only access; writes are intended through authenticated server routes using the service role after verifying the session owner.

The migration and SQL smoke test are on the feature branch only. They have not been applied to hosted Supabase. The migration smoke job passed in CI. The smoke suite checks replay, payload mismatch, overlap rejection, independent customer calendars, reschedule conflicts, cross-owner cancellation, idempotent cancellation, released slots, timezone rejection, and RLS visibility.

## 9. Customer workspace UI (feature branch)

A multilingual customer page at `/appointments` provides sign-in/sign-up, creation of appointment requests, an owner-scoped list, rescheduling, and cancellation. The home navigation links to the workspace. The page uses the browser's detected IANA timezone for datetime entry and displays stored times in that timezone. It records explicit consent and clearly labels new records as requests, not confirmed bookings.

This is a request-ledger interface only. It does not yet offer provider availability lookup, calendar OAuth, outbound email/SMS/WhatsApp, staff scheduling, payment collection, or customer-facing confirmations. The workspace and its API depend on migration 0021 and must not be enabled in production until that migration and the complete deployment plan receive separate approval. The local two-account tenant-isolation E2E passed on the feature branch; it exercises owner create/list/reschedule/cancel, idempotent replay, overlap rejection, and cross-account read/cancel rejection. The suite is being extended to assert unauthenticated access denial, explicit-consent enforcement, cross-account reschedule rejection, and repeated-cancellation idempotency.

## 10. Delivery phases

1. **Catalog preparation:** add provider candidates as unverified/draft records only after the underlying catalog tool records and official metadata have been reviewed.
2. **Non-production adapter:** implement the interface and mocked tests without production OAuth credentials.
3. **Sandbox verification:** connect a test account only after explicit approval to create the provider application/test credentials; perform the full acceptance matrix.
4. **Customer pilot:** require explicit customer OAuth consent, written scope, confirmed pricing, retention policy, and operational support plan.
5. **Production readiness:** security review, monitoring, incident handling, backups, and a separately approved deployment.

## 11. Current blockers and explicit non-claims

- The production `tool_integrations` registry currently contains **zero** records.
- The current catalog contains 13 published/verified AI-tool records, but no dedicated calendar/booking provider record was confirmed in the read-only catalog review.
- The appointment-booking blueprint remains `draft` / `untested`, with no verified components, tests, rates, or delivery estimate.
- No provider account, OAuth application, secret, or sandbox connection has been created for this work.
- The local mock adapter does not resolve production concurrency across processes or workers and is not a substitute for a transactional database constraint or provider-side availability recheck.
- This document does not authorize production database writes, provider sign-up, paid activation, customer booking, or public deployment.

Until the blockers are cleared, OnlyAiPro may show a clearly labelled concept preview only. It must not offer a real booking service, quote a confirmed delivery date, or represent any provider as integrated.
