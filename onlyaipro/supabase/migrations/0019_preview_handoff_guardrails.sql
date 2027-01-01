-- Preview and customer handoff guardrails.
-- Additive only: existing customer data is preserved. Apply in CI/staging first.
alter table public.solution_previews
  add column preview_provider text,
  add column started_at timestamptz,
  add column completed_at timestamptz,
  add column failure_code text;

alter table public.solution_previews
  add constraint solution_previews_ready_requires_verified_result
    check (
      status <> 'ready'
      or (
        preview_url is not null
        and completed_at is not null
        and jsonb_typeof(test_report) = 'object'
        and test_report ->> 'result' = 'passed'
      )
    ),
  add constraint solution_previews_building_requires_start
    check (status <> 'building' or started_at is not null),
  add constraint solution_previews_failed_requires_reason
    check (
      status <> 'failed'
      or (completed_at is not null and nullif(btrim(failure_code), '') is not null)
    ),
  add constraint solution_previews_provider_format
    check (preview_provider is null or preview_provider ~ '^[a-z0-9][a-z0-9_-]{1,63}$'),
  add constraint solution_previews_failure_code_format
    check (failure_code is null or failure_code ~ '^[a-z0-9][a-z0-9_.-]{1,79}$');

alter table public.customer_projects
  add column customer_approved_at timestamptz,
  add column customer_approved_by uuid references auth.users(id) on delete restrict,
  add column approval_scope_snapshot jsonb;

alter table public.customer_projects
  add constraint customer_projects_approval_audit_required
    check (
      status = 'awaiting_approval'
      or (
        customer_approved_at is not null
        and customer_approved_by is not null
        and jsonb_typeof(approval_scope_snapshot) = 'object'
      )
    );

create or replace function public.enforce_solution_preview_transition()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.status is distinct from old.status and not (
    (old.status = 'not_started' and new.status = 'building')
    or (old.status = 'building' and new.status in ('ready','failed','expired'))
    or (old.status = 'failed' and new.status in ('building','expired'))
    or (old.status = 'ready' and new.status = 'expired')
  ) then
    raise exception 'Invalid solution preview state transition: % -> %', old.status, new.status
      using errcode = '23514';
  end if;

  if new.user_id is distinct from old.user_id
     or new.request_id is distinct from old.request_id
     or new.proposal_id is distinct from old.proposal_id then
    raise exception 'Preview ownership and proposal linkage are immutable'
      using errcode = '23514';
  end if;

  return new;
end;
$$;

create trigger solution_previews_transition_guard
before update on public.solution_previews
for each row execute function public.enforce_solution_preview_transition();

create or replace function public.enforce_customer_project_approval()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.status is distinct from old.status and not (
    (old.status = 'awaiting_approval' and new.status in ('approved','archived'))
    or (old.status = 'approved' and new.status in ('in_progress','archived'))
    or (old.status = 'in_progress' and new.status in ('testing','delivered','maintenance','archived'))
    or (old.status = 'testing' and new.status in ('in_progress','delivered','maintenance','archived'))
    or (old.status = 'delivered' and new.status in ('maintenance','archived'))
    or (old.status = 'maintenance' and new.status in ('in_progress','archived'))
  ) then
    raise exception 'Invalid customer project state transition: % -> %', old.status, new.status
      using errcode = '23514';
  end if;

  if new.user_id is distinct from old.user_id
     or new.request_id is distinct from old.request_id
     or new.proposal_id is distinct from old.proposal_id then
    raise exception 'Project ownership and proposal linkage are immutable'
      using errcode = '23514';
  end if;

  if old.customer_approved_at is not null and (
    new.customer_approved_at is distinct from old.customer_approved_at
    or new.customer_approved_by is distinct from old.customer_approved_by
    or new.approval_scope_snapshot is distinct from old.approval_scope_snapshot
  ) then
    raise exception 'Customer approval evidence is immutable'
      using errcode = '23514';
  end if;

  if new.status = 'approved' and old.status = 'awaiting_approval'
     and (
       new.customer_approved_at is null
       or new.customer_approved_by is null
       or jsonb_typeof(new.approval_scope_snapshot) <> 'object'
     ) then
    raise exception 'Customer approval requires actor, timestamp, and scope snapshot'
      using errcode = '23514';
  end if;

  return new;
end;
$$;

create trigger customer_projects_approval_guard
before update on public.customer_projects
for each row execute function public.enforce_customer_project_approval();

comment on column public.solution_previews.test_report is
  'Server-generated structured test report. A ready preview must contain result=passed.';
comment on column public.customer_projects.approval_scope_snapshot is
  'Immutable JSON snapshot of the exact scope explicitly approved by the customer.';
