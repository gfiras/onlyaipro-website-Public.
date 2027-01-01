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

## Cloudflare Worker compatibility review — 2027-01-02

### Finding: external control plane is technically feasible, not yet validated

Vercel's official documentation explicitly supports calling Sandbox from a backend hosted on another provider. For a non-Vercel backend, it documents a Vercel access token plus team ID and project ID, passed server-side to the SDK. This means OnlyAiPro does not need to move its Next.js/Cloudflare hosting to Vercel merely to test the control plane. A Cloudflare Worker can make outbound HTTPS requests and hold secrets as server-side bindings; the Worker must never return these credentials to the browser.

Official references:
- Backend on another host / SDK authentication: https://vercel.com/kb/guide/vercel-sandbox-vs-codesandbox
- Cross-host Vercel Sandbox access and migration notes: https://changelog.vercel.com/kb/guide/migrate-from-cloudflare-sandbox-to-vercel-sandbox
- Cloudflare Worker bindings and secrets: https://developers.cloudflare.com/workers/runtime-apis/bindings/
- Vercel Sandbox quickstart: https://vercel.com/docs/sandbox/quickstart

This is an architecture compatibility finding only. No Vercel token, team ID, project ID, account or sandbox has been created or connected. The current repository does not have those credentials configured.

### Required architecture if a future proof is separately authorized

1. Browser authenticates with OnlyAiPro as it does today; it never calls Vercel directly.
2. A trusted server route verifies the Supabase user and proposal ownership, then creates a server-owned preview job in a non-production environment.
3. A narrowly scoped Vercel project/team access token remains only in Cloudflare Worker secrets. Team/project identifiers are server-side configuration. Never store them in customer rows, client bundles, logs, or preview artifacts.
4. Worker calls the Vercel control plane over HTTPS. Use the official SDK/API contract pinned to a reviewed version; do not invent endpoint paths or rely on undocumented REST calls.
5. Every sandbox is non-persistent by default for one-off validation, has a short explicit timeout, fixed trusted image/template, low CPU/memory, no customer credentials, and no customer-supplied image or privileged runtime.
6. Network egress is denied by default where the selected plan/API supports it. This must be demonstrated in an adversarial test, not inferred from the existence of a firewall feature.
7. The Worker stores only opaque provider IDs and server-generated evidence digests; logs redact tokens, source code and customer data.
8. A scheduled cleanup/reconciliation process checks orphaned jobs, stops/deletes expired sandboxes, and treats uncertain create/stop outcomes as pending reconciliation rather than blindly retrying.
9. The approval RPC remains unchanged: only a current server-generated `sandbox_acceptance` result from the trusted provider may permit handoff. A mock adapter cannot generate this evidence.

### Cost and free-tier guardrails

Current official Hobby allowances include 5 active CPU hours/month, 420 GB-hours of provisioned memory/month, 5,000 creations/month, 20 GB transfer, 15 GB lifetime snapshot storage, 30 GB/month drive reads and writes, 10 concurrent sandboxes, and 45-minute maximum sessions. Exceeding Hobby allowances pauses sandbox creation until the next cycle; the documentation says extra usage is not charged on Hobby. Persistent sandboxes can retain snapshots, so one-off tasks must explicitly disable persistence and still verify deletion/cleanup. The free allowance is limited and cannot be presented as an unlimited commercial execution service.

Source: https://vercel.com/docs/sandbox/pricing (checked 2027-01-02).

Before any proof, configure product-level hard caps substantially below provider limits: one sandbox at a time, one vCPU if supported, minimal memory, a strict wall-clock timeout, small output and artifact caps, no persistent storage, no customer self-service loops, and an automatic circuit breaker when the project's internal monthly budget is reached. Do not assume provider quota pauses alone are adequate cost controls.

### Remaining blockers — do not implement live adapter yet

