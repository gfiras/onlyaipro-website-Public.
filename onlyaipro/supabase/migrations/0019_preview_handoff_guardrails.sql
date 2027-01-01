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
        and coalesce(test_report ->> 'result', '') = 'passed'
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
        and customer_approved_by = user_id
        and approval_scope_snapshot is not null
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
    or (old.status = 'expired' and new.status = 'building')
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
       or new.customer_approved_by is distinct from new.user_id
       or jsonb_typeof(new.approval_scope_snapshot) is distinct from 'object'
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


-- Customer approval is an explicit, idempotent server-side handoff.
-- This function never creates a payment, activates a service, or deploys a solution.
create or replace function public.approve_solution_proposal(
  p_proposal_id uuid,
  p_user_id uuid
)
returns jsonb
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_proposal public.solution_proposals%rowtype;
  v_preview public.solution_previews%rowtype;
  v_project public.customer_projects%rowtype;
  v_scope jsonb;
begin
  if p_proposal_id is null or p_user_id is null then
    raise exception 'Proposal and user are required' using errcode = '22023';
  end if;

  select * into v_proposal
  from public.solution_proposals
  where id = p_proposal_id and user_id = p_user_id
  for update;

  if not found then
    raise exception 'Proposal not found' using errcode = 'P0002';
  end if;

  if v_proposal.status <> 'selected' then
    raise exception 'Only a selected proposal can be approved' using errcode = '55000';
  end if;

  select * into v_preview
  from public.solution_previews
  where proposal_id = p_proposal_id and user_id = p_user_id
  for update;

  if not found
     or v_preview.status <> 'ready'
     or v_preview.completed_at is null
     or jsonb_typeof(v_preview.test_report) <> 'object'
     or coalesce(v_preview.test_report ->> 'result', '') <> 'passed'
     or v_preview.preview_provider is distinct from 'sandbox'
     or v_preview.test_report ->> 'preview_provider' is distinct from 'sandbox'
     or coalesce(v_preview.test_report ->> 'test_type', '') <> 'sandbox_acceptance'
     or v_preview.preview_url is null
     or v_preview.expires_at is null
     or v_preview.expires_at <= now() then
    raise exception 'A current, successfully tested preview is required' using errcode = '55000';
  end if;

  select * into v_project
  from public.customer_projects
  where proposal_id = p_proposal_id
  for update;

  if found then
    if v_project.user_id <> p_user_id then
      raise exception 'Project ownership mismatch' using errcode = '42501';
    end if;
    return jsonb_build_object(
      'project_id', v_project.id,
      'status', v_project.status,
      'already_created', true
    );
  end if;

  v_scope := jsonb_build_object(
    'proposal_id', v_proposal.id,
    'title', v_proposal.title,
    'summary', v_proposal.summary,
    'scope', v_proposal.scope,
    'currency', v_proposal.currency,
    'estimated_days_min', v_proposal.estimated_days_min,
    'estimated_days_max', v_proposal.estimated_days_max,
    'total_setup_amount', v_proposal.total_setup_amount,
    'recurring_monthly_amount', v_proposal.recurring_monthly_amount,
    'annual_billed_total', v_proposal.annual_billed_total
  );

  insert into public.customer_projects (
    request_id, proposal_id, user_id, project_name, status, solution_snapshot
  ) values (
    v_proposal.request_id, v_proposal.id, p_user_id,
    v_proposal.title, 'awaiting_approval', v_scope
  )
  returning * into v_project;

  update public.customer_projects
  set status = 'approved',
      customer_approved_at = now(),
      customer_approved_by = p_user_id,
      approval_scope_snapshot = v_scope,
      updated_at = now()
  where id = v_project.id
  returning * into v_project;

  return jsonb_build_object(
    'project_id', v_project.id,
    'status', v_project.status,
    'already_created', false
  );
end;
$$;

revoke all on function public.approve_solution_proposal(uuid, uuid) from public, anon, authenticated;
grant execute on function public.approve_solution_proposal(uuid, uuid) to service_role;
