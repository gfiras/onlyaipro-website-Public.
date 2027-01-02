# Sandbox-to-preview integration gate

Status: design-only integration gate. This document does not enable a provider, execute customer code, apply a hosted migration, or change production data.

## Verified schema facts

The preview/handoff branch defines `public.solution_previews` with:
- `id uuid primary key`
- `user_id uuid not null references auth.users(id)`
- `proposal_id` and `request_id`
- an owner-aware composite foreign key from `(proposal_id, request_id, user_id)` to `solution_proposals(id, request_id, user_id)`

The durable Sandbox job-store branch defines `public.sandbox_jobs` with:
- `tenant_id` referencing `auth.users(id)`
- nullable opaque `preview_id uuid`
- RLS owner filtering and no browser-side write grants

The current PR branches are separate. The job-store migration cannot safely reference `solution_previews` until the preview migrations and job-store migration are tested together in one integration branch.

## Required integration migration (proposed only)

After migrations 0019–0021 and 0022 are present in the same branch, add a forward-only migration (next sequence number after 0022) that:

1. Adds a unique key on `public.solution_previews(user_id, id)` (or an equivalent explicitly named unique constraint).
2. Adds a composite foreign key from `public.sandbox_jobs(tenant_id, preview_id)` to `public.solution_previews(user_id, id)`.
3. Uses `ON DELETE RESTRICT` initially. Preview deletion must not silently erase job lifecycle/evidence records; a later, explicitly designed archival/deletion workflow can replace this.
4. Keeps `preview_id` nullable for non-preview maintenance jobs, while PostgreSQL's MATCH SIMPLE behavior skips the composite FK when preview_id is NULL.
5. Does not weaken existing RLS, service-role-only mutation grants, or owner checks.

Do not add a single-column FK on `preview_id`: it would prove that a preview exists but would not prove that the job tenant owns it.

## Mandatory integration tests

Run against a disposable local PostgreSQL/Supabase instance with both feature migrations present:

- Same-tenant pair: tenant A job referencing tenant A preview is accepted.
- Cross-tenant mismatch: tenant A job referencing tenant B preview is rejected by the composite FK.
- Missing preview: non-null unknown preview UUID is rejected.
- Null preview: a maintenance job with null preview_id remains valid.
- Preview delete while job exists: rejected by RESTRICT.
- RLS read isolation: tenant A cannot select tenant B jobs.
- Browser write isolation: authenticated role cannot insert, update, or delete sandbox_jobs.
- Existing durable-job smoke and two-session SKIP LOCKED concurrency tests still pass.
- Existing PR #33 appointment, proposal, preview, and two-account isolation tests still pass.

## Merge and release gate

- Keep PR #33 and PRs #38–#40 as separate drafts until the combined integration branch passes.
- Rebase/compose only in a dedicated integration branch; do not merge feature PRs merely to make migrations line up.
- Do not run hosted migrations, deploy, enable Pages, alter DNS, provision a provider, or incur paid usage without separate explicit approval.
- A passing local integration test is not evidence of a production Sandbox runtime. Provider isolation, egress controls, resource quotas, artifact ownership, janitor operations, and signed evidence remain production blockers.
