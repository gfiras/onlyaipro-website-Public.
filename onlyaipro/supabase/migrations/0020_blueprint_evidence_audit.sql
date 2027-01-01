-- Auditable blueprint acceptance-test runs and component verification.
-- This migration records human-attested evidence; it does not execute tests.

alter table public.solution_blueprints
  add column verified_by uuid references auth.users(id) on delete restrict,
  add column verified_at timestamptz,
  add column verification_notes text,
  add column verification_evidence_url text;

alter table public.solution_blueprints
  add constraint solution_blueprints_verified_audit_check
  check (
    status <> 'verified'
    or (
      test_status = 'passed'
      and last_tested_at is not null
      and verified_by is not null
      and verified_at is not null
      and verification_notes is not null
      and char_length(btrim(verification_notes)) >= 30
      and verification_evidence_url is not null
      and verification_evidence_url ~ '^https://'
    )
  );

alter table public.solution_blueprint_tests
  add column tested_by uuid references auth.users(id) on delete restrict,
  add column verification_notes text;

alter table public.solution_blueprint_tests
  add constraint solution_blueprint_tests_pass_requires_audit
  check (
    status <> 'passed'
    or (
      actual_result is not null
      and char_length(btrim(actual_result)) >= 5
      and evidence_url is not null
      and tested_at is not null
      and tested_by is not null
      and verification_notes is not null
      and char_length(btrim(verification_notes)) >= 30
    )
  );

create index solution_blueprint_components_verified_by_idx
  on public.solution_blueprint_components(verified_by);
