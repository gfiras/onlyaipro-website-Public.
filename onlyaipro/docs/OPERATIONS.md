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
