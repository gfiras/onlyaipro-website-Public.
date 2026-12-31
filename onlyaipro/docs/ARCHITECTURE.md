# OnlyAiPro — Solution Engineering Architecture

## Product promise
OnlyAiPro does not compete by listing the largest number of AI tools, selling prompts/templates, or promising customers they will make money with AI. The platform sells transparent, ready-to-use solutions assembled from suitable third-party tools.

The customer describes an outcome. The OnlyAiPro AI solution agent clarifies requirements, proposes multiple solution options, identifies the tools and services in each option, explains trade-offs and limitations, estimates delivery time and itemized cost, and offers a preview/check-up before payment. The customer chooses; the platform does not force one option.

## Customer journey
1. Intake: understand the business, desired outcome, constraints, country, language, budget and required integrations.
2. Clarification: ask only the questions needed to define scope and acceptance criteria.
3. Solution design: propose starter, balanced and advanced options only when supported by verified tools/capabilities.
4. Transparent quote: itemize third-party subscriptions, one-time setup, integration, support and recurring costs. Distinguish verified prices from estimates; never invent a total.
5. Preview/check-up: provide a sandbox or demonstrable prototype and a test report before payment. Do not use real sensitive customer data in previews.
6. Customer decision: explicit selection and approval before any purchase, paid activation, contract or external publication.
7. Delivery: orchestrate only integrations and actions supported by documented APIs and granted permissions; test acceptance criteria.
8. Workspace: register the delivered solution, its architecture, tool versions, costs, credentials references (never raw secrets), test reports and change history in the customer's account.
9. Growth: allow maintenance, expansion and upgrades using the saved solution record.

## Agent responsibilities
- Consultant: clarify the request and derive acceptance criteria.
- Solution architect: map requirements to verified tools, APIs, dependencies and fallback options.
- Commercial estimator: produce itemized one-time and recurring costs, assumptions, exclusions and delivery ranges.
- Orchestrator: prepare and run permitted integration steps with least privilege and explicit approval gates.
- QA agent: run repeatable checks and report pass/fail evidence.
- Workspace memory: preserve each customer's solution state with strict tenant isolation.

The agent may operate autonomously only within granted permissions and verified integrations. It must request customer approval for purchases, account authorization, sensitive-data access, production deployment, contracts and other consequential actions. If the catalog lacks a verified tool or integration, the agent must say so and withhold a purchase-ready quote.

## MVP and no-capital policy
Begin with a no-purchase MVP: structured intake, requirements clarification, evidence-backed tool matching, draft solution options, quote breakdowns, and a safe preview checklist. Use free tiers and local/mock test environments within their published limits. No paid model API, vendor subscription, paid activation, or production deployment is enabled without the operator's explicit approval. A provider adapter may be implemented, but live model calls require an approved provider and configured secret.

## Stack
- Next.js App Router and TypeScript
- Supabase Auth and PostgreSQL
- Cloudflare hosting, pending explicit production-release approval
- Provider-neutral model adapter; never expose provider secrets to the browser
- Catalog evidence and recommendation engine as the verified knowledge base

## Locales
English (en), French (fr), Arabic (ar), including RTL layouts.

## Data quality and commercial integrity
- Evidence states: verified, needs_review, unconfirmed, unsupported.
- Every material vendor capability and price must cite an official source and checked date.
- Separate third-party subscription charges from OnlyAiPro implementation fees.
- Never let affiliate or paid-placement revenue influence solution fit.
- A draft estimate is not a guaranteed quote. Quote readiness requires verified scope, current prices, integration feasibility and acceptance criteria.

## Privacy and security
- RLS on every table in exposed schemas.
- Customer-owned records are scoped by auth.uid(); no cross-customer access.
- Never store raw passwords, API secrets, payment-card data, or unnecessary sensitive prompts.
- Do not use real patient/customer records in demos. Healthcare deployments require a compliance and data-processing review before handling personal health information.
- Never expose service_role or model-provider keys to browser code.
- Admin authorization uses trusted server-side app_metadata, never user-editable metadata.

## Deployment boundary
Code and migrations may be prepared and tested in branches. Do not apply production migrations, merge release-triggering changes, enable paid services, change DNS, or deploy externally without the user's explicit approval.
