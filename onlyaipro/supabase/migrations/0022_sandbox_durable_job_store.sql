-- Durable sandbox job ledger and atomic cleanup leases.
-- Branch-only development migration. No hosted database is modified by this file.
-- Provider execution remains disabled until a provider and its security/cost gates
-- are separately approved.

create table public.sandbox_jobs (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references auth.users(id) on delete cascade,
  preview_id uuid,
  operation text not null default 'preview_cleanup'
    check (operation in ('preview_create','preview_cleanup')),
  provider_key text not null default 'unconfigured'
    check (provider_key ~ '^[a-z][a-z0-9_-]{1,63}$'),
  provider_job_id text,
  idempotency_key text not null
    check (char_length(idempotency_key) between 16 and 200),
  request_digest text not null
    check (request_digest ~ '^[a-f0-9]{64}$'),
  state text not null default 'queued'
    check (state in ('queued','starting','running','stopping','stopped','failed','expired','deleted')),
  template_digest text
    check (template_digest is null or template_digest ~ '^[a-f0-9]{64}$'),
  policy_version text not null default 'v1'
    check (char_length(policy_version) between 1 and 64),
  ttl_seconds integer not null default 300
    check (ttl_seconds between 60 and 3600),
  expires_at timestamptz not null,
  lease_token text,
  lease_until timestamptz,
  attempt_count integer not null default 0
    check (attempt_count between 0 and 8),
  next_attempt_at timestamptz not null default now(),
  failure_code text
    check (failure_code is null or failure_code ~ '^[a-z0-9_]{1,64}$'),
  evidence_digest text
    check (evidence_digest is null or evidence_digest ~ '^[a-f0-9]{64}$'),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  stopped_at timestamptz,
  deleted_at timestamptz,
  unique (tenant_id, operation, idempotency_key),
  check ((lease_token is null) = (lease_until is null)),
  check (provider_job_id is null or char_length(provider_job_id) between 1 and 256),
  check (state not in ('stopped') or stopped_at is not null),
  check (state not in ('deleted') or deleted_at is not null)
);

create unique index sandbox_jobs_provider_external_id_idx
  on public.sandbox_jobs(provider_key, provider_job_id)
  where provider_job_id is not null;
create index sandbox_jobs_tenant_created_idx
  on public.sandbox_jobs(tenant_id, created_at desc);
create index sandbox_jobs_cleanup_due_idx
  on public.sandbox_jobs(expires_at, next_attempt_at, lease_until)
  where state in ('running','stopping');

alter table public.sandbox_jobs enable row level security;
revoke all on public.sandbox_jobs from anon, authenticated;
grant select on public.sandbox_jobs to authenticated;

create policy "customers read their own sandbox jobs"
on public.sandbox_jobs for select to authenticated
using (tenant_id = (select auth.uid()));

-- Claims due cleanup work in one transaction. SKIP LOCKED prevents two janitors
-- from claiming the same row; no provider network call occurs inside this RPC.
create or replace function public.claim_due_sandbox_jobs(
  p_batch_size integer default 25,
  p_lease_seconds integer default 120
)
returns table (
  job_id uuid,
  provider_key text,
  provider_job_id text,
  attempt_count integer,
  lease_token text,
  lease_until timestamptz
)
language plpgsql
security definer
set search_path = pg_catalog, public, pg_temp
as $$
begin
  if p_batch_size is null or p_batch_size not between 1 and 100 then
    raise exception 'batch size must be between 1 and 100' using errcode = '22023';
  end if;
  if p_lease_seconds is null or p_lease_seconds not between 1 and 900 then
    raise exception 'lease duration must be between 1 and 900 seconds' using errcode = '22023';
  end if;

  return query
  with due as (
    select j.id
    from public.sandbox_jobs j
    where j.state in ('running','stopping')
      and j.expires_at <= clock_timestamp()
      and j.next_attempt_at <= clock_timestamp()
      and (j.lease_until is null or j.lease_until <= clock_timestamp())
      and j.attempt_count < 8
    order by j.expires_at, j.created_at, j.id
    for update skip locked
    limit p_batch_size
  ),
  claimed as (
    update public.sandbox_jobs j
    set state = 'stopping',
        lease_token = encode(gen_random_bytes(32), 'hex'),
        lease_until = clock_timestamp() + make_interval(secs => p_lease_seconds),
        attempt_count = j.attempt_count + 1,
        updated_at = clock_timestamp()
    from due
    where j.id = due.id
    returning j.id, j.provider_key, j.provider_job_id, j.attempt_count,
      j.lease_token, j.lease_until
  )
  select claimed.id, claimed.provider_key, claimed.provider_job_id,
    claimed.attempt_count, claimed.lease_token, claimed.lease_until
  from claimed;
