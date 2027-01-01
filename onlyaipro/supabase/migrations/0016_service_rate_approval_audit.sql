-- Explicit human approval and audit trail for internal OnlyAiPro service rates.
-- This migration is branch-only until separately reviewed and approved.

alter table public.solution_service_rates
  add column verified_by uuid references auth.users(id) on delete restrict,
  add column verified_at timestamptz,
  add column verification_notes text;

alter table public.solution_service_rates
  add constraint solution_service_rates_verified_audit_check
  check (
    not verified
    or (
      verified_by is not null
      and verified_at is not null
      and verification_notes is not null
      and char_length(btrim(verification_notes)) >= 20
    )
  );

alter table public.solution_service_rates
  add constraint solution_service_rates_active_audit_check
  check (not active or (verified and effective_at is not null));
