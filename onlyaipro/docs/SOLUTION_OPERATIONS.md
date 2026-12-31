# OnlyAiPro solution operations runbook

## Purpose
This runbook governs how the internal team turns third-party products into a verified, customer-ready solution blueprint. A tool listing or a vendor pricing page alone is not enough to make a solution quote-ready.

## Verification gates

### 1. Provider record
- Add a provider to `public.tools` with the correct `provider_kind` (`ai_tool`, `saas`, `automation`, `communication`, `payment`, `infrastructure`, or `other`).
- Keep the provider unpublished until its identity, product scope, supported regions, terms, and official sources have been checked.
- Do not assume an AI product is an API or that a consumer subscription grants API/commercial usage rights.

### 2. Integration record
A `tool_integrations` row is eligible only when all are true:
- Official HTTPS documentation is recorded.
- The integration type and authentication method are identified.
- Supported actions are explicit and scoped to the minimum required permissions.
- A test has been performed in a sandbox or non-production account.
- A dated HTTPS test evidence URL is recorded.
- `status='verified'` and `last_tested_at` is no older than 90 days.

Never store credentials or tokens in this table. Store only secret-manager references in a separate approved system if one is introduced.

### 3. Solution blueprint
A blueprint may be marked `verified` only after:
- Its scope, exclusions, assumptions, country and language constraints are documented.
- Every component points to a published verified provider and a matching verified integration.
- Every component has an official source and a concrete integration method.
- All acceptance tests have passed, with dated evidence.
- The blueprint's `last_tested_at` is current (maximum 90 days).
- Delivery range is based on observed work, not a sales guess.

### 4. Commercial price book
- Vendor price rows must cite an official pricing source checked within 90 days.
- Currency and billing interval must be explicit.
- Distinguish monthly-equivalent cost from the actual annual charge.
- OnlyAiPro service rates remain inactive until an authorized operator approves the actual rate and its effective date.
- No rate or vendor cost may be inferred from affiliate links or a third-party blog.

## Quote readiness
The proposal API may present an option only when:
- Customer scope has been clarified.
- The matching blueprint is verified and recently tested.
- Every component and connector is verified and recently tested.
- Every vendor plan has a current official source.
- The OnlyAiPro setup rate is active and verified.
- The delivery range is complete.
- All costs share one currency and can be itemized.

If any condition is missing, return a research-needed response. Never fabricate a price, integration, or delivery date.

## Preview and customer approval
- Build previews using synthetic data only.
- Record preview URL, test report, limitations, expiry and acceptance checks.
- A selected option is not a payment authorization.
- Do not enable payment, buy vendor subscriptions, activate paid services, sign contracts, or publish to production without the required customer and operator approvals.
- For healthcare use cases, do not process patient data in the MVP. Obtain a separate compliance and data-processing review before any real health data is considered.

## Release sequence
1. Review PR #14 and wait for the latest full CI run to pass.
2. Migration 0011 is applied to the dedicated Supabase project. Migration 0012 adds a composite proposal/request ownership constraint and must be explicitly approved before application.
3. Verify schema, RLS, grants and tenant isolation with two separate test accounts.
3. Verify table existence, RLS, grants and tenant isolation with two separate test accounts.
4. Seed one provider/integration pair at a time with official evidence.
5. Build and test one complete blueprint before enabling quote generation.
6. Test customer intake, option generation, selection, preview lifecycle and workspace isolation end to end.
7. Obtain explicit approval before merging any change that triggers external production deployment.
