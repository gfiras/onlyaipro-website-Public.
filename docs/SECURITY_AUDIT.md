# NEXORA MarginOS — Security Audit Snapshot

Audit date: 2026-12-28  
Supabase project: `kpkpuafulbixdaloiiwi`  
Application branch reviewed: `feature/nexora-saas-foundation`

## Verified database posture

- RLS is enabled on all four exposed application tables: `profiles`, `workspaces`, `workspace_members`, and `products`.
- The tables have owner/member-oriented policies rather than broad authenticated access.
- Product SELECT is restricted through `private.is_workspace_member(workspace_id)`.
- Product INSERT requires `created_by = auth.uid()` and an editor-capable workspace role.
- Product UPDATE and DELETE require an editor-capable workspace role.
- Workspace reads require membership; workspace updates require owner/admin.
- Membership reads require membership; membership writes require owner/admin.
- Profile read/insert/update policies scope rows to `auth.uid()`.
- The earlier privilege check reported no SELECT privilege for `anon` on these tables and SELECT privilege for `authenticated`, with RLS enabled.
- The current schema has non-negative cost checks and a positive sale-price check. The database currently permits `quantity = 0`, while the UI requires quantity of at least 1; align these in a reviewed migration before release.

## SECURITY DEFINER RPC review

`public.create_personal_workspace(text)` is SECURITY DEFINER and executable by `authenticated`. Its current body:
- rejects a null `auth.uid()`;
- uses an empty search_path;
- only looks up/creates a workspace for the current authenticated user;
- inserts the current user as owner;
- returns an existing owned workspace when one is already present.

This implementation is consistent with the app's onboarding flow, but the public-schema SECURITY DEFINER lint warning remains. Do not revoke EXECUTE or switch to SECURITY INVOKER without replacing the onboarding path and testing signup with fresh accounts. Consider moving the RPC to a non-exposed schema and calling it through a controlled wrapper in a future security change.

## Current Supabase Advisor findings

### Warning — leaked password protection disabled
Enable through Supabase Auth settings only after confirming the feature is available on the current plan and verifying signup/reset behavior. Documentation: https://supabase.com/docs/guides/auth/password-security#password-strength-and-leaked-password-protection

### Warning — authenticated SECURITY DEFINER function executable
See RPC review above. Documentation: https://supabase.com/docs/guides/database/database-linter?lint=0029_authenticated_security_definer_function_executable

### Informational — two unused indexes
Advisor reports `products_created_by_idx` and `workspaces_owner_idx` unused. Do not drop them based on a low-traffic snapshot; validate expected query patterns and production usage first.

## Remaining proof required before release

- Perform authenticated account-A/account-B direct object-ID read/update/delete tests using the normal publishable client and separate browser profiles.
- Verify no product, membership, workspace, or profile data can be read or changed across tenants.
- Complete password reset and email confirmation through the deployed app.
- Exercise restore from a backup and document recovery time/data loss expectations.
- Perform mobile, keyboard, and Arabic/French/English regression checks.
- Re-run Supabase Advisor after any approved remediation.

This audit is metadata and code review, not a penetration test. It does not claim that direct API isolation, browser recovery, or backup restoration has been demonstrated.


## Password-reset investigation (2026-12-28)

The user's reported reset test did not receive a message. Supabase Auth logs show a recovery request to `POST /recover` rejected with HTTP `429`, error code `over_email_send_rate_limit` / `email rate limit exceeded`. This is a confirmed provider-side send-rate limit, not evidence of a failed RLS policy or a malformed password-update operation. The same log entry shows the request originated from `http://localhost:3000`; this is a local development origin and must not be assumed to be the deployed Pages origin.

The app's reset handler was updated on the release-readiness branch to:
- direct the email link to the app's canonical `/app.html` path on the current origin;
- display a specific wait/retry message when Supabase returns HTTP 429;
- avoid claiming delivery merely because the API accepted a request.

Remaining configuration and verification:
- In Supabase Auth URL Configuration, set the production Site URL to the intended canonical app URL and allow-list the exact production `/app.html` URL; add local development URLs only for development.
- Wait for the provider rate-limit window to reset before a single controlled retry. Do not repeatedly click the reset action.
- If the built-in email sender remains too restrictive, configure a trusted custom SMTP provider only after choosing a free/approved option; no provider has been purchased or configured.
- Verify receipt, link redirect to the deployed app, `PASSWORD_RECOVERY` handling, and successful password update in a real browser. This has not yet been demonstrated.

## Tenant-isolation test interpretation

The user answered "no" to whether account B can see account A's products. That is a passing result for the specific list-visibility test. It does not prove direct-ID read/update/delete isolation; those separate API-level tests remain outstanding.


## Follow-up RLS verification (2026-12-29)

A database-side simulation ran as role `authenticated` with account B's JWT subject and attempted to access account A's existing product UUID. Results: cross-workspace SELECT returned 0 rows; UPDATE returned 0 rows; DELETE returned 0 rows. The transaction was rolled back. This supports the current product-table RLS isolation policy. It is not a full penetration test and does not cover every table, storage, or browser/API edge case.

The product owner also confirmed that password recovery works and that account B cannot see account A's product list. These are owner-reported browser results.