end;
$$;

-- Record only allowlisted outcomes. A stale/expired lease cannot write results.
-- Retryable errors are represented by a short code, never raw provider payloads.
create or replace function public.record_sandbox_cleanup_result(
  p_job_id uuid,
  p_lease_token text,
  p_outcome text,
  p_failure_code text default null,
  p_retry_delay_seconds integer default 60
)
returns boolean
language plpgsql
security definer
set search_path = pg_catalog, public, pg_temp
as $$
declare
  v_attempt_count integer;
begin
  if p_job_id is null or p_lease_token is null
     or char_length(p_lease_token) < 32 or char_length(p_lease_token) > 256 then
    raise exception 'invalid lease identity' using errcode = '22023';
  end if;
  if p_outcome is null or p_outcome not in ('stopped','deleted','retry') then
    raise exception 'unsupported cleanup outcome' using errcode = '22023';
  end if;
  if p_retry_delay_seconds is null or p_retry_delay_seconds not between 1 and 86400 then
    raise exception 'retry delay must be between 1 and 86400 seconds' using errcode = '22023';
  end if;
  if p_failure_code is not null and p_failure_code not in (
    'provider_timeout',
    'provider_unavailable',
    'provider_rate_limited',
    'provider_not_found',
    'provider_cleanup_retry',
    'retry_limit_reached',
    'provider_unknown_outcome'
  ) then
    raise exception 'unsupported failure code' using errcode = '22023';
  end if;

  select j.attempt_count into v_attempt_count
  from public.sandbox_jobs j
  where j.id = p_job_id
    and j.lease_token = p_lease_token
    and j.lease_until > clock_timestamp()
    and j.state = 'stopping'
  for update;

  if not found then
    return false;
  end if;

  if p_outcome = 'stopped' then
    update public.sandbox_jobs
    set state = 'stopped', stopped_at = clock_timestamp(),
        lease_token = null, lease_until = null,
        failure_code = null, updated_at = clock_timestamp()
    where id = p_job_id and lease_token = p_lease_token;
  elsif p_outcome = 'deleted' then
    update public.sandbox_jobs
    set state = 'deleted', deleted_at = clock_timestamp(),
        lease_token = null, lease_until = null,
        failure_code = null, updated_at = clock_timestamp()
    where id = p_job_id and lease_token = p_lease_token;
  elsif v_attempt_count >= 8 then
    update public.sandbox_jobs
    set state = 'failed', lease_token = null, lease_until = null,
        failure_code = coalesce(p_failure_code, 'retry_limit_reached'),
        updated_at = clock_timestamp()
    where id = p_job_id and lease_token = p_lease_token;
  else
    update public.sandbox_jobs
    set state = 'stopping', lease_token = null, lease_until = null,
        next_attempt_at = clock_timestamp() + make_interval(secs => p_retry_delay_seconds),
        failure_code = coalesce(p_failure_code, 'provider_cleanup_retry'),
        updated_at = clock_timestamp()
    where id = p_job_id and lease_token = p_lease_token;
  end if;

  return true;
end;
$$;

revoke all on function public.claim_due_sandbox_jobs(integer, integer)
  from public, anon, authenticated;
revoke all on function public.record_sandbox_cleanup_result(uuid, text, text, text, integer)
  from public, anon, authenticated;
grant execute on function public.claim_due_sandbox_jobs(integer, integer) to service_role;
grant execute on function public.record_sandbox_cleanup_result(uuid, text, text, text, integer) to service_role;

comment on table public.sandbox_jobs is
  'Durable tenant-owned sandbox job ledger. Provider execution remains disabled until separately approved.';
comment on function public.claim_due_sandbox_jobs(integer, integer) is
  'Atomically claims a bounded batch of due cleanup jobs using FOR UPDATE SKIP LOCKED.';
