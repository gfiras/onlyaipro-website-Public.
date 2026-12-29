# NEXORA MarginOS — Release Readiness

This checklist separates verified behavior from work that still requires a real browser session or an explicit product decision. Do not mark a manual check complete from static inspection alone.

## Current baseline

- [x] Account signup and sign-in were reported successful by the product owner.
- [x] A product was created and saved successfully by the product owner.
- [x] Product cost, gross profit, and margin calculations were reported correct by the product owner.
- [x] A second account showed an empty product list while the first account had a product.
- [x] Static application checks passed on the baseline commit.
- [x] Direct cross-workspace product UUID read/update/delete was simulated under the `authenticated` database role with account B's subject; all three operations affected zero rows. This is a database-role/RLS verification, not a browser-session penetration test.
- [x] The product owner subsequently confirmed that password recovery works. This is a user-reported end-to-end result.
- [ ] Mobile browser compatibility has not yet been verified across devices.
- [ ] Backup and restore have not yet been rehearsed.
- [ ] Production domain, legal terms, support process, and commercial pricing are not finalized.

## Security verification

Use two independently authenticated test accounts in separate browser profiles. Never exchange passwords, access tokens, cookies, or session URLs.

1. Create a uniquely named canary product in account A.
2. Confirm account B cannot list or search for that product.
3. From account A's own authenticated browser session, record only the product UUID (not any session data).
4. In account B's authenticated session, issue read, update, and delete requests against that UUID through the normal Supabase client.
5. Expected result: read returns no row; update and delete affect zero rows; no data changes.
6. Recheck account A still owns the unchanged canary product.
7. Repeat for workspace membership and profile records where applicable.

Do not run these tests using the service-role key. Do not disable RLS to make a test pass.

## Read-only database audit

Run in the Supabase SQL editor with an administrative read-only session. These queries inspect policy metadata; they do not simulate an authenticated user's JWT and are not a substitute for the two-session test.

```sql
select
  c.relname as table_name,
  c.relrowsecurity as rls_enabled,
  c.relforcerowsecurity as force_rls
from pg_class c
join pg_namespace n on n.oid = c.relnamespace
where n.nspname = 'public'
  and c.relkind = 'r'
  and c.relname in ('profiles', 'workspaces', 'workspace_members', 'products')
order by c.relname;

select
  tablename, policyname, cmd, roles, qual, with_check
from pg_policies
where schemaname = 'public'
  and tablename in ('profiles', 'workspaces', 'workspace_members', 'products')
order by tablename, policyname;

select
  routine_schema, routine_name, grantee, privilege_type
from information_schema.routine_privileges
where routine_schema = 'public'
  and routine_name = 'create_personal_workspace'
order by grantee, privilege_type;
```

## Authentication and recovery

- [ ] Confirm the production Site URL and exact redirect allow-list entries.
- [ ] Complete signup, email confirmation, sign-in, sign-out, and password reset in a real browser.
- [ ] Confirm recovery links return to the intended app origin and do not expose tokens in shared URLs or logs.
- [ ] Review Supabase leaked-password protection availability and plan limits; enable only after confirming the setting and any plan implications.
- [ ] Review the SECURITY DEFINER workspace-creation RPC before changing its grants or execution mode. It is part of onboarding; do not revoke it blindly.

## Product and UX checks

- [ ] Test add, edit, delete, search, CSV export, and CSV formula-injection protection in current release candidate.
- [ ] Verify numeric validation for negative, empty, very large, and fractional values.
- [ ] Verify mixed-currency reporting remains clearly separated and never sums unlike currencies.
- [ ] Verify RTL Arabic, French, and English layouts on narrow and wide viewports.
- [ ] Check keyboard navigation, visible focus, labels, and status/error messages.

## Operations and launch

- [ ] Confirm database backup/restore options available on the selected Supabase plan and rehearse recovery.
- [ ] Define retention, support, privacy, and incident-response procedures.
- [ ] Decide custom domain and DNS only after explicit approval.
- [ ] Decide pricing, billing provider, and tax handling only after explicit approval.
- [ ] Run final smoke tests against the exact release candidate.
- [ ] Obtain explicit approval before merging, enabling automatic deployments, or publishing a new production deployment.

## Release gate

A release is not ready until all security checks that require authenticated sessions have been executed, recovery and restore have been rehearsed, known warnings have an accepted mitigation, and the owner has approved the release candidate.


## Follow-up verification (2026-12-29)

- Owner confirmed both password recovery and second-account product-list isolation are now working.
- A database-side RLS simulation used the second account's authenticated subject against the first account's product UUID. The observed row counts were: SELECT = 0, UPDATE = 0, DELETE = 0. The attempted writes were wrapped in a transaction and rolled back.
- Regression checks were added for explicit product currency selection/preservation, positive integer quantities, and duplicate session-entry protection. The CI workflow has not yet reported a run for the latest commits; do not claim these new checks passed until CI executes them.
