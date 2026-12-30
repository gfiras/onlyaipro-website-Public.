# OnlyAiPro roadmap

## Delivered in the release candidate
- Isolated release branch based on `main`; no MarginOS runtime or Supabase project changes.
- Dedicated Supabase catalog with 20 RLS-enabled tables, explicit public read-only privileges and indexed public foreign keys.
- 12 categories and 24 tasks translated into English, French and Arabic.
- 13 curated published tools with 39 localized descriptions, official evidence, category/task mappings, 41 verified pricing records and 16 official pricing sources.
- Search API with hard task eligibility, synonym matching, freshness and transparent relevance scoring.
- Localized category and tool pages, comparison, guides, About, Privacy, Terms, Editorial Policy, robots and sitemap.
- Private admin intake/review/publish flow with trusted app metadata role checks and server-only service-role use.
- Locked dependencies, CI, recommendation regression tests, Playwright route smoke tests and axe accessibility checks.

## Remaining before public launch
1. Confirm the administrator email and assign trusted Supabase `app_metadata.role=admin`.
2. Configure `SUPABASE_SERVICE_ROLE_KEY` as a server-side hosting secret.
3. Select hosting and domain. The Cloudflare account currently has no domain zone attached; a workers.dev address or another host/domain can be chosen.
4. Add the operator's legal name/contact details and obtain jurisdiction-specific legal review.
5. Complete broader browser end-to-end, responsive/mobile, keyboard and screen-reader QA.
6. Configure edge rate limits, monitoring, backups and a retention schedule if search persistence is enabled.
7. Run a production deployment smoke test.
8. Continue editorial catalog expansion and re-verify vendor prices/features at least every 90 days.

## Data quality rules
- Do not invent prices, ratings, integrations, language support or geographic availability.
- Show US list pricing with billing period, per-seat unit, annual equivalent and local price/tax caveats where applicable.
- Unknown data remains unknown.
- Paid placement must never influence organic recommendation scores.
- Every material claim needs an official source and checked date.
