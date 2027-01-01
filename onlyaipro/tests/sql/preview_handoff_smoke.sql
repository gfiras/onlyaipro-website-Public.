-- Smoke checks for preview/handoff guardrails on disposable PostgreSQL.
do $$
declare
  missing_count integer;
begin
  select count(*) into missing_count
  from (values
    ('public.solution_previews','preview_provider'),
    ('public.solution_previews','started_at'),
    ('public.solution_previews','completed_at'),
    ('public.solution_previews','failure_code'),
    ('public.customer_projects','customer_approved_at'),
    ('public.customer_projects','customer_approved_by'),
    ('public.customer_projects','approval_scope_snapshot')
  ) as expected(table_name, column_name)
  where not exists (
    select 1 from information_schema.columns c
    where c.table_schema || '.' || c.table_name = expected.table_name
      and c.column_name = expected.column_name
  );

  if missing_count <> 0 then
    raise exception 'Preview/handoff migration is missing % expected columns', missing_count;
  end if;

  if not exists (
    select 1 from pg_trigger
    where tgname = 'solution_previews_transition_guard'
      and not tgisinternal
  ) then
    raise exception 'Preview transition guard trigger is missing';
  end if;

  if not exists (
    select 1 from pg_trigger
    where tgname = 'customer_projects_approval_guard'
      and not tgisinternal
  ) then
    raise exception 'Customer project approval guard trigger is missing';
  end if;

  if not exists (
    select 1 from pg_constraint
    where conname = 'solution_previews_ready_requires_verified_result'
      and convalidated
  ) then
    raise exception 'Ready-preview evidence constraint is missing or unvalidated';
  end if;

  if not exists (
    select 1 from pg_constraint
    where conname = 'customer_projects_approval_audit_required'
      and convalidated
  ) then
    raise exception 'Customer approval audit constraint is missing or unvalidated';
  end if;
end
$$;
