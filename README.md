# OnlyAiPro — NEXORA MarginOS

NEXORA MarginOS is being developed as a multi-tenant SaaS workspace for product-cost and commercial-margin management.

## Current implementation

- `index.html`: public brand landing page.
- `app.html`: first interactive product prototype (Arabic, English and French).
- Product catalog: add, edit, delete and search products.
- Cost model: purchase, shipping, packaging and other costs.
- Calculations: unit cost, gross profit, gross margin, markup and batch profit.
- CSV export.
- Local browser persistence only (per browser/device).
- `supabase/migrations/0001_initial_schema.sql`: initial multi-tenant PostgreSQL schema with workspace membership and row-level security policies.

## Important status

This is **not yet a production SaaS**. The current browser app does not have authentication, cloud synchronization, server-side authorization, backups, subscriptions, payment processing, or an AI provider connection. Data entered in the prototype remains in the browser's local storage and does not sync between devices.

Do not enter confidential customer, payment, or business data into the prototype.

## Calculation definitions

- Unit cost = purchase cost + shipping + packaging + other costs.
- Gross profit per unit = sale price − unit cost.
- Gross margin = gross profit ÷ sale price × 100.
- Markup = gross profit ÷ unit cost × 100.
- Batch gross profit = gross profit per unit × quantity.

Taxes, payment fees, discounts, returns, overhead and shipping charged to the customer are not included unless entered as costs.

## Planned production stages

1. Confirm calculation rules and product fields.
2. Connect Supabase Auth and the migration; enforce tenant isolation with RLS.
3. Replace local-only storage with authenticated database operations.
4. Add workspace roles, invitation flow, audit history and backup/export.
5. Add AI-assisted explanations only after the deterministic calculations are validated. Keep provider keys server-side.
6. Review privacy, terms, pricing, and Payoneer eligibility before accepting live payments.
7. Move commercial hosting away from GitHub Pages before public SaaS launch. GitHub Pages explicitly excludes sites primarily intended to run a commercial business or SaaS: https://docs.github.com/en/pages/getting-started-with-github-pages/github-pages-limits

## No paid or live services enabled

No hosting account, database project, domain, paid subscription, AI API, or live payment flow has been purchased, created, or activated by this repository change. Deployment and production credentials require the owner's explicit approval.
