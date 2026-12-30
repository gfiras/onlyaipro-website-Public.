# OnlyAiPro implementation status

Last verified: 2026-12-30

## Implemented
- Dedicated Supabase project `onlyaipro` in Frankfurt; isolated from MarginOS.
- Twenty public tables with RLS enabled, explicit public read-only privileges, and no anonymous catalog writes.
- Seven migrations applied: schema, public policies, search/privileges, integrity hardening, evidence/task taxonomy, foreign-key indexes, and reproducible initial catalog seed.
- Twelve categories / 36 translations and 24 tasks / 72 translations in English, French and Arabic.
- Thirteen published source-backed AI tool listings with 39 localized descriptions, official evidence links, category mappings and 33 task mappings.
- No invented prices, ratings, language support, integrations or geographic availability.
- Standalone Next.js 15 / TypeScript app, English/French/Arabic landing page, RTL support, category browsing, tool details, comparison, guides, About, Privacy, Terms and Editorial Policy pages.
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
- GitHub Actions run 109 passed install, lint, TypeScript, tests, npm audit and production build on the same app source. A new clean `npm ci` run is validating the isolated release branch and generated lockfile.

## Remaining launch gates
- Assign the first administrator's trusted `app_metadata.role=admin` after confirming the owner email.
- Add `SUPABASE_SERVICE_ROLE_KEY` as a server-only secret in the chosen hosting environment; never put it in browser code or chat.
- Complete browser end-to-end, accessibility and mobile QA.
- Add the operator's legal name, contact details and jurisdiction-specific legal review to the policy pages.
- Choose the hosting target and domain; configure environment variables, monitoring, backups, rate limits and retention scheduling.
- Run a deployed production smoke test before public launch.
- Expand the catalog through ongoing source-backed review; verify prices, supported languages, countries and integrations before displaying them.

## Isolation and release policy
The isolated release branch is `onlyaipro-release-candidate`, based on `main`. The former draft PR targeting the MarginOS development branch was closed and superseded. Do not merge or deploy until the launch gates above are complete.
