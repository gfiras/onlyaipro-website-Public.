# OnlyAiPro two-account tenant-isolation acceptance

This acceptance suite must run only against a disposable, non-production OnlyAiPro staging app and Supabase project. It signs in as two synthetic test users and checks cross-account reads, API access, portfolio responses, and browser-side write denial.

## Safety requirements

- Never point these values at the production Supabase project or `https://onlyaipro.com`.
- Use a separate Supabase project/branch and a separate staging app deployment.
- Use synthetic records only; do not copy customer data into staging.
- Create two disposable Auth users, Account A and Account B.
- Seed Account A with one synthetic customer request, proposal, preview, and customer project. Record their UUIDs.
- Keep both passwords and the publishable key in the GitHub Environment secrets. Never commit them or paste them into chat.
- The workflow is test-only: it does not deploy, modify schemas, seed data, delete fixtures, or apply migrations.
- Apply and validate the current migrations on the isolated staging database before running the suite. Production migrations remain a separate, explicitly approved operation.

## GitHub configuration

Create/configure the GitHub Environment named `onlyaipro-staging`. Add these **Environment variables**:

| Variable | Purpose |
| --- | --- |
| `SUPABASE_TEST_URL` | Staging Supabase project URL |
| `SUPABASE_TEST_APP_URL` | HTTPS URL of the staging app |
| `SUPABASE_PRODUCTION_URL` | Production Supabase URL, used only for a fail-closed comparison |
| `SUPABASE_TEST_REQUEST_A_ID` | Synthetic Account A request UUID |
| `SUPABASE_TEST_PROPOSAL_A_ID` | Synthetic Account A proposal UUID |
| `SUPABASE_TEST_PREVIEW_A_ID` | Synthetic Account A preview UUID |
| `SUPABASE_TEST_PROJECT_A_ID` | Synthetic Account A project UUID |

Add these **Environment secrets**:

| Secret | Purpose |
| --- | --- |
| `SUPABASE_TEST_ANON_KEY` | Staging publishable/anon key |
| `SUPABASE_TEST_USER_A_EMAIL` | Disposable Account A email |
| `SUPABASE_TEST_USER_A_PASSWORD` | Disposable Account A password |
| `SUPABASE_TEST_USER_B_EMAIL` | Disposable Account B email |
| `SUPABASE_TEST_USER_B_PASSWORD` | Disposable Account B password |

The workflow validates that all values exist, all endpoints use HTTPS, the staging Supabase origin differs from the configured production origin, and the app URL is not the production domain. It then runs only `tests/tenant-isolation.integration.test.mjs`.

## Acceptance criteria

All seven integration tests must execute and pass (not skip):

1. Account A can read its own synthetic lifecycle records.
2. Account B cannot read Account A's request, proposal, preview, or project.
3. Account B cannot read Account A's proposal line items.
4. Account B receives 404 when requesting proposal generation for Account A's request.
5. Account B receives 404 when selecting Account A's proposal.
6. Account B's portfolio contains no Account A request or proposal identifiers.
7. Authenticated browser clients cannot insert, update, or delete lifecycle records.

A green run is evidence for the configured staging fixtures and code revision only. It is not proof of production configuration or a substitute for production change review.
