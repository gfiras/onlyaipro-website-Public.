# OnlyAiPro implementation status

Last verified: 2026-12-30

## Implemented
- Dedicated Supabase project `onlyaipro` in Frankfurt; isolated from MarginOS.
- Twenty public tables with RLS enabled, explicit public read-only privileges, and no anonymous catalog writes.
- Eleven migrations applied: schema, public policies, search/privileges, integrity hardening, evidence/task taxonomy, foreign-key indexes, and reproducible initial catalog seed.
- Twelve categories / 36 translations and 24 tasks / 72 translations in English, French and Arabic.
- Thirteen published source-backed AI tool listings with 39 localized descriptions, official evidence links, category mappings and task mappings.
- Forty-one verified pricing plan records (28 paid and 13 free/free-trial) across all 13 tools, backed by 16 official pricing sources. US list prices and annual billing equivalents are shown with regional/tax caveats; no ratings, language support, integrations or geographic availability are invented.
- Standalone Next.js 15 / TypeScript app, English/French/Arabic landing page, RTL support, localized category and tool detail pages (EN/FR/AR), comparison, guides, About, Privacy, Terms, Editorial Policy, robots.txt and dynamic sitemap.
- Discovery API uses a shared, tested task-fit helper, task synonyms, hard eligibility filters, transparent weighted scoring and 90-day evidence freshness.
- Private admin workspace with Supabase Auth and trusted `app_metadata.role=admin` checks; service-role operations stay server-side. Admin submissions create drafts and a separate reviewed publish action checks complete EN/FR/AR content, dated official evidence and taxonomy links.
- Five recommendation regression tests and Playwright browser smoke/accessibility tests for primary routes and homepage contrast.
- CI generates and commits `package-lock.json`, then uses `npm ci`, ESLint, TypeScript, tests, blocking npm audit and production build.

## Verified
- Supabase project status is healthy.
- Database contains 13 published tools; all have EN/FR/AR translations, official evidence, a category and at least one task mapping.
- All 20 public tables have RLS enabled.
- Anonymous role can read published tools/evidence; cannot insert/update tools or read/write private search sessions.
- Zero remaining unindexed foreign keys in the public schema.
- Supabase critical and warning issue checks are clean. Info-only notes are intentional: six private operational tables have RLS but no public policies/privileges; 22 indexes are currently unused on a new, low-volume catalog, including indexes retained for foreign-key integrity.
- Dependency audit returned zero vulnerabilities after the PostCSS override.
- GitHub Actions run 169 passed end-to-end: generated/committed lockfile, clean `npm ci`, ESLint, TypeScript, five recommendation tests, blocking npm audit (zero advisories), production build, Chromium install, Playwright route smoke tests, Arabic RTL test, and axe critical/serious accessibility checks.

## Remaining launch gates
- First administrator `gfiras.ai@gmail.com` is confirmed and has trusted `app_metadata.role=admin`.
- `onlyaipro.com` is registered in Cloudflare Registrar (active; auto-renew enabled; expiry 2027-12-30).
- Added the OpenNext Cloudflare adapter, Wrangler config, apex custom-domain binding, static asset cache headers and a main-branch-only production deployment workflow. These changes are pending CI validation; production is not deployed.
- Add `SUPABASE_SERVICE_ROLE_KEY` as a server-only secret in the chosen hosting environment; never put it in browser code or chat.
- Complete browser end-to-end, accessibility and mobile QA.
- Add the operator's legal name, contact details and jurisdiction-specific legal review to the policy pages.
- Configure GitHub Actions variables/secrets for Cloudflare Workers deployment, then merge and run the production workflow after final QA.
- Configure monitoring, backups, rate limits and retention scheduling before opening the service broadly.
- Run a deployed production smoke test before public launch.
- Expand the catalog through ongoing source-backed review; verify prices, supported languages, countries and integrations before displaying them.

## Isolation and release policy
The isolated release branch is `onlyaipro-release-candidate`, based on `main`. The former draft PR targeting the MarginOS development branch was closed and superseded. Do not merge or deploy until the launch gates above are complete.
