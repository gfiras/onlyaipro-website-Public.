# OnlyAiPro database acceptance checklist

## Schema
- [ ] All tables are created only in a dedicated OnlyAiPro Supabase project.
- [ ] Every foreign key resolves and delete behavior is intentional.
- [ ] Prices use NUMERIC and ISO 4217 currency codes.
- [ ] Historical price observations remain after current plan updates.
- [ ] Tool/category/task translations enforce locale uniqueness.
- [ ] Language interface/input/output capabilities remain distinct.
- [ ] Geographic availability is evidence-backed and stateful.
- [ ] Every public-schema table has RLS enabled.

## Access control
- [ ] Anonymous role can read only published catalog content.
- [ ] Anonymous role cannot read draft tools, private sources, search sessions, or audit logs.
- [ ] Anonymous role cannot write catalog or pricing data.
- [ ] Admin writes require trusted server-side authorization.
- [ ] No service-role or secret key appears in browser bundles.

## Data quality
- [ ] Unconfirmed data is not rendered as verified.
- [ ] Each published tool has an official URL and reviewed description.
- [ ] Price changes create history observations.
- [ ] Review reminders identify stale verification timestamps.
- [ ] Duplicate tool slugs and localized slugs are rejected.

## Product journeys
- [ ] Search returns 3–5 eligible results when enough matches exist.
- [ ] Mandatory constraints are hard filters.
- [ ] Recommendations explain reasons and limitations.
- [ ] Comparison distinguishes unknown data from negative capability.
- [ ] Arabic pages render RTL; English/French pages render LTR.
