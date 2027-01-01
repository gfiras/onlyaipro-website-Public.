-- Customer-owned appointment request ledger.
-- Non-production migration proposal: do not apply to hosted Supabase without approval.
-- This ledger records requests only; it does not assert that an external calendar confirmed them.

create or replace function public.is_valid_iana_timezone(p_timezone text)
returns boolean
language sql
stable
set search_path = ''
as $timezone_check$
  select exists (
    select 1 from pg_catalog.pg_timezone_names tz where tz.name = p_timezone
  );
$timezone_check$;

create table public.customer_appointments (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  service_code text not null check (char_length(service_code) between 2 and 120),
  resource_key text not null check (char_length(resource_key) between 2 and 160),
  customer_name text not null check (char_length(btrim(customer_name)) between 1 and 160),
  customer_email text not null check (customer_email ~* '^[^[:space:]@]+@[^[:space:]@]+[.][^[:space:]@]+$'),
  business_time_zone text not null,
  starts_at timestamptz not null,
  ends_at timestamptz not null,
  status text not null default 'requested'
    check (status in ('requested','confirmed','cancelled')),
  booking_consent_at timestamptz not null default now(),
  idempotency_key text not null check (idempotency_key ~ '^[A-Za-z0-9._:-]{8,128}$'),
  provider_reference text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  cancelled_at timestamptz,
  constraint customer_appointments_valid_interval check (ends_at > starts_at),
  constraint customer_appointments_valid_timezone check (public.is_valid_iana_timezone(business_time_zone)),
  constraint customer_appointments_cancel_audit check (
    (status = 'cancelled' and cancelled_at is not null)
    or (status <> 'cancelled' and cancelled_at is null)
  ),
  unique (user_id, idempotency_key)
);

create index customer_appointments_owner_schedule_idx
  on public.customer_appointments(user_id, resource_key, starts_at)
  where status in ('requested','confirmed');

alter table public.customer_appointments enable row level security;
revoke all on public.customer_appointments from anon, authenticated;
grant select on public.customer_appointments to authenticated;
grant select, insert, update on public.customer_appointments to service_role;

create policy "customers read their own appointment requests"
on public.customer_appointments for select to authenticated
using (user_id = (select auth.uid()));

create or replace function public.request_customer_appointment(
  p_user_id uuid,
  p_service_code text,
  p_resource_key text,
  p_customer_name text,
  p_customer_email text,
  p_business_time_zone text,
  p_starts_at timestamptz,
  p_ends_at timestamptz,
  p_idempotency_key text
)
returns jsonb
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_existing public.customer_appointments%rowtype;
  v_created public.customer_appointments%rowtype;
begin
  if p_user_id is null
     or nullif(btrim(p_service_code), '') is null
     or nullif(btrim(p_resource_key), '') is null
     or nullif(btrim(p_customer_name), '') is null
     or p_customer_email is null
     or p_customer_email !~* '^[^[:space:]@]+@[^[:space:]@]+[.][^[:space:]@]+$'
     or p_starts_at is null or p_starts_at <= pg_catalog.now()
     or p_ends_at is null or p_ends_at <= p_starts_at
     or p_business_time_zone is null
     or not public.is_valid_iana_timezone(p_business_time_zone)
     or p_idempotency_key is null
     or p_idempotency_key !~ '^[A-Za-z0-9._:-]{8,128}$' then
    raise exception 'Invalid appointment request' using errcode = '22023';
  end if;

  -- Serialize overlapping requests for the same customer-owned resource.
  perform pg_catalog.pg_advisory_xact_lock(
    pg_catalog.hashtextextended(p_user_id::text || ':' || btrim(p_resource_key), 0)
  );

  select * into v_existing
  from public.customer_appointments
  where user_id = p_user_id and idempotency_key = p_idempotency_key
  for update;

  if found then
    if v_existing.service_code <> btrim(p_service_code)
       or v_existing.resource_key <> btrim(p_resource_key)
       or v_existing.customer_name <> btrim(p_customer_name)
       or lower(v_existing.customer_email) <> lower(btrim(p_customer_email))
       or v_existing.business_time_zone <> p_business_time_zone
       or v_existing.starts_at <> p_starts_at
       or v_existing.ends_at <> p_ends_at then
      raise exception 'Idempotency key already used for a different appointment request'
        using errcode = '23505';
    end if;
    return jsonb_build_object('appointment', to_jsonb(v_existing), 'replayed', true);
  end if;

  if exists (
    select 1 from public.customer_appointments a
    where a.user_id = p_user_id
      and a.resource_key = btrim(p_resource_key)
      and a.status in ('requested','confirmed')
      and tstzrange(a.starts_at, a.ends_at, '[)') && tstzrange(p_starts_at, p_ends_at, '[)')
  ) then
    raise exception 'Requested appointment slot is no longer available'
      using errcode = '23P01';
  end if;

  insert into public.customer_appointments (
    user_id, service_code, resource_key, customer_name, customer_email,
    business_time_zone, starts_at, ends_at, idempotency_key, status
  ) values (
    p_user_id, btrim(p_service_code), btrim(p_resource_key), btrim(p_customer_name),
    lower(btrim(p_customer_email)), p_business_time_zone, p_starts_at, p_ends_at,
    p_idempotency_key, 'requested'
  )
  returning * into v_created;

  return jsonb_build_object('appointment', to_jsonb(v_created), 'replayed', false);
