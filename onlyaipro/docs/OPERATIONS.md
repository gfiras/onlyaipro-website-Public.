# OnlyAiPro operations and release checklist

## Environment separation
- Use a dedicated Supabase project for OnlyAiPro. Never apply these migrations to NEXORA MarginOS.
- Keep local, preview, and production credentials separate.
- Keep service-role keys only in server-side secret storage.
- Do not configure DNS, paid services, or production deployment as part of schema preparation.

## Migration order
1. 0001_catalog_foundation.sql
2. 0002_public_read_policies.sql
3. 0003_search_and_privileges.sql
4. Seed taxonomy with seed/001_categories.sql

## Before applying migrations
- Confirm the dedicated OnlyAiPro project and organization.
- Review project creation and recurring costs.
- Take a database backup if applying to a non-empty project.
- Inspect existing public tables and extensions.
- Apply to a disposable development database first.
- Run migration tests and RLS tests with anon, authenticated, and server-side admin contexts.

## Before public launch
- Confirm auth redirect and allowed origins if accounts are introduced.
- Configure scheduled cleanup for expired anonymous sessions.
- Configure backups and restore rehearsal.
- Add privacy policy, terms, contact, methodology, and source disclosure pages.
- Test Arabic RTL and English/French LTR.
- Verify real tool data from primary sources; seed only taxonomy, never fabricated vendor listings.
- Review affiliate disclosures. Organic rankings must not be influenced by affiliate revenue.
- Obtain separate approval before production deployment or paid service activation.

## Cloudflare Workers production deployment

The app uses the OpenNext Cloudflare adapter with a dedicated Worker named `onlyaipro`. It must not be deployed through the legacy `nexora-marginos` Pages project.

### GitHub Actions configuration

Set these repository Actions variables:
- `NEXT_PUBLIC_SUPABASE_URL`: the dedicated OnlyAiPro Supabase project URL.
- `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`: the dedicated project's publishable key.

Set these repository Actions secrets:
- `CLOUDFLARE_API_TOKEN`: a narrowly scoped token with Workers product **Admin** permission for the first deployment (it creates the Worker), plus **Workers Routes Write** scoped only to the `onlyaipro.com` zone to attach the Custom Domain. After the Worker is created, reduce the Workers product permission to **Editor** for subsequent deployments; retain zone-scoped Workers Routes Write only if the workflow may update the domain binding.
- `SUPABASE_SERVICE_ROLE_KEY`: the OnlyAiPro service-role secret. It is injected into the deployed Worker as a Worker secret after deployment and must never be exposed as a build variable or public variable.

The account ID and canonical site URL are configured in the deployment workflow. The workflow deploys only from `main`; it is intentionally not run by pull requests or release-candidate pushes. The Wrangler config attaches `onlyaipro.com` as a Custom Domain and Cloudflare provisions the DNS record and certificate during deployment.

### Local validation

- `npm run build:worker` builds the Next.js app for the Workers runtime.
- `npx wrangler deploy --dry-run` validates the generated Worker package without publishing it.
- `npm run deploy` publishes the Worker and attaches the configured Custom Domain; do not run it against production until launch approval is complete.

Never commit `.dev.vars`, API tokens, or service-role keys. Keep the service-role key server-only.
