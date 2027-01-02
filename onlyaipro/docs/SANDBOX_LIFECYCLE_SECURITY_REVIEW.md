# Sandbox lifecycle security review — PR #38

Reviewed: 2027-01-02
Scope: provider-neutral lifecycle contract and in-memory test adapter only.
Disposition: **acceptable as isolated test scaffolding; not production-ready**.

## Verified CI evidence

For head `e818394993e8464e8e66d6e0cce1632cd299e847`:

- App CI run `53219107095`: succeeded. Lint, typecheck, unit tests, npm audit at moderate threshold, Next build, Cloudflare Workers bundle, Wrangler package validation, and Playwright E2E all completed successfully.
- Disposable PostgreSQL migration smoke tests succeeded.
- Local-only Supabase two-account Auth/API/RLS acceptance run `53219107108`: succeeded, including local users, synthetic fixtures, local app build/start, two-account tenant-isolation suite, and cleanup.
- No production database was touched and no deployment was performed.

## Review findings

### 1. Tenant ownership boundary — acceptable as a contract, incomplete as an implementation

The interface documents owner-scoped operations and the fake adapter hides cross-owner jobs. However, the interface accepts an `ownerId` argument, so a future HTTP route must derive that value from the verified server-side session, never from request JSON, URL parameters, or client state. A persistent adapter must include tenant ownership in the database query itself and rely on database RLS as defense in depth.

### 2. Expiry worker contract — production blocker

The current `expireDue(now?)` method has no batch-size, lease, claim token, or concurrency contract. The operations document correctly requires bounded janitor batches and atomic/leased claims, but the interface does not yet encode those requirements. Do not connect this method to a production scheduler until a separate design adds bounded claiming, lease expiry, idempotent provider cleanup, and reconciliation of orphaned provider resources.

### 3. Mock state must never be treated as provider evidence

The in-memory adapter creates jobs in `running` state for deterministic tests even though no process or sandbox exists. This is acceptable only because the adapter is explicitly test-only. Production registration must be impossible by default, and only provider-side verified state may ever create acceptance evidence. The mock must never be wired to the approval RPC or customer handoff.

### 4. Lifecycle and retry semantics — partial coverage only

Tests cover bounded TTL, idempotency conflicts, tenant isolation, terminal operations, expiry boundary and bounded retry decisions. They do not yet prove persistent-store race safety, concurrent janitor behavior, crash-after-create recovery, webhook authenticity, provider status reconciliation, artifact access control, or deletion confirmation. These remain acceptance tests for a real adapter.

### 5. Resource and network isolation — not implemented here

No CPU, memory, disk, output, concurrency, process, image provenance, network egress, metadata endpoint or SSRF controls are implemented by this PR. These must be enforced at a selected provider boundary and adversarially tested before any untrusted/customer code runs.

## Required before production use

- A persistent, RLS-protected job store with server-derived tenant identity.
- Bounded janitor claims with leases and concurrency-safe cleanup.
- Real provider adapter with pinned SDK/API and explicit timeouts.
- Deny-by-default egress demonstrated against metadata, private, loopback and link-local targets.
- Hard runtime/resource/output/concurrency limits.
- Provider-side status verification, artifact ownership checks, deletion confirmation and orphan reconciliation.
- Signed/immutable acceptance evidence bound to tenant, job, preview, template digest, policy version and expiry.
- Tests for races, crashes, unknown outcomes, cross-tenant artifact retrieval, malicious workloads, SSRF, webhook forgery and evidence replay.
- Legal/terms review for commercial SaaS use, data processing, retention and subprocessors.

## Final disposition

PR #38 is a sound provider-neutral foundation with passing automated checks, but it is **not a production sandbox runtime**. Keep it Draft/unmerged until the remaining review and integration plan are complete. No provider credentials, paid activation, customer-code execution, production migration, or deployment is authorized by this review.
