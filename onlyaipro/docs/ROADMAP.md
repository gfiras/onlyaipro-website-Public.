# OnlyAiPro product roadmap

## Current foundation
- Isolated Supabase catalog and multilingual taxonomy.
- Public read-only catalog access with RLS and client write revocation.
- Search API with hard filters and transparent rule-based relevance scoring.
- Landing page, category browsing, tool profiles, comparison, methodology, and guides.
- English, French, Arabic UI foundation and RTL layout.

## Next implementation gates
1. Add a reviewed admin identity model and server-only admin endpoints. Never grant browser-side catalog writes.
2. Build source-backed catalog ingestion and review queues. Every published tool requires official website, localized profile, evidence, checked date, category/task mapping, and verified pricing/language claims where displayed.
3. Complete recommendation weights and hard-filter acceptance tests; explain score components and missing evidence in the UI.
4. Implement richer comparison dimensions, filters, saved lists only after privacy requirements are finalized.
5. Add privacy-preserving rate limits, abuse controls, and scheduled expiry cleanup.
6. Complete unit, API, RLS role, accessibility, mobile, and browser end-to-end tests.
7. Configure a production hosting target, environment secrets, domain, redirects, monitoring, and backups only after owner approval of any paid plan or deployment changes.

## Data integrity rules
- No fabricated tools, prices, ratings, integrations, or geographic availability.
- Public listings must be published and have a verified identity/source baseline.
- Unknown values remain explicitly unknown.
- Paid placement must never affect organic recommendation scores.
- Do not store raw sensitive task prompts as analytics.
