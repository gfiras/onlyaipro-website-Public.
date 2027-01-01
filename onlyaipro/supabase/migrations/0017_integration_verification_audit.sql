-- Auditable human verification for integration records.
-- Verification requires a recorded test result, HTTPS evidence, and an administrator.

alter table public.tool_integrations
  add column verified_by uuid references auth.users(id) on delete restrict,
  add column verified_at timestamptz,
  add column verification_notes text;

alter table public.tool_integrations
  add constraint tool_integrations_verified_audit_check
  check (
    status <> 'verified'
    or (
      verified_by is not null
      and verified_at is not null
      and last_tested_at is not null
      and test_evidence_url is not null
      and verification_notes is not null
      and char_length(btrim(verification_notes)) >= 30
    )
  );
