# OnlyAiPro provider integration research backlog

Reviewed: 2026-12-31
Status: desk research only — no provider account connected, no credentials created, and no integration marked verified.

## Selection rule

Prioritize providers that let OnlyAiPro build useful business systems from customer outcomes: appointment booking, CRM, customer messaging, transactional email, workflow automation, and payments. Prefer documented APIs, OAuth where possible, webhooks, test/sandbox environments, and explicit action scopes. A provider appearing here is a research candidate, not an approved dependency or a tested integration.

## Candidate shortlist

| Capability | Candidate | Official developer documentation | Initial fit and constraints to verify |
|---|---|---|---|
| Appointment scheduling | Cal.com | https://cal.com/docs/api-reference/v2/introduction | API v2 supports OAuth and API-key authentication. Confirm the exact booking, availability, webhook scopes and plan/hosting constraints before a blueprint uses it. |
| Appointment scheduling | Calendly | https://developer.calendly.com/docs/getting-started/introduction | API v2, embeds and webhooks are documented; API access and endpoint permissions vary by subscription and role. Verify the exact endpoint entitlement for each use case. |
| CRM | HubSpot | https://developers.hubspot.com/docs/api-reference/latest/crm/understanding-the-crm | CRM objects, records and associations are documented. Verify OAuth scopes, account tier limits, API quotas and regional data-processing requirements. |
| CRM | Pipedrive | https://developers.pipedrive.com/docs/api/v1 | Candidate for sales pipelines and contact workflows. Verify current API version, OAuth/app requirements, rate limits and commercial plan conditions. |
| Messaging / SMS | Twilio | https://www.twilio.com/docs/messaging/api | Programmable Messaging API; country coverage, sender registration, channel approval, per-country costs and opt-in rules must be checked. |
| WhatsApp messaging | Meta WhatsApp Business Platform | https://developers.facebook.com/documentation/business-messaging/whatsapp/overview | Direct Cloud API candidate. Verify business onboarding, template approval, country-specific pricing, messaging windows and customer consent. |
| Transactional email | Resend | https://resend.com/docs | REST email API and webhooks. Verify sender-domain authentication, sending limits, regional processing and plan quotas. |
| Transactional email | Twilio SendGrid | https://www.twilio.com/docs/sendgrid | Alternative email API. Verify domain authentication, deliverability controls, quotas and pricing. |
| Workflow automation | Zapier | https://docs.zapier.com/api-reference/overview | Public APIs use OAuth; useful for connecting many third-party apps. Verify task limits, app availability and whether customer actions require paid Zapier plans. |
| Payments | PayPal | https://developer.paypal.com/api/rest/integration | REST APIs use OAuth 2.0 and provide sandbox/live environments. Confirm Tunisia merchant eligibility, account type, settlement, fees and live onboarding before any product decision. |

## Calendar API scope and endpoint findings (official documentation checked 2027-01-01)

### Google Calendar
- Availability: `POST /calendar/v3/freeBusy` supports the dedicated `calendar.freebusy` and `calendar.events.freebusy` scopes. Start with a read-only availability scope; do not request broad calendar access merely to inspect busy periods.
- Event writes: `events.insert` supports `calendar.events.owned` for calendars the user owns, as well as broader event/calendar scopes. Prefer the narrowest scope compatible with the customer's selected calendar.
- Google requires OAuth consent configuration and may require app verification for public apps requesting sensitive/restricted user data. This must be treated as a launch workstream, not assumed away.

### Microsoft Graph
- Availability: `POST /me/calendar/getSchedule` supports delegated `Calendars.ReadBasic` as the least-privileged permission for work/school accounts; the endpoint does not support delegated personal Microsoft accounts.
- Event writes: `POST /me/events` / `POST /me/calendar/events` requires delegated `Calendars.ReadWrite` for user calendars, including personal Microsoft accounts. That is materially broader than the availability read scope.
- The first Microsoft proof must therefore validate account type and consent UX before committing to one universal availability implementation. Keep delegated access customer-owned; do not default to application-wide mailbox permissions.

Official references:
- Google FreeBusy: https://developers.google.com/workspace/calendar/api/v3/reference/freebusy/query
- Google event insertion: https://developers.google.com/workspace/calendar/api/v3/reference/events/insert
- Google OAuth scopes: https://developers.google.com/workspace/calendar/api/auth
- Microsoft Graph getSchedule: https://learn.microsoft.com/en-us/graph/api/calendar-getschedule?view=graph-rest-1.0
- Microsoft Graph create event: https://learn.microsoft.com/en-us/graph/api/user-post-events?view=graph-rest-1.0
- Microsoft Graph permissions: https://learn.microsoft.com/en-us/graph/permissions-reference

## Recommended first proof-of-concept sequence

1. **Scheduling:** Start with customer-owned calendars: Google Calendar (delegated OAuth) and Microsoft Graph Calendar (delegated OAuth). Build read-only availability checks first, then test create/reschedule/cancel in a non-production calendar. Treat Google quota/billing policy as time-sensitive and recheck it before launch. Evaluate Calendly or Cal.com as hosted booking alternatives only after confirming exact endpoint entitlements, account-tier limits, and commercial terms.
2. **CRM:** HubSpot first. Start with contact/deal reads and a narrowly scoped create/update test record.
3. **Messaging:** Email is the default first channel. Twilio SMS or Meta WhatsApp are optional add-ons, chosen per destination-country coverage, sender approval, cost, and verified opt-in. Start with a test recipient and non-production sender.
4. **Email:** Resend first for a small transactional-email proof; keep sending disabled until sender-domain and consent checks are complete.
5. **Automation:** Make/Zapier are optional bridges for non-critical workflow steps, not the only source of truth for bookings, customer projects, or payment state.
6. **Payments:** Keep PayPal as a later commercial workstream. No live payment, purchase, subscription, or provider activation is authorized by this research.

## Appointment-booking implementation detail\n\nSee [APPOINTMENT_BOOKING_BLUEPRINT.md](./APPOINTMENT_BOOKING_BLUEPRINT.md) for the proposed calendar-first adapter, booking invariants, privacy boundaries, and acceptance-test matrix. The blueprint remains a design draft; it does not change the live registry or mark any provider verified.\n\n## Required verification before a registry row can become verified

- Official API documentation and current version recorded.
- Authentication method, minimum scopes, token refresh and revocation documented.
- Exact supported actions and destructive side effects listed.
- Sandbox or non-production test account used; successful request/response evidence retained.
- Webhook signature verification and replay/idempotency behavior tested where relevant.
- Rate limits, quotas, pricing, supported countries and account-tier dependencies checked.
- Data processed, retention, subprocessors, and customer consent requirements reviewed.
- Test evidence URL and last-tested timestamp recorded; re-test within 90 days.
- Credentials stored only in an approved secret manager; never in catalog rows, source control, or browser code.

## Current state

No candidate in this document is a verified OnlyAiPro integration. The live registry remains empty. Do not create customer-facing price quotes or claim operational support from this desk research alone.
