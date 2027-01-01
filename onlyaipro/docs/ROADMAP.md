# OnlyAiPro roadmap

## Product direction
OnlyAiPro sells ready-to-use solutions assembled from third-party tools—not a giant tool directory, prompts, templates, or claims that customers can earn money with AI. Its AI agent clarifies needs, proposes options, itemizes costs and timelines, enables a pre-payment preview/check-up, and preserves the delivered solution for future upgrades.

## Work completed in the discovery foundation
- Dedicated Supabase catalog and isolated project.
- 12 categories and 24 tasks in English, French and Arabic.
- 13 curated published tools, 39 localized descriptions, 29 evidence sources and 41 pricing records.
- Evidence-backed task discovery and transparent recommendation scoring.
- Localized tool pages, comparison, editorial policy and private admin review flow.
- CI, dependency audit, build, browser smoke and accessibility checks.

## Product build sequence
1. **Solution Studio foundation:** requirements intake, clarification, customer accounts, private request/proposal/project records.
2. **Solution Architect:** translate requests into requirements and acceptance criteria; match only verified tools and integrations; present multiple options.
3. **Quote engine:** separate one-time and recurring vendor costs from OnlyAiPro service fees; itemize assumptions, exclusions and confidence; no fabricated prices or delivery dates.
4. **Preview and check-up:** sandbox prototypes, test cases, preview links and clear limitations before payment.
5. **Customer approval and delivery:** explicit option selection and approval gates; payment provider only after commercial and regional validation.
6. **Customer workspace:** saved solution architecture, tool inventory, configuration references, test reports, delivery history and upgrades.
7. **Orchestration:** add vendor API integrations gradually, with least-privilege access, retries, audit trails and rollback.
8. **AI agent quality:** provider adapter, evaluation set, regression tests, prompt-injection defenses and human escalation for unsupported tasks.
9. **Commercial launch:** legal review, billing, customer support, monitoring, backups, rate limits and production QA.
10. **Global expansion:** catalog breadth, regional availability, currencies, languages and partnerships.

## Current release gates
- PR #13 affects production deployment ordering; merging it triggers a production deployment workflow and requires separate explicit operator approval.
- Migrations 0011 and 0012 are applied to the dedicated OnlyAiPro Supabase project; do not reapply them. Continue acceptance testing in an isolated environment.
- Do not configure a paid AI API, vendor subscriptions, payment provider, or external production deployment without explicit approval.
- Validate only verified third-party pricing and integration claims. If the catalog cannot support a requested solution, tell the customer and do not produce a purchase-ready quote.


## Current execution status (2027-01-01)
- PR #14 CI run #302 is green on the latest PR head; PR #14 remains open and unmerged.
- The Solution Studio schema and owner-integrity constraints are applied to the dedicated Supabase project.
- Remaining acceptance work: two-account isolation tests in a non-production environment, end-to-end browser-write/logout tests, one fully verified provider/integration/blueprint path, an approved service-rate entry, and a working synthetic-data preview runner.
- Supabase development-branch creation has a quoted recurring cost of USD 0.01344 per hour and is not authorized yet. Do not create it or any other billable resource without separate cost approval.
- Auth leaked-password protection remains a warning to review; no setting change has been made.


## Latest validation update (2027-01-01, CI #312)
- PR #14 CI #312 passed: 20 unit tests passed, 0 failed, 6 environment-dependent tests skipped; 8 Playwright E2E tests passed. Lint, typecheck, npm audit, Next.js build, Cloudflare Worker bundle and Wrangler validation passed.
- Requirements lock after proposals are presented; paid vendor prices must be explicit, finite and positive; proposal generation now verifies its final lifecycle transition.
- Migration 0013 has been prepared on the PR branch. A read-only inspection confirmed all eight proposed index column sequences match the corresponding live foreign keys. It is not applied.
- Non-production two-account tenant-isolation and preview/provider acceptance remain release gates. No development branch was created because its hourly cost requires separate approval.

## Atomic lifecycle and acceptance-test progress (2027-01-01)
- Proposal generation and customer option selection now have branch-only transaction RPCs, so the proposal/line-item write set and selected-proposal/preview/request transition each commit atomically.
- A disposable PostgreSQL 17 CI job applies the full repository migration sequence and exercises synthetic rollback, ownership, lifecycle, preview and RLS checks. Runs #321 and #322 passed the atomic RPC and two-owner RLS suites respectively; later input-validation hardening is under a fresh CI run.
- The workspace now supports reopening a saved request and restoring its private requirements and saved options.
- These checks improve code-level confidence but do not equal hosted Supabase acceptance. Full two-account HTTP acceptance still requires a non-production Supabase environment.
- Migrations 0013 and 0014 are branch-only and unapplied to the hosted project. Migration 0014 is required by the new proposal/selection API before it can be deployed. Obtain separate explicit approval before applying either migration to hosted Supabase.
- The release remains blocked by verified provider integrations, tested solution blueprints, approved service rates, a working synthetic-data preview runner, a live AI provider configuration, two-account non-production HTTP tests, and final production/legal/payment review.
