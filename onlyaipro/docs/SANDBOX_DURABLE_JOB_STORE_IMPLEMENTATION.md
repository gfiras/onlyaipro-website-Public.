# Durable sandbox job store — implementation status

Status: **branch-only migration and disposable SQL tests added; not deployed**.

## What this change provides

- A tenant-owned `sandbox_jobs` ledger with a foreign key to `auth.users`.
- Row-level security for customer reads, with ownership derived from `auth.uid()`.
- No browser INSERT, UPDATE or DELETE grants.
- Unique tenant/operation/idempotency keys and provider external-ID uniqueness.
- Bounded TTL, attempt count, retry scheduling, lease and digest fields.
- Atomic bounded cleanup claims using `FOR UPDATE SKIP LOCKED`.
- A lease-token-checked outcome RPC that rejects stale/expired tokens and null or unsupported outcomes.
- Retry scheduling and terminal failure after the bounded attempt cap.
- Short allowlisted failure codes only; no raw provider payloads or secrets.

## Deliberate limits

- The migration is independent of the preview tables in PR #33. `preview_id` is an opaque UUID until the preview/handoff migration is integrated and an owner-aware composite foreign key can be added safely.
- No scheduler, provider SDK, provider credentials, network calls, customer source execution, artifact storage or real preview is introduced.
- The `unconfigured` provider key is a placeholder, not an available provider.
- The janitor claim RPC only claims cleanup work already marked `running` or `stopping` and past expiry. A future worker must verify the provider outcome before writing a terminal result.
- The local SQL smoke test validates single-database lease exclusion and stale-token rejection. A true two-session concurrency test is still required before production readiness.

## Next acceptance gates

1. Run the migration and smoke test on disposable local PostgreSQL/Supabase only.
2. Add a two-session concurrent claim test proving `SKIP LOCKED` behavior.
3. Add RLS tests with two real local Auth identities and direct API access.
4. Review function grants, security-definer search paths, indexes and retry semantics.
5. Integrate the preview foreign key only after PR #33's schema is reconciled.
6. Keep the feature disabled and do not apply this migration to hosted production without separate approval.
