# OnlyAiPro solution operations runbook

## Purpose
This runbook governs how the internal team turns third-party products into a verified, customer-ready solution blueprint. A tool listing or a vendor pricing page alone is not enough to make a solution quote-ready.

## Verification gates

### 1. Provider record
- Add a provider to `public.tools` with the correct `provider_kind` (`ai_tool`, `saas`, `automation`, `communication`, `payment`, `infrastructure`, or `other`).
- Keep the provider unpublished until its identity, product scope, supported regions, terms, and official sources have been checked.
- Do not assume an AI product is an API or that a consumer subscription grants API/commercial usage rights.

### 2. Integration record
A `tool_integrations` row is eligible only when all are true:
- Official HTTPS documentation is recorded.
- The integration type and authentication method are identified.
- Supported actions are explicit and scoped to the minimum required permissions.
- A test has been performed in a sandbox or non-production account.
- A dated HTTPS test evidence URL is recorded.
- `status='verified'` and `last_tested_at` is no older than 90 days.

Never store credentials or tokens in this table. Store only secret-manager references in a separate approved system if one is introduced.

### 3. Solution blueprint
A blueprint may be marked `verified` only after:
- Its scope, exclusions, assumptions, country and language constraints are documented.
- Every component points to a published verified provider and a matching verified integration.
- Every component has an official source and a concrete integration method.
- All acceptance tests have passed, with dated evidence.
- The blueprint's `last_tested_at` is current (maximum 90 days).
- Delivery range is based on observed work, not a sales guess.

### 4. Commercial price book
- Vendor price rows must cite an official pricing source checked within 90 days.
- Currency and billing interval must be explicit.
- Distinguish monthly-equivalent cost from the actual annual charge.
- OnlyAiPro service rates remain inactive until an authorized operator approves the actual rate and its effective date.
- No rate or vendor cost may be inferred from affiliate links or a third-party blog.

## Quote readiness
The proposal API may present an option only when:
- Customer scope has been clarified.
- The matching blueprint is verified and recently tested.
- Every component and connector is verified and recently tested.
- Every vendor plan has a current official source.
- The OnlyAiPro setup rate is active and verified.
- The delivery range is complete.
- All costs share one currency and can be itemized.

If any condition is missing, return a research-needed response. Never fabricate a price, integration, or delivery date.

## Preview and customer approval
- Build previews using synthetic data only.
- Record preview URL, test report, limitations, expiry and acceptance checks.
- A selected option is not a payment authorization.
- Do not enable payment, buy vendor subscriptions, activate paid services, sign contracts, or publish to production without the required customer and operator approvals.
- For healthcare use cases, do not process patient data in the MVP. Obtain a separate compliance and data-processing review before any real health data is considered.

## Test-environment acceptance
- Use a dedicated non-production Supabase project and a non-production app deployment running the same commit.
- Create two disposable test users, A and B, and synthetic fixtures owned by A. Never use real customer data.
- Set the `SUPABASE_TEST_*` environment variables described in `tests/DATABASE_ACCEPTANCE.md` only in the isolated test runner; never commit them or expose them to the browser.
- Run `npm test` from `onlyaipro/app`. Confirm the tenant integration tests execute rather than skip; record the test summary and environment commit.
- Verify browser-write denial, account cleanup and logout/login behavior separately. The current automated harness is read-only and does not cover those checks.
- Do not mark tenant isolation accepted until the two-account test and the separate browser-write checks have evidence.

## Release sequence
1. Keep PR #14 unmerged while review and acceptance evidence are collected. Its latest code CI run #302 passed, including unit tests and browser E2E; the separate database-backed two-account acceptance remains unexecuted.
2. Migrations 0011 and 0012 are already applied to the dedicated Supabase project. Do not reapply them.
3. Migration 0012's unique constraint and composite owner foreign key are present and validated. Its preflight found no orphan proposals or owner mismatches. The negative mismatched-owner insert test remains unexecuted; run it only in a non-production database or a rolled-back transaction with explicit test controls.
4. Complete the two-account acceptance in a separate non-production environment.
5. Seed one provider/integration pair at a time with official evidence and a successful sandbox test.
6. Build and test one complete blueprint before enabling quote generation. Approve the OnlyAiPro service rate separately.
7. Test customer intake, option generation, selection, preview lifecycle and workspace isolation end to end.
8. Resolve the leaked-password-protection warning after reviewing the effect on sign-in/password-reset policy.
9. Obtain explicit approval before merging any change that triggers external production deployment.


## Current environment constraint
- Supabase reports no development branches. The quoted branch price is USD 0.01344 per hour. Do not create one until the user separately approves that recurring cost.
- Until a no-cost isolated test environment is available, keep the two-account integration harness unexecuted; never point it at the production app or production database.


## Latest code verification (2027-01-01, CI #308)
- CI `53163236318` passed: 20 unit tests passed, 0 failed, 6 environment-dependent tests skipped, and 8 Playwright E2E tests passed. Lint, typecheck, npm audit, Next.js build, Worker bundle build and Wrangler validation passed.
- Requirement updates are limited to intake/clarification; proposals presented to the customer lock the requirements to avoid quote drift.
- Paid vendor pricing rejects missing, blank, zero, negative and non-numeric amounts.
- The two-account database-backed acceptance remains unexecuted; do not infer tenant-isolation acceptance from browser E2E or unit tests.


## Prepared migration 0013 (not applied)
- `0013_customer_solution_fk_indexes.sql` adds eight indexes for the foreign keys currently reported by Supabase performance advisor.
- Read-only catalog inspection found no existing indexes with those names. This is not proof of migration performance or correctness; validate on non-production and compare advisor results/query plans first.
- Do not apply migration 0013 to the hosted database without separate explicit approval.
