# OnlyAiPro Discovery App

Standalone Next.js App Router application, isolated from the existing MarginOS product.

## Local setup
1. Install Node.js 22 or newer.
2. Copy `.env.example` to `.env.local`.
3. Set `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` from the dedicated OnlyAiPro Supabase project.
4. Run `npm ci` (uses the committed lockfile).
5. Run `npm run dev`.

## Validation
- `npm run lint` — ESLint.
- `npm run typecheck` — TypeScript validation.
- `npm run test` — recommendation scoring regression tests.
- `npm run test:e2e` — Playwright route smoke tests and axe accessibility check (requires a production build and Chromium).
- `npm audit` — dependency security audit.
- `npm run build` — production build.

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
- Create the first administrator account in Supabase Dashboard → Authentication → Users, then set its trusted **App Metadata** to `{"role":"admin"}`. Do not use User Metadata; it is user-editable and not trusted.
- Configure `SUPABASE_SERVICE_ROLE_KEY` as a server-only environment secret in the hosting provider. Never expose it to browser code or paste it into source control or chat.
- Admin submissions create unpublished drafts with source references and taxonomy links. Publication remains a separate review action.

## Not yet production-ready
- Secure admin identity and catalog management interface.
- Expanded editorially reviewed catalog and verified commercial/capability fields.
- Full API/RLS integration tests, browser E2E, mobile and accessibility QA.
- Scheduled retention cleanup.
- Production hosting, domain, DNS, monitoring, backups and deployment configuration.

Never place Supabase service-role keys in `NEXT_PUBLIC_*` variables or browser code. Do not deploy this branch into MarginOS or change the MarginOS Supabase project.
