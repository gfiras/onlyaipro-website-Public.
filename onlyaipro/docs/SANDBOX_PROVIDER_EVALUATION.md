# OnlyAiPro sandbox provider evaluation — free-budget track

Reviewed: 2027-01-02  
Status: **desk research only**. No account was created, no provider was connected, no credentials were requested, and no usage was started.

## Decision context

OnlyAiPro's current approved budget is free. Customer-provided or generated code must never run inside the Next.js/Worker application process or receive database credentials, provider tokens, or unrestricted network access. A provider's free tier is not automatically a safe, sustainable, or commercially eligible production dependency.

The existing static concept preview remains the only permitted preview mode until a candidate passes both commercial eligibility and the security/lifecycle acceptance gate. No provider is selected or approved for customer use.

## Current candidate decision

| Candidate | Current finding | Decision under the free-budget constraint |
|---|---|---|
| Vercel Sandbox Hobby | Monthly quotas exist, but Vercel's published terms restrict Hobby to personal/non-commercial use; Sandbox startup guidance says commercial products need Pro or Enterprise. | **Excluded for commercial OnlyAiPro workloads.** Do not describe Hobby as a free commercial candidate. Paid plans require separate approval. |
| E2B Hobby | $100 one-time usage credit, then usage billing. Public pricing alone does not settle contractual eligibility for a multi-tenant commercial SaaS workload. | Conditional research candidate only; confirm terms, isolation, egress and post-credit cost before any separately approved proof. No card/account setup. |
| Modal Starter | $30/month compute credits are advertised; credits do not guarantee a secure, commercially eligible, sustainably free runtime. | Conditional research candidate only; confirm terms, usage billing, isolation and egress. No account or execution. |
| Cloudflare Sandbox / Containers | Requires Workers Paid (minimum $5/month) plus usage charges. | Excluded under the current free-budget constraint unless separately approved. |
| Daytona Starter | Free starter credits are not a recurring zero-cost production commitment; verification and post-credit charges require review. | Research only; no card/account setup. |

**Current conclusion:** no provider has been verified as both commercially eligible and sustainably free for multi-tenant customer-code execution by OnlyAiPro.

## Recommendation

1. Keep static concept previews as the active product behavior.
2. Continue provider-neutral lifecycle, persistent job-store, security and cost-model work without provider credentials or outbound provider calls.
3. If the user later approves a paid proof budget, compare E2B, Modal, Cloudflare and commercial Vercel plans using current written terms and a strict cost ceiling.
4. Do not enable customer handoff, runnable previews, or provider claims until the mandatory acceptance gate below is independently satisfied.
5. Never automatically fall back to a paid plan when a free quota is exhausted.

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

## Proposed architecture if a proof is separately authorized

1. Browser authenticates with OnlyAiPro; it never calls the sandbox provider directly.
2. A trusted server route verifies the Supabase user and proposal ownership, then creates a server-owned preview job in a disposable environment.
3. Provider credentials remain in server-side secrets only; never in client bundles, customer rows, logs or preview artifacts.
4. Use an official SDK/API pinned to a reviewed version; do not invent endpoint paths or rely on undocumented REST calls.
5. Use a fixed trusted template, short explicit timeout, strict resource/output caps, no customer credentials and no customer-supplied image or privileged runtime.
6. Demonstrate egress blocking adversarially; do not infer it from the existence of a firewall feature.
7. Persist only opaque provider IDs and server-generated evidence digests; redact tokens, source code and customer data from logs.
8. Use bounded leased cleanup and reconciliation; uncertain create/stop outcomes remain pending until provider state is checked.
9. Only independently verified provider-side evidence may satisfy the approval/handoff gate. A mock adapter can never generate acceptance evidence.

## Explicit non-actions

This evaluation did not create provider accounts, request credentials, add payment methods, activate paid services, deploy code, change DNS, change production databases, or publish a site.

## Sources checked 2027-01-02

- Vercel Terms: https://vercel.com/legal/terms
- Vercel Sandbox startup guide: https://blog.vercel.com/kb/guide/startups-on-vercel-sandbox
- Vercel Sandbox pricing: https://vercel.com/docs/sandbox/pricing
- Vercel Egress Firewall: https://vercel.com/security/egress-firewall
- E2B pricing and billing: https://e2b.dev/pricing ; https://docs.e2b.dev/billing
- Modal pricing: https://modal.com/pricing
- Cloudflare Containers pricing: https://developers.cloudflare.com/containers/platform/pricing/
- Daytona pricing: https://www.daytona.com/pricing

Pricing, terms, eligibility and feature availability can change. Recheck official terms immediately before any account creation or implementation decision.
