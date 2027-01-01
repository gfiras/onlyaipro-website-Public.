# OnlyAiPro implementation status

Last reviewed: 2027-01-01 (CI run #336; PR head `8154cb49`)

## Existing discovery foundation
- Dedicated Supabase project `onlyaipro` in Frankfurt, isolated from other projects.
- Public catalog tables have RLS enabled; the live security review also confirms the Solution Studio customer tables have owner-scoped SELECT policies.
- 12 categories and 24 tasks in English, French and Arabic.
- 13 published AI tools with localized descriptions, official evidence, task/category mappings and 41 pricing records.
- Next.js 15 / TypeScript application with discovery, comparison, localized content and private admin review.
- Discovery API uses hard eligibility filters, transparent scoring and evidence freshness.

## Strategic direction
OnlyAiPro is a solution-engineering platform, not a high-volume directory or a prompt/template shop. Its agent should clarify a customer's goal, propose multiple verified solutions, itemize costs and timelines, enable a pre-payment check-up, then preserve delivered solutions for upgrades. The catalog is supporting knowledge infrastructure.

## Implemented in branch `feat/solution-studio-foundation` / PR #14
- Updated architecture and roadmap to the solution-first customer journey.
- Added multilingual EN/FR/AR customer Solution Studio.
- Added authenticated customer intake API with ownership checks and server-side service-role writes.
- Added domain-specific clarification questions, including clinic workflow scoping without requesting patient records.
- Added private customer request records and an initial lifecycle schema for proposals, cost line items, previews, customer projects, verified solution blueprints, acceptance tests and internal service rates.
- Added a quote-readiness engine that refuses to create purchase-ready quotes unless a blueprint, integrations, recent acceptance tests, vendor prices, service fee and delivery range are verified.
- Added proposal-generation and selection API gates. A selected option creates a preview record; payment remains disabled until a real preview and acceptance tests exist.
- Added an authenticated customer portfolio endpoint and workspace history for saved proposals, vendor line items, preview states and delivered projects.
- Made proposal selection failure-safe: the pending preview is created first, and a failed proposal status update rolls that preview back.
- Hardened proposal lifecycle transitions: selected/completed requests cannot be repriced, and option selection uses conditional status updates to reject stale or competing selections and roll back the pending preview.
- Added a private verified-integration registry. A blueprint component must reference a recently tested integration with official documentation, test evidence and supported actions before the quote engine can consider it.
- Corrected quote readiness so OnlyAiPro's own verified service fee does not incorrectly require a third-party vendor URL; future-dated verification timestamps are rejected.
- Added unit coverage for internal service fees and future-dated evidence.
- Added unit and browser smoke coverage.
- Added a provider integration research shortlist for scheduling, CRM, messaging, transactional email, automation and payments. It is desk research only; no provider is marked verified or connected.
- No live model provider is configured. The current intake uses deterministic clarification questions; it is not yet an autonomous generative AI consultant.
- Migration 0011 was applied successfully to the dedicated Supabase project on 2026-12-31. The earlier empty catalog link table named `tool_integrations` was preserved as `catalog_tool_integrations_legacy`; no rows were lost.
- Migration 0012 adds a composite foreign key ensuring every proposal's `user_id` matches the owner of its customer request. It was applied to the dedicated Supabase project on 2027-01-01 after explicit user approval. The preflight found no null or duplicate request keys, no orphan proposals and no owner mismatches. Post-apply verification confirms both constraints exist and are validated.

## Latest live database audit (read-only, 2027-01-01)
- Project status is `ACTIVE_HEALTHY`, PostgreSQL 17.
- Migration history includes `customer_solution_lifecycle` (0011) and `proposal_request_owner_integrity` (0012, version `20270101125104`).
- All 10 Solution Studio customer/internal tables inspected have RLS enabled.
- Customer lifecycle tables have authenticated SELECT policies scoped to `auth.uid()`; proposal line-item reads are scoped through the owning proposal.
- The authenticated role has SELECT only on customer lifecycle tables; the internal integration registry, blueprints, blueprint tests and service-rate tables have no anon/authenticated table grants. `service_role` has server-side privileges.
- The live data counts are currently zero for customer requests, proposals, previews, projects, integration registry entries, solution blueprints and active verified service rates. This is a clean, empty starting point, not evidence of a completed customer journey.
- Before applying Migration 0012, the read-only preflight found no null or duplicate request keys, orphan proposals, or proposal/request owner mismatches. Post-apply checks confirm the new constraints are present and validated.
- Supabase security advisor reports one warning: leaked-password protection is disabled. No auth setting was changed during this audit.

## Latest security hardening
- Extended intake privacy screening to scan the title, description and business type together, not only the description.
- Added screening of clarification answer keys and values before saving them, closing a gap where sensitive content could be entered after the initial request.
- Added detection patterns for international phone numbers and labeled phone fields in English and Arabic. Added screening for common password/secret fields and GitHub/chat-provider token formats.
- Added a read-only two-account integration harness covering RLS visibility, proposal line-item isolation, cross-tenant proposal-generation/selection HTTP 404 responses, and portfolio response isolation. It remains unexecuted until disposable test accounts, synthetic fixture IDs and a non-production app URL are supplied.

## Verification status
- Latest CI run `53142425160` (run #302) on PR head `5c2bd33fa4e75bd3c7c33ab7e2afc90639d90270` completed successfully. All build-job steps passed, including lint, typecheck, unit tests, dependency audit, Next.js build, Cloudflare bundle validation, and Playwright E2E.
- Passed: npm ci, lint, typecheck, unit tests, dependency advisories, npm audit, Next.js build, Cloudflare Workers bundle, Wrangler package validation, Playwright Chromium setup and browser E2E.
- Unit tests reported 17 passed, 0 failed and 6 skipped. The skips include environment-dependent integration checks; they must not be represented as passed tenant-isolation tests. Playwright E2E reported 8 passed, including Arabic/French Solution Studio direction and the unauthenticated consent boundary.
- PR #14 remains open, not merged, and mergeable at the latest check. It contains 119 commits and 25 changed files.
- Proposal options cannot currently be generated because the verified solution blueprint library and OnlyAiPro service price book are intentionally empty. The engine returns `needs_research` rather than inventing costs or dates.

## Release and spending boundaries
- PR #14 is the solution-first product foundation. CI is green, but database-backed two-account acceptance and the remaining product gates are not complete.
- Migrations 0011 and 0012 are already applied; do not reapply either.
- Do not enable a paid AI provider, purchase vendor services, activate payment, sign contracts, merge PR #14, or deploy externally without separate explicit approval.
- Do not use real patient data in prototypes or previews.
- PR #13 affects production deployment ordering; merging it also requires explicit operator approval.

## Remaining hard blockers
- No verified, tested solution blueprints or OnlyAiPro internal service rates are seeded; the quote engine correctly returns `needs_research` rather than inventing an offer.
- The current 13-tool registry is mostly AI software. It is not yet a sufficiently broad SaaS/communications/booking/infrastructure catalog for real-world business systems.
- Existing published tool records have the `provider_kind` column (default `ai_tool`); classifications still need review before introducing non-AI providers.
- No sandbox execution runner, real integration credentials, payment gateway, or production orchestration has been activated.
- The customer portfolio API and UI are coded and their required lifecycle schema is present. Database-level proposal/request owner integrity is enforced by the applied composite foreign key; end-to-end two-account tenant-isolation testing remains to be completed.


## Latest follow-up verification (2027-01-01)
- Migration `proposal_request_owner_integrity` was applied after explicit approval. The migration ledger now includes version `20270101125104`.
- Post-apply verification confirms the validated unique constraint `customer_requests_id_user_id_key` on `(id, user_id)` and validated composite FK `solution_proposals_request_owner_fkey` on `(request_id, user_id)` referencing the matching customer request owner.
- The migration preflight found no null or duplicate request keys, orphan proposals, or proposal/request owner mismatches.
- CI run #302 is the latest green check for the current PR head, including the latest documentation commits.
- The AI provider request now rejects HTTP redirects to avoid forwarding configured credentials to a redirected destination; a unit test asserts this behavior.
- The Supabase security advisor still reports leaked-password protection disabled. This auth setting has not been changed.


## Current execution boundary and next acceptance work
- CI run #302 is green on the current PR head. This validates build/test automation only; it does not substitute for a live two-account tenant-isolation acceptance run.
- Supabase has no development branches. A Supabase branch quote was returned as USD 0.01344 per hour; no branch was created because a separate explicit acceptance of this recurring cost has not been received.
- Migration 0012 is applied and its unique/composite foreign-key constraints are validated. A deliberately mismatched-owner insert has not been attempted against the live database; validate this only in an isolated test database or rolled-back fixture transaction.
- The live Supabase auth advisor warning for leaked-password protection remains unresolved. Do not claim this setting is enabled.
- Current product blockers remain: no verified integrations, no verified solution blueprints, no approved OnlyAiPro service rates, no sandbox runner, no live model provider and no payment gateway. The quote engine must continue returning research-needed until those inputs are verified.
- Do not merge PR #14, merge PR #13, publish the Worker, change DNS, activate paid services or configure payment without separate explicit approval.


## Latest Supabase advisor review (2027-01-01)
- Security, performance and health advisor checks completed. The only security warning is leaked-password protection disabled.
- The advisor reports 12 RLS-enabled tables without policies. Read-only privilege inspection confirms the affected internal, audit and unused session/history tables have no `anon` or `authenticated` table privileges; their no-policy RLS posture is intentional deny-by-default, not public access.
- The performance advisor reports eight foreign keys without covering indexes, including the new proposal/request composite FK. No production index DDL was applied. Prepare and validate an index-only migration in a non-production database before any separately approved live application.

- Proposal generation now rejects repricing after a request has been selected or completed. Selection claims the proposal with a conditional status update before creating a preview, then conditionally transitions the owning request to selected; competing/stale selections are rejected and the pending preview is rolled back.


## Latest code validation (2027-01-01, CI #312)
- CI run `53163889847` passed on PR head `cdf40029e75dd0e3c44859b7cb43e9bae302ad3f`.
- Unit tests: 20 passed, 0 failed, 6 environment-dependent tests skipped. Playwright E2E: 8 passed.
- Lint, TypeScript, npm audit, Next.js build, Cloudflare Worker bundle build and Wrangler package validation passed.
- Proposal generation now checks the conditional transition to `proposed` and returns a conflict/error if the request changed concurrently or the transition failed.
- Requirements are editable only during intake/clarification; presented proposals lock requirements. Paid vendor prices must be explicit, finite and positive.
- This CI validates code/build behavior, not the still-pending two-account database acceptance or a real provider/preview workflow.

## Foreign-key index migration review (2027-01-01)
- Migration 0013 contains eight indexes corresponding to all eight current Supabase unindexed-FK findings.
- Read-only inspection confirmed the proposed index column order matches the live FK column order for all eight constraints.
- Migration 0013 has NOT been applied. No development branch exists; non-production performance validation remains pending and live DDL still requires separate explicit approval.

## Prepared foreign-key index remediation (2027-01-01)
- Added branch-only migration `0013_customer_solution_fk_indexes.sql` with eight indexes corresponding to the current Supabase advisor findings.
- A read-only check confirmed none of the eight proposed index names already exists in the hosted database.
- Migration 0013 has NOT been applied. It still requires validation in an isolated non-production database and separate explicit approval before any live DDL.

## Atomic lifecycle and resumable workspace update (2027-01-01)
- Proposal generation and persistence now use the branch-only PostgreSQL RPC `persist_solution_proposals`: the owning request is locked, lifecycle state and ownership are checked, proposal rows and cost line items are written together, and the request transitions to `proposed` in one transaction.
- Proposal selection now uses the branch-only PostgreSQL RPC `select_solution_proposal`: competing selections for one request are serialized; the selected proposal, pending preview record and request transition to `selected` commit atomically. The response explicitly keeps payment disabled.
- Migration `0014_atomic_solution_proposal_persistence.sql` defines these RPCs. It is branch-only and has NOT been applied to the hosted Supabase project. The updated API depends on these functions, so it must not be merged/deployed to the live app until the migration is separately reviewed, validated in a non-production Supabase environment, and explicitly approved for the hosted database.
- The customer workspace can reopen a saved request, restore its private requirements and saved proposal choices, and continue from its current lifecycle state. Portfolio reads remain scoped to the authenticated owner.
- CI now has a separate disposable PostgreSQL 17 job. It prepares Supabase-compatible roles/auth stubs, applies repository migrations 0001–0014, and executes synthetic SQL checks for atomic rollback, proposal/line-item persistence, lifecycle transitions, preview creation, payment gating, cross-owner RPC rejection, RPC grants and two-owner RLS visibility.
- Disposable database validation run #321 passed the atomic proposal/selection smoke suite. Run #322 passed the added two-owner RLS visibility assertions. Subsequent hardening added malformed-JSON validation and a named SQL block delimiter; the latest CI run on the current branch head is still being validated and must be checked before calling the latest code green.
- The ephemeral PostgreSQL tests do not replace full HTTP-level two-account tests against a non-production Supabase project. No Supabase development branch has been created.
- Migrations `0013_customer_solution_fk_indexes.sql` and `0014_atomic_solution_proposal_persistence.sql` remain unapplied to hosted Supabase. No hosted DDL, PR merge, production deployment, payment activation or paid provider configuration was performed.


## Latest verification checkpoint (2027-01-01, CI run #330)
- GitHub Actions run `53169653309` completed successfully on PR #14 head `7376f2e8b4d10444933b2e6d2ab29116d9a3f030`.
- Both jobs passed: the application build job (install, lint, typecheck, unit tests, dependency advisories, npm audit, Next.js build, Cloudflare Worker bundle, Wrangler validation and Playwright E2E) and the disposable PostgreSQL migration-smoke job.
- The disposable PostgreSQL job applied repository migrations 0001–0014 in order and passed the atomic proposal/selection SQL smoke tests, including malformed payload rejection, rollback, ownership checks, service-role RPC grants, payment-disabled behavior and two-owner RLS visibility.
- This is isolated CI evidence only. It does not apply migrations 0013/0014 to hosted Supabase and does not replace the pending HTTP-level two-account acceptance test against a non-production Supabase project.
- Hosted Supabase migration history currently ends at migration 0012 (version `20270101125104`). Migrations 0013 and 0014 remain unapplied and must not be applied to the hosted project without separate explicit approval.
- PR #14 remains open, not merged, and was reported mergeable at this checkpoint. No production deployment, payment activation, paid provider setup or purchase was performed.
- The current Supabase security issue check reports one warning: leaked-password protection is disabled. This is an Auth project setting; it was not changed during this work. Enable and verify it through the Supabase Auth security settings before production release.
- The live Solution Studio tables have no customer records, proposals, previews or projects yet. The blueprint library, verified integration registry and approved service price book are also empty, so quote generation must continue to refuse unsupported proposals.


## Latest bounded-input and provider-response hardening (2027-01-01)
- The intake POST handler now validates that the bounded JSON payload is an object before reading its fields. This resolves the TypeScript failure introduced when the intake route switched to the shared bounded-body parser.
- The shared JSON reader now accepts either a Request or Response body through its structural headers/body interface, so it can safely parse both inbound API payloads and external provider responses.
- External AI provider responses are now capped at 32 KiB and parsed with the same bounded UTF-8 JSON reader. Oversized, malformed or invalid UTF-8 provider responses fall back to deterministic guided intake.
- Added tests for valid and oversized Response bodies. Existing request tests continue to cover malformed JSON, invalid UTF-8, oversized streamed bodies and declared Content-Length.
- CI run #336 (53174380944) passed on PR head 8154cb492438a9dcb21a82d5086232b017ab912e: lint, TypeScript, unit tests, npm audit, Next.js build, Cloudflare Worker bundle, Wrangler validation, Playwright E2E, and disposable PostgreSQL migration/transaction smoke tests all passed.
- Hosted Supabase migration history currently ends at proposal_request_owner_integrity (migration 0012). Branch migrations 0013 (foreign-key indexes) and 0014 (atomic proposal persistence/selection RPCs) remain unapplied to hosted Supabase; CI validates them only against disposable PostgreSQL.
- The read-only tenant-isolation integration harness remains environment-gated and skipped until two disposable synthetic accounts, fixture IDs and a non-production app URL are supplied. Do not count this as a completed live HTTP tenant-isolation acceptance test.
- Supabase Auth still reports leaked-password protection disabled. No Auth configuration or billing change was made.
- PR #14 remains open and unmerged. No production deployment, DNS change, paid provider activation, payment activation or purchase was performed.