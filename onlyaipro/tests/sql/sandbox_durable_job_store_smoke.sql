-- Disposable SQL acceptance tests for migration 0022.
-- Runs only against ephemeral PostgreSQL in CI and rolls back all fixtures.
begin;

insert into auth.users (id) values
 ('11111111-1111-4111-8111-111111111111'),
 ('22222222-2222-4222-8222-222222222222');

insert into public.sandbox_jobs (
  id, tenant_id, preview_id, operation, provider_key, idempotency_key,
  request_digest, state, expires_at, next_attempt_at
) values (
 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
 '11111111-1111-4111-8111-111111111111',
 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',
 'preview_cleanup', 'unconfigured', 'cleanup-key-00000001',
 repeat('a',64), 'running', now() - interval '1 minute', now() - interval '1 minute'
);

insert into public.sandbox_jobs (
  id, tenant_id, operation, provider_key, idempotency_key,
  request_digest, state, expires_at, next_attempt_at
) values (
 'cccccccc-cccc-4ccc-8ccc-cccccccccccc',
 '22222222-2222-4222-8222-222222222222',
 'preview_cleanup', 'unconfigured', 'cleanup-key-00000002',
 repeat('b',64), 'running', now() + interval '1 hour', now()
);

do $body$
declare
  v_first record;
  v_second record;
  v_reclaimed record;
  v_ok boolean;
  v_rejected boolean := false;
begin
  select * into v_first
  from public.claim_due_sandbox_jobs(1, 120);
  if v_first.job_id is distinct from 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'::uuid
     or v_first.attempt_count <> 1
     or length(v_first.lease_token) < 32 then
    raise exception 'First bounded lease claim failed';
  end if;

  select * into v_second from public.claim_due_sandbox_jobs(1, 120);
  if v_second.job_id is not null then
    raise exception 'A second worker claimed a job with a live lease';
  end if;

  update public.sandbox_jobs
  set lease_until = now() - interval '1 second'
  where id = v_first.job_id;

  select * into v_reclaimed
  from public.claim_due_sandbox_jobs(1, 120);
  if v_reclaimed.job_id is distinct from v_first.job_id
     or v_reclaimed.attempt_count <> 2
     or v_reclaimed.lease_token = v_first.lease_token then
    raise exception 'Expired lease was not safely reclaimed';
  end if;

  v_ok := public.record_sandbox_cleanup_result(
    v_reclaimed.job_id, v_first.lease_token, 'stopped', null, 60
  );
  if v_ok then
    raise exception 'Stale lease token was allowed to write an outcome';
  end if;

  v_rejected := false;
  begin
    perform public.record_sandbox_cleanup_result(
      v_reclaimed.job_id, v_reclaimed.lease_token, 'retry', 'raw_provider_payload', 60
    );
  exception when invalid_parameter_value then
    v_rejected := true;
  end;
  if not v_rejected then
    raise exception 'Unrecognized provider failure code was accepted';
  end if;

  v_ok := public.record_sandbox_cleanup_result(
    v_reclaimed.job_id, v_reclaimed.lease_token, 'stopped', null, 60
  );
  if not v_ok then
    raise exception 'Current live lease token could not record completion';
  end if;

  if not exists (
    select 1 from public.sandbox_jobs
    where id = v_reclaimed.job_id and state = 'stopped'
      and stopped_at is not null and lease_token is null and lease_until is null
  ) then
    raise exception 'Successful cleanup did not reach stopped state';
  end if;
end
$body$;

do $body$
declare
  v_rejected boolean := false;
begin
  begin
    perform public.claim_due_sandbox_jobs(101, 120);
  exception when invalid_parameter_value then
    v_rejected := true;
  end;
  if not v_rejected then
    raise exception 'Unbounded batch size was accepted';
  end if;

  v_rejected := false;
  begin
    perform public.claim_due_sandbox_jobs(10, 901);
  exception when invalid_parameter_value then
    v_rejected := true;
  end;
  if not v_rejected then
    raise exception 'Unbounded lease duration was accepted';
  end if;
end
$body$;

-- Verify actual row filtering under both disposable Auth identities.
set local role authenticated;
select set_config('request.jwt.claim.sub', '11111111-1111-4111-8111-111111111111', true);
do $body$
declare v_count integer;
begin
  select count(*) into v_count from public.sandbox_jobs;
  if v_count <> 1 then
    raise exception 'Tenant A RLS expected one own job, got %', v_count;
  end if;
end
$body$;
select set_config('request.jwt.claim.sub', '22222222-2222-4222-8222-222222222222', true);
do $body$
declare v_count integer;
begin
  select count(*) into v_count from public.sandbox_jobs;
  if v_count <> 1 then
    raise exception 'Tenant B RLS expected one own job, got %', v_count;
  end if;
end
$body$;
reset role;

-- Direct browser writes remain unavailable.
do $body$
begin
  if has_table_privilege('authenticated', 'public.sandbox_jobs', 'INSERT')
     or has_table_privilege('authenticated', 'public.sandbox_jobs', 'UPDATE')
     or has_table_privilege('authenticated', 'public.sandbox_jobs', 'DELETE') then
    raise exception 'Browser role unexpectedly has sandbox job write privileges';
  end if;
end
$body$;

rollback;
select 'sandbox durable job store smoke tests passed' as result;
