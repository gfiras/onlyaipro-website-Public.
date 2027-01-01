begin;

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

  if to_regclass('public.solution_blueprint_test_runs') is null then
    raise exception 'Blueprint test-run audit table is missing';
  end if;
  if not exists (
    select 1 from pg_constraint
    where conname = 'solution_blueprints_verified_audit_check'
      and convalidated
  ) then
    raise exception 'Blueprint approval audit constraint is missing or unvalidated';
  end if;
  if not exists (
    select 1 from pg_constraint
    where conname = 'solution_blueprint_tests_pass_requires_audit'
      and convalidated
  ) then
    raise exception 'Blueprint test pass audit constraint is missing or unvalidated';
  end if;
  if not exists (
    select 1 from pg_constraint
    where conname = 'solution_blueprint_components_verified_audit_check'
      and convalidated
  ) then
    raise exception 'Blueprint component verification audit constraint is missing or unvalidated';
  end if;
end
$$;

-- Behavioral lifecycle tests use synthetic identities and never touch production.
insert into auth.users (id) values
  ('11111111-1111-4111-8111-111111111111'),
  ('22222222-2222-4222-8222-222222222222');

insert into public.solution_blueprints (
  id, slug, business_domain, option_tier, outcome, status, test_status
) values (
  '99999999-9999-4999-8999-999999999991',
  'synthetic-blueprint-evidence',
  'testing',
  'starter',
  'Synthetic blueprint for evidence audit checks.',
  'draft',
  'untested'
);

-- A blueprint cannot be marked verified without a full audit trail.
do $$
declare
  v_rejected boolean := false;
begin
  begin
    update public.solution_blueprints
    set status = 'verified', test_status = 'passed', last_tested_at = now()
    where id = '99999999-9999-4999-8999-999999999991';
  exception when check_violation then
    v_rejected := true;
  end;
  if not v_rejected then
    raise exception 'Blueprint was marked verified without administrator evidence';
  end if;
end
$$;

insert into public.solution_blueprint_tests (
  id, blueprint_id, test_name, expected_result, status
) values (
  '99999999-9999-4999-8999-999999999992',
  '99999999-9999-4999-8999-999999999991',
  'Synthetic evidence acceptance test',
  'The synthetic workflow produces the expected structured output.',
  'not_run'
);

insert into public.customer_requests (
  id, user_id, locale, request_title, request_description, ai_processing_consent, status
) values
  ('33333333-3333-4333-8333-333333333333',
   '11111111-1111-4111-8111-111111111111',
   'en', 'Synthetic preview handoff', 'Synthetic request for preview and approval tests.', false, 'selected'),
  ('44444444-4444-4444-8444-444444444444',
   '22222222-2222-4222-8222-222222222222',
   'en', 'Synthetic other account', 'Synthetic request for owner isolation tests.', false, 'selected');

insert into public.solution_proposals (
  id, request_id, user_id, option_key, title, summary, scope, status
) values
  ('55555555-5555-4555-8555-555555555555',
   '33333333-3333-4333-8333-333333333333',
   '11111111-1111-4111-8111-111111111111',
   'starter', 'Synthetic approved solution', 'A synthetic scope for lifecycle testing.',
   '[{"role":"booking"}]'::jsonb, 'selected'),
  ('66666666-6666-4666-8666-666666666666',
   '44444444-4444-4444-8444-444444444444',
   '22222222-2222-4222-8222-222222222222',
   'starter', 'Synthetic other solution', 'A synthetic scope for owner isolation testing.',
   '[{"role":"support"}]'::jsonb, 'selected');

insert into public.solution_previews (id, proposal_id, request_id, user_id)
values
  ('77777777-7777-4777-8777-777777777777',
   '55555555-5555-4555-8555-555555555555',
   '33333333-3333-4333-8333-333333333333',
   '11111111-1111-4111-8111-111111111111'),
  ('88888888-8888-4888-8888-888888888888',
   '66666666-6666-4666-8666-666666666666',
   '44444444-4444-4444-8444-444444444444',
   '22222222-2222-4222-8222-222222222222');

-- Blueprint test outcomes require a traceable human-attested evidence run.
insert into public.solution_blueprint_test_runs (
  blueprint_test_id, blueprint_id, status, actual_result, evidence_url,
  tested_by, tested_at, verification_notes
) values (
  '99999999-9999-4999-8999-999999999992',
  '99999999-9999-4999-8999-999999999991',
  'passed',
  'Synthetic test result confirms the expected structured output.',
  'https://evidence.example.test/blueprint-test-run',
  '11111111-1111-4111-8111-111111111111',
  now(),
  'Synthetic smoke evidence used only to validate audit persistence and constraints.'
);

