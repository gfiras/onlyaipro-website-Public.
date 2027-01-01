# Preview execution decision

Date: 2027-01-02
Status: Proposed implementation boundary; no production deployment or paid activation.

## Decision

OnlyAiPro must not execute customer-supplied code, packages, scripts, or arbitrary URLs inside the main Next.js/Workers application.

The current preview implementation is a **concept preview**: it renders structured proposal data and a clearly labelled outline. It is not a working application, integration test, sandbox, or customer deliverable. It may help a customer understand the proposed flow, but it must never authorize customer handoff.

The current Cloudflare Sandbox/Containers option is not compatible with the project's free-budget constraint. Cloudflare's current documentation marks Sandboxes as available on the Workers Paid plan, which has a $5 USD monthly minimum; Containers also have usage-based billing beyond included allowances. No other free execution service has yet been validated against the isolation, ownership, lifecycle, resource-limit, egress, evidence, and cleanup requirements. Therefore the server-side preview provider must remain explicitly unavailable for runnable previews.

## Free launch behavior

- Continue to offer template-driven concept previews using trusted, version-controlled renderers only.
- Do not accept executable code, arbitrary package manifests, shell commands, arbitrary fetch URLs, or customer-controlled JavaScript.
- Label every preview as conceptual and show its limitations.
- Keep customer approval and project handoff disabled unless a current preview report has `result=passed`, `test_type=sandbox_acceptance`, and `preview_provider=sandbox`, and the preview is unexpired.
- Never create test evidence from a static render. Evidence must be emitted by the server-side runner after real isolated acceptance checks.
- No live deployment, paid activation, DNS changes, vendor sign-up, or production database migration without separate approval.

## Future isolated runner requirements

A future provider must demonstrate:
1. Separate execution identity and isolation boundary for every preview.
2. Authenticated owner-scoped start/status/stop APIs and idempotency.
3. No shared service secrets, host filesystem, or ambient credentials inside customer execution.
4. Deny-by-default outbound network with narrow allow-lists.
5. CPU, memory, disk, wall-clock, concurrency, and output limits.
6. Server-generated test evidence and immutable audit history.
7. Expiration, revocation, and deterministic cleanup.
8. Disposable integration tests for cross-tenant access, failure, retry, timeout, expiry, and cleanup.

## Provider selection

Cloudflare Sandbox/Containers remains the preferred candidate to evaluate because it is designed for isolated execution behind a Worker. It is not activated: the current Workers Paid requirement conflicts with the approved free budget. Reconsider it only after separate explicit approval of the plan and a spending limit. A free alternative may be reconsidered only after a technical proof-of-isolation and a clear current pricing/terms review.

## Pricing verification — 2027-01-02

- Cloudflare's Sandbox overview says Sandboxes are available on the Workers Paid plan: https://developers.cloudflare.com/sandbox/
- Cloudflare's Workers pricing page lists a $5 USD/month minimum for Workers Paid: https://developers.cloudflare.com/workers/platform/pricing/
- Cloudflare's Containers pricing page lists included monthly resource allowances on Workers Paid and additional usage rates; the free tier lists no container CPU or memory allowance: https://developers.cloudflare.com/containers/platform/pricing/
- These are provider list prices, not an estimate of OnlyAiPro's eventual usage bill. No subscription, payment method, or resource has been activated by this decision.

## Current implementation facts

- `/api/solutions/previews` generates `static-concept` previews.
- The approval RPC requires the sandbox provider and sandbox acceptance evidence.
- The customer UI only displays the approval action for a passing, unexpired sandbox acceptance preview.
- This decision document does not claim that a runnable preview provider exists.
