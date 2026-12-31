# OnlyAiPro roadmap

## Product direction
OnlyAiPro sells ready-to-use solutions assembled from third-party tools—not a giant tool directory, prompts, templates, or claims that customers can earn money with AI. Its AI agent clarifies needs, proposes options, itemizes costs and timelines, enables a pre-payment preview/check-up, and preserves the delivered solution for future upgrades.

## Work completed in the discovery foundation
- Dedicated Supabase catalog and isolated project.
- 12 categories and 24 tasks in English, French and Arabic.
- 13 curated published tools, 39 localized descriptions, 29 evidence sources and 41 pricing records.
- Evidence-backed task discovery and transparent recommendation scoring.
- Localized tool pages, comparison, editorial policy and private admin review flow.
- CI, dependency audit, build, browser smoke and accessibility checks.

## Product build sequence
1. **Solution Studio foundation:** requirements intake, clarification, customer accounts, private request/proposal/project records.
2. **Solution Architect:** translate requests into requirements and acceptance criteria; match only verified tools and integrations; present multiple options.
3. **Quote engine:** separate one-time and recurring vendor costs from OnlyAiPro service fees; itemize assumptions, exclusions and confidence; no fabricated prices or delivery dates.
4. **Preview and check-up:** sandbox prototypes, test cases, preview links and clear limitations before payment.
5. **Customer approval and delivery:** explicit option selection and approval gates; payment provider only after commercial and regional validation.
6. **Customer workspace:** saved solution architecture, tool inventory, configuration references, test reports, delivery history and upgrades.
7. **Orchestration:** add vendor API integrations gradually, with least-privilege access, retries, audit trails and rollback.
8. **AI agent quality:** provider adapter, evaluation set, regression tests, prompt-injection defenses and human escalation for unsupported tasks.
9. **Commercial launch:** legal review, billing, customer support, monitoring, backups, rate limits and production QA.
10. **Global expansion:** catalog breadth, regional availability, currencies, languages and partnerships.

## Current release gates
- PR #13 fixes production deploy ordering; its CI is green, but merging it triggers the production deployment workflow and requires explicit operator approval.
- Do not apply migration 0011 to production until its RLS and ownership model has been reviewed and approved.
- Do not configure a paid AI API, vendor subscriptions, payment provider, or external production deployment without explicit approval.
- Validate only verified third-party pricing and integration claims. If the catalog cannot support a requested solution, tell the customer and do not produce a purchase-ready quote.