update public.solution_blueprint_tests
set actual_result = 'Synthetic test result confirms the expected structured output.',
    status = 'passed',
    evidence_url = 'https://evidence.example.test/blueprint-test-run',
    tested_at = now(),
    tested_by = '11111111-1111-4111-8111-111111111111',
    verification_notes = 'Synthetic smoke evidence used only to validate audit persistence and constraints.'
where id = '99999999-9999-4999-8999-999999999992';

do $$
begin
  if not exists (
    select 1 from public.solution_blueprint_test_runs
    where blueprint_test_id = '99999999-9999-4999-8999-999999999992'
      and status = 'passed'
      and tested_by = '11111111-1111-4111-8111-111111111111'
  ) then
    raise exception 'Blueprint test evidence history was not persisted';
  end if;
  if not exists (
    select 1 from public.solution_blueprint_tests
    where id = '99999999-9999-4999-8999-999999999992'
      and status = 'passed'
      and tested_by = '11111111-1111-4111-8111-111111111111'
      and evidence_url = 'https://evidence.example.test/blueprint-test-run'
  ) then
    raise exception 'Blueprint test summary is missing its audit fields';
  end if;
end
$$;

-- A preview cannot become ready without a passing report and completion metadata.
do $$
declare
  v_rejected boolean := false;
begin
  begin
    update public.solution_previews
    set status = 'building', started_at = now()
    where id = '77777777-7777-4777-8777-777777777777';
    update public.solution_previews
    set status = 'ready', preview_url = 'https://preview.example.test/demo',
        completed_at = now(), test_report = '{"result":"failed"}'::jsonb
    where id = '77777777-7777-4777-8777-777777777777';
  exception when check_violation then
    v_rejected := true;
  end;
  if not v_rejected then raise exception 'A failed test report was accepted as a ready preview'; end if;
  if (select status from public.solution_previews where id = '77777777-7777-4777-8777-777777777777') <> 'not_started' then
    raise exception 'Rejected preview transition did not roll back its partial update';
  end if;
end
$$;

-- Direct not_started -> ready transitions are rejected.
do $$
declare
  v_rejected boolean := false;
begin
  begin
    update public.solution_previews
    set status = 'ready', preview_url = 'https://preview.example.test/demo',
        completed_at = now(), test_report = '{"result":"passed","test_type":"concept_preview_structure","preview_provider":"static-concept"}'::jsonb
    where id = '77777777-7777-4777-8777-777777777777';
  exception when check_violation then
    v_rejected := true;
  end;
  if not v_rejected then raise exception 'Invalid not_started -> ready transition was accepted'; end if;
end
$$;

-- A selected proposal cannot be approved before its preview passes.
do $$
declare
  v_rejected boolean := false;
begin
  begin
    perform public.approve_solution_proposal(
      '55555555-5555-4555-8555-555555555555',
      '11111111-1111-4111-8111-111111111111'
    );
  exception when sqlstate '55000' then
    v_rejected := true;
  end;
  if not v_rejected then raise exception 'Approval succeeded without a ready preview'; end if;
  if exists (select 1 from public.customer_projects where proposal_id = '55555555-5555-4555-8555-555555555555') then
    raise exception 'Rejected approval created a customer project';
  end if;
end
$$;

-- Valid preview lifecycle: not_started -> building -> ready with passing evidence.
update public.solution_previews
set status = 'building', started_at = now(), preview_provider = 'static-concept'
where id = '77777777-7777-4777-8777-777777777777';

update public.solution_previews
set status = 'ready',
    preview_url = 'https://preview.example.test/synthetic',
    completed_at = now(),
    expires_at = now() + interval '1 hour',
    test_report = '{"result":"passed","test_type":"concept_preview_structure","preview_provider":"static-concept","synthetic":true}'::jsonb
where id = '77777777-7777-4777-8777-777777777777';

-- Ownership and proposal linkage cannot be rewritten.
do $$
declare
  v_rejected boolean := false;
begin
  begin
    update public.solution_previews
    set user_id = '22222222-2222-4222-8222-222222222222'
    where id = '77777777-7777-4777-8777-777777777777';
  exception when check_violation then
    v_rejected := true;
  end;
  if not v_rejected then raise exception 'Preview owner mutation was accepted'; end if;
end
$$;

-- Expired previews can be regenerated through the explicit expired -> building -> ready path.
update public.solution_previews
set status = 'expired', updated_at = now()
where id = '77777777-7777-4777-8777-777777777777';

update public.solution_previews
set status = 'building', started_at = now(), completed_at = null,
    preview_url = null, test_report = '{}'::jsonb, failure_code = null,
    preview_provider = 'static-concept', updated_at = now()
where id = '77777777-7777-4777-8777-777777777777';

