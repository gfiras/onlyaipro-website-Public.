# OnlyAiPro database acceptance checklist

## Schema
- [ ] All tables are created only in a dedicated OnlyAiPro Supabase project.
- [ ] Every foreign key resolves and delete behavior is intentional.
- [ ] Prices use NUMERIC and ISO 4217 currency codes.
- [ ] Historical price observations remain after current plan updates.
- [ ] Tool/category/task translations enforce locale uniqueness.
- [ ] Language interface/input/output capabilities remain distinct.
- [ ] Geographic availability is evidence-backed and stateful.
- [ ] Every public-schema table has RLS enabled.

## Access control
- [ ] Anonymous role can read only published catalog content.
- [ ] Anonymous role cannot read draft tools, private sources, search sessions, or audit logs.
- [ ] Anonymous role cannot write catalog or pricing data.
- [ ] Admin writes require trusted server-side authorization.
- [ ] No service-role or secret key appears in browser bundles.

## Data quality
- [ ] Unconfirmed data is not rendered as verified.
- [ ] Each published tool has an official URL and reviewed description.
- [ ] Price changes create history observations.
- [ ] Review reminders identify stale verification timestamps.
- [ ] Duplicate tool slugs and localized slugs are rejected.

## Product journeys
- [ ] Search returns 3–5 eligible results when enough matches exist.
- [ ] Mandatory constraints are hard filters.
- [ ] Recommendations explain reasons and limitations.
- [ ] Comparison distinguishes unknown data from negative capability.
- [ ] Arabic pages render RTL; English/French pages render LTR.


## Solution Studio lifecycle (Migration 0011)
- [ ] Customer request, proposal, preview and project tables have RLS enabled.
- [ ] Authenticated SELECT policies scope requests/proposals/previews/projects to `auth.uid()`.
- [ ] Proposal line-item SELECT policy checks ownership through the parent proposal.
- [ ] Browser roles have no INSERT/UPDATE/DELETE privileges on customer lifecycle tables.
- [ ] Internal integration registry, blueprints, blueprint tests and service rates have no anon/authenticated grants.
- [ ] Service-role keys are used only by server routes and never exposed to browser code.
- [ ] Proposal, preview and project composite foreign keys preserve request/proposal/user ownership.
- [ ] The old catalog integration-link table is preserved as `catalog_tool_integrations_legacy`; confirm its row count before/after any future rename.

## Proposal ownership hardening (Migration 0012 — applied 2027-01-01)
- [x] Preflight confirmed no duplicate `(id,user_id)` request pairs.
- [x] Preflight confirmed no orphan proposals or proposal/request owner mismatches.
- [x] Applied after explicit user approval to the dedicated OnlyAiPro Supabase project.
- [x] Confirmed the old single-column proposal/request FK was replaced by `solution_proposals_request_owner_fkey`.
- [x] Confirmed `customer_requests_id_user_id_key` and `solution_proposals_request_owner_fkey` exist and are validated.
- [ ] Attempt a deliberately mismatched-owner insert in a non-production fixture or rolled-back transaction; expect a foreign-key violation.
- [ ] Insert a matching-owner proposal in the same isolated fixture and roll back. Do not create test rows in production.

## Two-account tenant-isolation acceptance
Use two disposable test accounts (A and B) and never real customer records:
1. Sign in as A and create a synthetic request with no personal or sensitive information.
2. Sign in as B and create a different synthetic request.
3. As A, request the portfolio; verify only A's request/proposals/previews/projects are returned.
4. As B, request the portfolio; verify only B's records are returned.
5. As B, submit A's request UUID to proposal generation; expect `404`.
6. As B, submit A's proposal UUID to selection; expect `404`.
7. Try direct authenticated REST SELECT for A's request/proposal/preview/project IDs using B's JWT; expect zero rows.
8. Try browser INSERT/UPDATE/DELETE on lifecycle tables; expect permission denied.
9. Repeat after logging out and signing in again to rule out stale client state.
10. Delete the disposable accounts and confirm their owned lifecycle rows cascade as intended.

Do not mark tenant isolation as fully verified until the above is executed against a non-production test environment or with disposable fixtures inside a transaction and evidence is retained.

## Automated read-only RLS check
The repository includes `app/tests/tenant-isolation.integration.test.mjs`. It signs in as two disposable test users and checks that Account A can read its own synthetic request, proposal, preview and project while Account B receives zero rows for those same IDs. It also checks that Account B cannot read Account A's proposal line items.

Run it from `onlyaipro/app` with these environment variables set in the shell (never commit them or put them in a browser bundle):
- `SUPABASE_TEST_URL`
- `SUPABASE_TEST_APP_URL` (the non-production OnlyAiPro app URL running the same branch)
- `SUPABASE_TEST_ANON_KEY`
- `SUPABASE_TEST_USER_A_EMAIL` and `SUPABASE_TEST_USER_A_PASSWORD`
- `SUPABASE_TEST_USER_B_EMAIL` and `SUPABASE_TEST_USER_B_PASSWORD`
- `SUPABASE_TEST_REQUEST_A_ID`
- `SUPABASE_TEST_PROPOSAL_A_ID`
- `SUPABASE_TEST_PREVIEW_A_ID`
- `SUPABASE_TEST_PROJECT_A_ID`

Then run `npm test`. The integration cases are skipped when any required variable is absent, so ordinary CI does not connect to a live database. The test is read-only and does not create or delete fixtures. Use only a dedicated non-production project and synthetic records. The harness also checks that Account B receives HTTP 404 when requesting options for Account A's request or selecting Account A's proposal, and that Account B's portfolio response contains neither Account A ID. These API checks require `SUPABASE_TEST_APP_URL` to point to a non-production app connected to the same dedicated test project. Passing this test is one part of acceptance; browser-write denial, account cleanup, and the negative/positive Migration 0012 constraint tests remain separate. Migration 0012 itself is already applied and structurally verified.


## Current execution status (2027-01-01, CI #312)
- PR #14 CI run #312 passed on head `cdf40029e75dd0e3c44859b7cb43e9bae302ad3f`. Unit tests: 20 passed, 0 failed, 6 environment-dependent tests skipped. Playwright E2E: 8 passed. Lint, typecheck, npm audit, Next.js build, Cloudflare Worker bundle and Wrangler validation passed.
- The six skipped unit/integration cases include environment-dependent database acceptance; passing CI does not establish live two-account isolation.
- A read-only catalog inspection confirmed the eight foreign-key column sequences match the proposed indexes in migration 0013: (proposal_id,request_id,user_id), request_id, tool_id, (integration_id,tool_id), tool_id, (proposal_id,request_id,user_id), request_id, and (request_id,user_id), respectively.
- Migration 0013 is branch-only and NOT applied to the hosted database. The project has no development branches. A prior branch quote was USD 0.01344 per hour; no branch was created.
- Do not run this harness against production. It remains skipped until a non-production project/app, disposable accounts and synthetic fixture IDs are available.
