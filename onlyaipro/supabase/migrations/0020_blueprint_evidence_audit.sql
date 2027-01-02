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

alter table public.solution_blueprint_tests
  add constraint solution_blueprint_tests_id_blueprint_unique
  unique (id, blueprint_id);

create table public.solution_blueprint_test_runs (
  id uuid primary key default gen_random_uuid(),
  blueprint_test_id uuid not null,
  blueprint_id uuid not null,
  status text not null check (status in ('passed','failed','blocked')),
  actual_result text not null check (char_length(btrim(actual_result)) >= 5),
  evidence_url text not null check (evidence_url ~ '^https://'),
  tested_by uuid not null references auth.users(id) on delete restrict,
  tested_at timestamptz not null default now(),
  verification_notes text not null check (char_length(btrim(verification_notes)) >= 30),
  created_at timestamptz not null default now(),
  constraint solution_blueprint_test_runs_test_blueprint_fkey
    foreign key (blueprint_test_id, blueprint_id)
    references public.solution_blueprint_tests(id, blueprint_id)
    on delete cascade
);

create index solution_blueprint_test_runs_blueprint_time_idx
  on public.solution_blueprint_test_runs(blueprint_id, tested_at desc);
create index solution_blueprint_test_runs_test_time_idx
  on public.solution_blueprint_test_runs(blueprint_test_id, tested_at desc);

alter table public.solution_blueprint_test_runs enable row level security;
revoke all on public.solution_blueprint_test_runs from anon, authenticated;

alter table public.solution_blueprint_components
  add column verification_evidence_url text,
  add column verified_by uuid references auth.users(id) on delete restrict,
  add column verified_at timestamptz,
  add column verification_notes text;

alter table public.solution_blueprint_components
  add constraint solution_blueprint_components_verified_audit_check
  check (
    verification <> 'verified'
    or (
      verification_evidence_url is not null
      and verification_evidence_url ~ '^https://'
      and verified_by is not null
      and verified_at is not null
      and verification_notes is not null
      and char_length(btrim(verification_notes)) >= 30
    )
  );

create index solution_blueprints_verified_by_idx
  on public.solution_blueprints(verified_by);
create index solution_blueprint_tests_tested_by_idx
  on public.solution_blueprint_tests(tested_by);
create index solution_blueprint_test_runs_tested_by_idx
  on public.solution_blueprint_test_runs(tested_by);
create index solution_blueprint_components_verified_by_idx
  on public.solution_blueprint_components(verified_by);