update public.solution_previews
set status = 'ready',
    preview_url = 'https://preview.example.test/synthetic-v2',
    completed_at = now(),
    expires_at = now() + interval '1 hour',
    test_report = '{"result":"passed","test_type":"concept_preview_structure","preview_provider":"static-concept","synthetic":true}'::jsonb
where id = '77777777-7777-4777-8777-777777777777';

-- Cross-owner approval must look like a missing proposal and create no project.
do $$
declare
  v_rejected boolean := false;
begin
  begin
    perform public.approve_solution_proposal(
      '55555555-5555-4555-8555-555555555555',
      '22222222-2222-4222-8222-222222222222'
    );
  exception when sqlstate 'P0002' then
    v_rejected := true;
  end;
  if not v_rejected then raise exception 'Cross-owner approval was accepted'; end if;
end
$$;

-- A structural concept preview is not sufficient to authorize customer handoff.
do $concept_check$
declare
  v_rejected boolean := false;
begin
  begin
    perform public.approve_solution_proposal(
      '55555555-5555-4555-8555-555555555555',
      '11111111-1111-4111-8111-111111111111'
    );
  exception when sqlstate '55000' then
    v_rejected := true;
  end;
  if not v_rejected then
    raise exception 'A structural concept preview was incorrectly accepted for customer approval';
  end if;
  if exists (select 1 from public.customer_projects where proposal_id = '55555555-5555-4555-8555-555555555555') then
    raise exception 'Concept-only approval created a customer project';
  end if;
end
$concept_check$;

-- Only a real sandbox acceptance report may authorize customer handoff.
update public.solution_previews
set preview_provider = 'sandbox',
    test_report = '{"result":"passed","test_type":"sandbox_acceptance","preview_provider":"sandbox","synthetic":true}'::jsonb
where id = '77777777-7777-4777-8777-777777777777';

-- Successful approval snapshots the selected scope and is idempotent on retry.
do $$
declare
  v_first jsonb;
  v_second jsonb;
  v_project_id uuid;
begin
  v_first := public.approve_solution_proposal(
    '55555555-5555-4555-8555-555555555555',
    '11111111-1111-4111-8111-111111111111'
  );
  v_second := public.approve_solution_proposal(
    '55555555-5555-4555-8555-555555555555',
    '11111111-1111-4111-8111-111111111111'
  );

  if v_first->>'status' <> 'approved' or v_first->>'already_created' <> 'false' then
    raise exception 'First approval returned an unexpected result: %', v_first;
  end if;
  if v_second->>'already_created' <> 'true' then
    raise exception 'Repeated approval was not idempotent: %', v_second;
  end if;

  v_project_id := (v_first->>'project_id')::uuid;
  if (select count(*) from public.customer_projects where proposal_id = '55555555-5555-4555-8555-555555555555') <> 1 then
    raise exception 'Approval did not create exactly one project';
  end if;
  if not exists (
    select 1 from public.customer_projects
    where id = v_project_id
      and status = 'approved'
      and customer_approved_by = '11111111-1111-4111-8111-111111111111'
      and customer_approved_at is not null
      and approval_scope_snapshot->>'title' = 'Synthetic approved solution'
      and approval_scope_snapshot->'scope' = '[{"role":"booking"}]'::jsonb
  ) then
    raise exception 'Customer approval audit or immutable scope snapshot is incomplete';
  end if;
end
$$;

-- Approval evidence cannot be rewritten after the project is created.
do $$
declare
  v_rejected boolean := false;
begin
  begin
    update public.customer_projects
    set approval_scope_snapshot = '{"tampered":true}'::jsonb
    where proposal_id = '55555555-5555-4555-8555-555555555555';
  exception when check_violation then
    v_rejected := true;
  end;
  if not v_rejected then raise exception 'Immutable approval snapshot was modified'; end if;
end
$$;

-- Service-only execution boundary for the approval RPC.
do $privilege_check$
begin
  if exists (
    select 1 from pg_proc
    where oid = 'public.approve_solution_proposal(uuid,uuid)'::regprocedure
      and prosecdef
  ) then
    raise exception 'Approval RPC must run as SECURITY INVOKER, not SECURITY DEFINER';
  end if;
  if has_function_privilege('anon', 'public.approve_solution_proposal(uuid,uuid)', 'EXECUTE') then
    raise exception 'anon unexpectedly has approval RPC execute privilege';
  end if;
  if has_function_privilege('authenticated', 'public.approve_solution_proposal(uuid,uuid)', 'EXECUTE') then
    raise exception 'authenticated unexpectedly has approval RPC execute privilege';
  end if;
  if not has_function_privilege('service_role', 'public.approve_solution_proposal(uuid,uuid)', 'EXECUTE') then
    raise exception 'service_role is missing approval RPC execute privilege';
  end if;
end
$privilege_check$;


rollback;
