# OnlyAiPro Discovery App

Standalone Next.js App Router application, isolated from the existing MarginOS product.

## Local setup
1. Install Node.js 22 or newer.
2. Copy `.env.example` to `.env.local`.
3. Set `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` from the dedicated OnlyAiPro Supabase project.
4. Set `NEXT_PUBLIC_SITE_URL` to `http://localhost:3000` for local development.
5. Run `npm ci` and then `npm run dev`.

## Validation
- `npm run lint` — ESLint.
- `npm run typecheck` — TypeScript validation.
- `npm run test` — recommendation scoring regression tests.
- `npm run test:e2e` — Playwright route smoke tests and axe accessibility check (requires a production build and Chromium).
- `npm audit` — dependency security audit.
- `npm run build` — standard Next.js production build.
- `npm run build:worker` — OpenNext Cloudflare Worker build.
- `npx wrangler deploy --dry-run` — validate the generated Worker bundle without publishing.

## Implemented MVP
- English, French and Arabic discovery landing page with RTL handling.
- Twelve live categories and localized taxonomy.
- Thirteen published AI tool listings with English/French/Arabic profile copy, official evidence, 41 verified free/paid plan records and 16 official pricing sources.
- Task-oriented discovery API with hard task eligibility, transparent relevance scoring and evidence freshness.
- Tool detail, category, comparison, guides and about pages.
- Public browser access uses only the Supabase publishable key.
- Database has RLS enabled on all public tables and denies client-side catalog writes.

## Data quality
US list pricing is displayed with billing period, per-seat units, annual equivalents and regional/tax caveats. Prices and plans can vary by country and change over time. Language capabilities, geographic availability, integrations and ratings remain unpopulated until independently verified. Unknown values remain unknown; do not invent commercial claims or publish unsourced records.

## Admin access
- Visit `/admin` and sign in with an existing Supabase Auth account.
- The initial owner account is provisioned with trusted **App Metadata** `{"role":"admin"}`. Additional administrators must be assigned this role through a trusted server-side process, never User Metadata.
- Configure `SUPABASE_SERVICE_ROLE_KEY` as a server-only environment secret in the hosting provider. Never expose it to browser code or paste it into source control or chat.
- Admin submissions create unpublished drafts with source references and taxonomy links. Publication remains a separate review action.

## Launch gates still open
- Broader manual mobile, keyboard and screen-reader QA.
- Operator legal/contact details and jurisdiction-specific legal review.
- Configure GitHub Actions variables `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`, plus secrets `CLOUDFLARE_API_TOKEN` and `SUPABASE_SERVICE_ROLE_KEY`.
- Merge the standalone release PR after review, then run the main-branch-only production deployment workflow.
- Verify the deployed domain, TLS, admin login, monitoring, backups, rate limits and retention scheduling before broad public promotion.

Never place Supabase service-role keys in `NEXT_PUBLIC_*` variables or browser code. The production deployment workflow targets only the dedicated `onlyaipro` Worker and the `onlyaipro.com` custom domain. Do not deploy this app into MarginOS or change the MarginOS Supabase project.
