# OnlyAiPro — NEXORA MarginOS

NEXORA MarginOS is a multilingual SaaS application in development for product-cost, pricing, and gross-margin management.

## Repository layout

- `index.html`: public brand landing page.
- `app.html`: browser application with Arabic, English, and French UI, Supabase Auth, cloud product CRUD, workspace selection, margin calculator, and CSV export.
- `supabase/migrations/0001_initial_schema.sql`: initial multi-tenant schema.
- `supabase/migrations/0002_harden_rls_and_api_access.sql`: private authorization helpers and RLS policy hardening.
- `supabase/migrations/0003_application_write_hardening.sql`: timestamp triggers and restricted update grants.
- `supabase/migrations/20261228210233_revoke_unauthenticated_table_access.sql`: revokes direct table privileges from the unauthenticated `anon` role.

## Supabase project

The development project has been created in the owner's Supabase organization in Frankfurt.

- Project ref: `kpkpuafulbixdaloiiwi`
- API URL: `https://kpkpuafulbixdaloiiwi.supabase.co`
- Browser app uses the publishable key only. Never place a `service_role` key or database password in browser code.
- Database tables: `profiles`, `workspaces`, `workspace_members`, `products`.
- RLS is enabled on every application table. Workspace membership and role checks are enforced in database policies.
- Direct table privileges are revoked from `anon`; authenticated access remains subject to RLS.
- Personal workspace creation is available through the authenticated `create_personal_workspace` RPC.

## Application behavior

- Email/password signup and sign-in through Supabase Auth.
- Profile upsert and personal workspace initialization after authentication.
- Cloud product listing, insert, update, delete, and search.
- Per-workspace currency setting (TND, EUR, USD).
- Unit cost = purchase + shipping + packaging + other costs.
- Gross profit per unit = sale price − unit cost.
- Gross margin = gross profit ÷ sale price × 100.
- Markup = gross profit ÷ unit cost × 100.
- Batch gross profit = gross profit per unit × quantity.
- CSV export of the current workspace's products.

Email confirmation behavior and redirect URLs must be checked against the final hosting domain before launch. The current UI has not yet been browser-tested end-to-end with a newly registered account.

## Security and launch limitations

- Do not expose a Supabase `service_role` key in client-side code.
- RLS is enabled and helper functions are kept in a non-exposed `private` schema.
- Anonymous direct table privileges are revoked; this does not make the static website itself private.
- The `create_personal_workspace` RPC is intentionally executable by authenticated users to initialize their workspace. Review its SECURITY DEFINER behavior during multi-user testing; do not remove its execution grant without replacing the workspace-creation flow.
- This repository branch is a development PR; it has not been merged to `main`.
- GitHub Pages must not be used to host the commercial SaaS application. See GitHub's official limits: https://docs.github.com/en/pages/getting-started-with-github-pages/github-pages-limits
- A production hosting provider and domain have not been connected. Auth redirect URLs and allowed origins must be configured once the final domain is selected.
- No AI provider/API key, subscriptions, billing, or live payment processing is enabled.
- No paid service was intentionally activated as part of this development work.

## Before production

1. Deploy to an appropriate commercial hosting provider and configure the domain.
2. Set Supabase Auth Site URL and allowed redirect URLs to the deployed domain.
3. Test email confirmation, sign-in, password recovery, and session expiry.
4. Run multi-user RLS isolation tests (including attempts to access another workspace).
5. Add invitation/member administration, audit logging, backups, and privacy/legal pages.
6. Add AI assistance only after choosing a provider and explicitly approving any costs; keep API credentials server-side.
7. Review payment provider terms and merchant eligibility before enabling live checkout.