end;
$$;

create or replace function public.reschedule_customer_appointment(
  p_user_id uuid,
  p_appointment_id uuid,
  p_starts_at timestamptz,
  p_ends_at timestamptz
)
returns jsonb
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_appointment public.customer_appointments%rowtype;
begin
  if p_user_id is null or p_appointment_id is null
     or p_starts_at is null or p_starts_at <= pg_catalog.now()
     or p_ends_at is null or p_ends_at <= p_starts_at then
    raise exception 'Invalid appointment reschedule request' using errcode = '22023';
  end if;

  select * into v_appointment
  from public.customer_appointments
  where id = p_appointment_id and user_id = p_user_id
  for update;

  if not found then
    raise exception 'Appointment not found' using errcode = 'P0002';
  end if;
  if v_appointment.status = 'cancelled' then
    raise exception 'Cancelled appointment cannot be rescheduled' using errcode = '55000';
  end if;

  perform pg_catalog.pg_advisory_xact_lock(
    pg_catalog.hashtextextended(p_user_id::text || ':' || v_appointment.resource_key, 0)
  );

  if exists (
    select 1 from public.customer_appointments a
    where a.user_id = p_user_id
      and a.resource_key = v_appointment.resource_key
      and a.id <> p_appointment_id
      and a.status in ('requested','confirmed')
      and tstzrange(a.starts_at, a.ends_at, '[)') && tstzrange(p_starts_at, p_ends_at, '[)')
  ) then
    raise exception 'Requested appointment slot is no longer available'
      using errcode = '23P01';
  end if;

  update public.customer_appointments
  set starts_at = p_starts_at, ends_at = p_ends_at, updated_at = now()
  where id = p_appointment_id
  returning * into v_appointment;

  return jsonb_build_object('appointment', to_jsonb(v_appointment));
end;
$$;

create or replace function public.cancel_customer_appointment(
  p_user_id uuid,
  p_appointment_id uuid
)
returns jsonb
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_appointment public.customer_appointments%rowtype;
  v_already_cancelled boolean;
begin
  if p_user_id is null or p_appointment_id is null then
    raise exception 'User and appointment are required' using errcode = '22023';
  end if;

  select * into v_appointment
  from public.customer_appointments
  where id = p_appointment_id and user_id = p_user_id
  for update;

  if not found then
    raise exception 'Appointment not found' using errcode = 'P0002';
  end if;

  v_already_cancelled := v_appointment.status = 'cancelled';
  if not v_already_cancelled then
    update public.customer_appointments
    set status = 'cancelled', cancelled_at = now(), updated_at = now()
    where id = p_appointment_id
    returning * into v_appointment;
  end if;

  return jsonb_build_object('appointment', to_jsonb(v_appointment), 'already_cancelled', v_already_cancelled);
end;
$$;

revoke all on function public.request_customer_appointment(uuid,text,text,text,text,text,timestamptz,timestamptz,text) from public, anon, authenticated;
revoke all on function public.reschedule_customer_appointment(uuid,uuid,timestamptz,timestamptz) from public, anon, authenticated;
revoke all on function public.cancel_customer_appointment(uuid,uuid) from public, anon, authenticated;
grant execute on function public.request_customer_appointment(uuid,text,text,text,text,text,timestamptz,timestamptz,text) to service_role;
grant execute on function public.reschedule_customer_appointment(uuid,uuid,timestamptz,timestamptz) to service_role;
grant execute on function public.cancel_customer_appointment(uuid,uuid) to service_role;

comment on table public.customer_appointments is
  'Customer-owned appointment request ledger. Status requested is not external calendar confirmation; provider integration must reconcile before confirmed.';

revoke all on function public.is_valid_iana_timezone(text) from public, anon, authenticated;
grant execute on function public.is_valid_iana_timezone(text) to service_role;