- No Vercel account/project/team has been confirmed as available to the user.
- No access token has been created or approved for storage.
- The exact SDK/API version, Cloudflare Workers compatibility, firewall policy API, and deletion/reconciliation behavior have not been tested from a Worker runtime.
- The Hobby plan's current account eligibility and terms for the intended commercial multi-customer platform have not been confirmed.
- The free quotas are shared monthly limits and do not guarantee sufficient capacity for paying customers.
- A security review must confirm that provider policy can block metadata/private/link-local destinations and prevent cross-tenant artifact access.
- The customer experience needs a clear queue/limit message when the free quota is exhausted; no automatic paid fallback is allowed.

### Decision update

Vercel Sandbox is now a **conditional technical candidate** for a future isolated proof from Cloudflare, not an approved production provider. The current implementation remains static-concept only. The next safe code work is to add provider-neutral job/lifecycle interfaces and negative tests using a fake adapter, without credentials, outbound provider calls, real sandbox creation, or customer handoff.

## Commercial-use eligibility correction — 2027-01-02

A review of Vercel's current Terms of Service and Sandbox startup guidance changes the earlier free-tier recommendation materially:

- Vercel Terms of Service §4 states that Hobby plan services are for personal or non-commercial use only: https://vercel.com/legal/terms
- Vercel's Sandbox startup guide explicitly says commercial startup products need Pro or Enterprise: https://blog.vercel.com/kb/guide/startups-on-vercel-sandbox
- The Sandbox Hobby quotas remain real monthly allowances, but they do **not** grant commercial-use eligibility. Therefore Vercel Hobby is **not eligible for OnlyAiPro's commercial customer workloads**. A commercial Vercel option would require an appropriate paid plan and usage billing, which is outside the currently approved free-budget constraint and requires separate approval.
- Vercel Egress Firewall is currently described as a private beta; do not assume default-deny egress can be enforced for this project until availability and exact API support are confirmed: https://vercel.com/security/egress-firewall

### Candidate status after correction

| Candidate | Commercial/free-budget status | Next decision |
|---|---|---|
| Vercel Sandbox Hobby | **Not eligible** for commercial OnlyAiPro use under published Hobby terms. | Remove as a free commercial candidate. Reconsider only if a paid plan is explicitly approved and cost/security checks pass. |
| E2B Hobby | $100 one-time credit, then usage billing; published pricing does not itself establish the full contractual right for a multi-tenant commercial SaaS workload. | Terms and acceptable-use confirmation required before selection. No credit card or account setup. |
| Modal Starter | $30/month compute credit, but usage beyond included compute can incur charges. Pricing alone does not establish commercial SaaS eligibility or isolation/egress suitability. | Obtain terms and verify workload fit; no account or execution. |
| Cloudflare Containers | Requires Workers Paid ($5/month minimum) plus usage charges. | Technically aligned, but excluded by current free-budget rule unless separately approved. |
| Daytona Starter | Public pricing advertises free starter credits with card/email verification conditions; credits are not a zero-cost recurring production commitment. | Investigate terms, commercial use, security and post-credit cost before considering. No card or account setup. |

### Revised recommendation

There is currently **no provider verified as both commercially eligible and sustainably free** for OnlyAiPro's multi-tenant customer-code execution. Do not select Vercel Hobby or represent it as a viable commercial free tier. Keep the product on static concept previews and continue provider-neutral contract, security and cost-model work. Any paid option or card verification remains blocked pending explicit approval.

Sources checked 2027-01-02:
- Vercel Terms: https://vercel.com/legal/terms
- Vercel Sandbox startup guide: https://blog.vercel.com/kb/guide/startups-on-vercel-sandbox
- Vercel Egress Firewall: https://vercel.com/security/egress-firewall
- E2B billing: https://docs.e2b.dev/billing
- Modal pricing: https://modal.com/pricing
- Cloudflare Containers pricing: https://developers.cloudflare.com/containers/platform/pricing/
- Daytona pricing: https://www.daytona.com/pricing
