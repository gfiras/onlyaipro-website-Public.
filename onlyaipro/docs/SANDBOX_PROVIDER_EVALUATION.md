# OnlyAiPro sandbox provider evaluation — free-budget track

Reviewed: 2027-01-02  
Status: **desk research only**. No account was created, no provider was connected, no credentials were requested, and no usage was started.

## Decision context

OnlyAiPro's current budget is free. Customer-provided or generated code must never run inside the Next.js/Worker application process or receive database credentials, provider tokens, or unrestricted network access. A provider's free tier is not automatically a safe or sustainable production dependency.

The existing static concept preview remains the only permitted preview mode until a candidate passes the security and lifecycle acceptance gate below. A provider listed here is not verified, selected, or approved for customer use.

## Current official pricing snapshot

| Candidate | Free entry currently documented | Important limits / cost risk | Initial assessment |
|---|---|---|---|
| Vercel Sandbox | Hobby includes 5 active CPU hours/month, 420 GB-hours provisioned memory/month, 5,000 creations/month, 20 GB transfer, 10 concurrent sandboxes, and 45-minute sessions. | Usage pauses when Hobby allowances are exceeded; region and resource quotas apply. This is a monthly included allowance, not unlimited free compute. | **Best free-tier candidate to test first**, provided its API can be operated safely from OnlyAiPro's existing Cloudflare-hosted architecture and its terms permit the intended customer workload. No compatibility or security validation has been done. |
| E2B | Hobby is $0/month with a one-time $100 usage credit, up to 1-hour sessions and 10 concurrent sandboxes. | Usage is billed by the second after credits; the credit is one-time, not a recurring free allowance. Some accounts may be asked for a one-time $5 card verification credited to the project. | Strong purpose-built sandbox candidate for a short proof, but not a dependable zero-cost ongoing production tier. Do not add a card or start a paid meter without explicit approval. |
| Cloudflare Sandbox / Containers | Sandbox is available on Workers Paid. | Workers Paid minimum is $5/month; container CPU, memory, disk and regional egress have usage-based charges. Free tier has no container CPU/memory allowance. | Technically aligned with the existing Cloudflare Worker architecture, but **not compatible with the current free-budget constraint**. Keep deferred unless separately approved. |
| Modal Starter | Starter is $0/month and currently includes $30/month compute credits. | Credits and usage quotas are subject to the current plan terms; additional use can incur charges. This is a compute credit, not a blanket guarantee of a free secure multi-tenant preview service. | Secondary candidate for a bounded proof. Must validate tenant isolation, egress controls, lifecycle API, data processing terms and actual integration path before consideration. |

Official sources checked 2027-01-02:
- Vercel Sandbox pricing and quotas: https://vercel.com/docs/sandbox/pricing
- Vercel Sandbox guide: https://vercel.com/docs/sandbox
- E2B pricing: https://e2b.dev/pricing
- E2B billing and limits: https://docs.e2b.dev/billing
- Cloudflare Sandbox overview: https://developers.cloudflare.com/sandbox/
- Cloudflare Containers pricing: https://developers.cloudflare.com/containers/platform/pricing/
- Cloudflare Workers pricing: https://developers.cloudflare.com/workers/platform/pricing/
- Modal pricing: https://modal.com/pricing

Pricing and eligibility can change. Recheck official terms immediately before any account creation or implementation decision.

## Recommendation

1. Keep static concept previews as the active product behavior.
2. Run a **no-credential technical feasibility review** of Vercel Sandbox first, because it documents recurring monthly Hobby allowances rather than only a one-time credit. Verify whether the sandbox can be controlled from our Cloudflare Worker without moving the app or exposing credentials.
3. Compare E2B only as a short-lived proof using its one-time credit; do not treat it as a permanent free plan.
4. Keep Cloudflare Sandbox deferred under the present budget because it requires Workers Paid.
5. Consider Modal only if the first two options fail and its integration/security model is demonstrably compatible.

This is a research priority, not a provider selection or authorization to create accounts, accept terms, add a payment method, consume credits, or activate paid services.

## Mandatory acceptance gate before any provider can run customer code

A candidate must demonstrate all of the following in a disposable non-production test environment:

- Per-customer and per-preview isolation; a process/container cannot inspect another tenant's files, memory, logs, artifacts or metadata.
- Server-side owner authorization for create, inspect, stop, delete and artifact retrieval.
- No database service-role key, OAuth refresh token, payment credential or provider secret inside the sandbox.
- Deny-by-default outbound network; allowlist only when a documented business need exists. Block metadata endpoints, private IP ranges, loopback, link-local and internal control-plane destinations.
- Hard CPU, memory, disk, wall-clock, output-size, concurrency and creation-rate limits enforced by the provider or trusted control plane.
- No privileged mode, host socket, host filesystem mounts or untrusted image changes.
- Immutable template/image provenance and dependency pinning; no arbitrary image supplied by customers.
- Server-generated, signed or otherwise tamper-resistant acceptance evidence tied to tenant, preview, template/image digest, policy version and expiry.
- Reliable expiry, revocation, stop, deletion and cleanup after timeout, cancellation, customer deletion and provider failure.
- Idempotent lifecycle operations and safe handling of uncertain create/stop outcomes.
- Auditable events without logging secrets or unnecessary customer source data.
- Tests for cross-tenant access, SSRF/egress, resource exhaustion, malicious package scripts, timeout, crash, retries, expired evidence, cleanup and webhook forgery.
- Data-processing terms, retention, subprocessors, region availability, incident response and acceptable-use terms reviewed.

A passing provider hello-world or successful code execution is not sufficient evidence.

## Next implementation tasks (no external credentials required)

- Build a provider-neutral lifecycle contract and mock adapter tests only after reviewing the existing preview route and approval RPC.
- Define a strict server-owned job record: tenant ID, preview ID, provider ID, template digest, policy version, status, resource limits, expiry, evidence digest and timestamps.
- Add negative tests proving static concept previews can never satisfy sandbox acceptance.
- Keep provider registry status `draft/unverified` until independent acceptance evidence is reviewed.
- Do not enable customer handoff, runnable previews or provider claims until the acceptance gate is complete.

## Explicit non-actions

This evaluation did not create provider accounts, request credentials, add payment methods, activate paid services, deploy code, change DNS, change production databases, or publish a site.