# OnlyAiPro Discovery — Architecture

## Product boundary
OnlyAiPro Discovery is a separate product from NEXORA MarginOS. This directory is an isolated foundation and must not change MarginOS runtime files, migrations, deployment settings, or production data.

## Product promise
Help people discover, evaluate, and compare AI tools by describing the task they need to accomplish. OnlyAiPro is a discovery and decision-support platform; it does not execute customer projects or provide implementation services.

## Stack
- Next.js App Router
- TypeScript
- Tailwind CSS
- PostgreSQL / Supabase
- PostgreSQL full-text search for MVP
- pgvector only after measurable need
- Cloudflare hosting subject to a deployment compatibility review

## Locales
English (en), French (fr), and Arabic (ar). All user-facing layouts must support LTR and RTL.

## Core domains
- Catalog: tools, localized content, categories, tasks
- Evidence: sources, verification events, change history
- Commercial data: pricing plans and immutable price observations
- Capabilities: language support, geographic availability, integrations
- Discovery: anonymous search sessions and recommendation snapshots
- Comparison: anonymous comparison sessions

## Recommendation policy
Initial weights: task fit 30%, budget fit 20%, language fit 15%, ease of use 10%, feature fit 10%, availability/integrations 10%, freshness 5%. Mandatory user constraints are hard filters and cannot be overridden by a weighted score. Affiliate revenue and advertising never influence organic ranking.

## Data quality
Use verified, needs_review, unconfirmed, and unsupported states. Never present an unconfirmed price, language, or country claim as verified. Every material claim should have evidence and a last-checked timestamp.

## Privacy
MVP search is anonymous. Do not store raw sensitive prompts. Store normalized task labels and coarse filters only; define short retention and scheduled deletion. Do not send user prompts to an external AI provider without clear notice and appropriate consent.

## Security
- RLS on every table in exposed schemas.
- Public read only for published catalog records and explicitly safe related records.
- Catalog writes through trusted server-side administration only.
- Never expose service_role or secret keys to browser code.
- Admin authorization must be based on trusted server-side roles, never user-editable metadata.

## Deployment boundary
This foundation branch is not merged or deployed. No Cloudflare configuration, DNS, billing, or production deployment is changed by this work.
