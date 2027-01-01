begin;

do $$
begin
  if to_regclass('public.customer_appointments') is null then
    raise exception 'Customer appointment ledger table is missing';
  end if;
  if not exists (
    select 1 from pg_constraint
    where conrelid = 'public.customer_appointments'::regclass
      and conname = 'customer_appointments_valid_interval'
      and convalidated
  ) then
    raise exception 'Appointment interval constraint is missing';
  end if;
  if has_function_privilege('anon',
    'public.request_customer_appointment(uuid,text,text,text,text,text,timestamptz,timestamptz,text)', 'EXECUTE')
     or has_function_privilege('authenticated',
    'public.request_customer_appointment(uuid,text,text,text,text,text,timestamptz,timestamptz,text)', 'EXECUTE') then
    raise exception 'Browser roles unexpectedly have appointment write RPC access';
  end if;
  if not has_function_privilege('service_role',
    'public.request_customer_appointment(uuid,text,text,text,text,text,timestamptz,timestamptz,text)', 'EXECUTE') then
    raise exception 'service_role is missing appointment request RPC access';
  end if;
end
$$;

insert into auth.users (id) values
  ('cccccccc-cccc-4ccc-8ccc-cccccccccccc'),
  ('dddddddd-dddd-4ddd-8ddd-dddddddddddd');

set local role service_role;

do $ledger_smoke$
declare
  v_first jsonb;
  v_replay jsonb;
  v_second jsonb;
  v_other_owner jsonb;
  v_id uuid;
  v_second_id uuid;
  v_rejected boolean;
  v_cancel jsonb;
  v_cancel_again jsonb;
begin
  v_first := public.request_customer_appointment(
    'cccccccc-cccc-4ccc-8ccc-cccccccccccc',
    'consultation', 'staff-1', 'Synthetic Customer', 'customer@example.test',
    'Africa/Tunis', '2027-02-01 09:00:00+00', '2027-02-01 09:30:00+00', 'smoke-key-0001'
  );
  v_id := (v_first->'appointment'->>'id')::uuid;
  if v_first->>'replayed' <> 'false'
     or v_first->'appointment'->>'status' <> 'requested' then
    raise exception 'Initial appointment request was not recorded as requested';
  end if;

  v_replay := public.request_customer_appointment(
    'cccccccc-cccc-4ccc-8ccc-cccccccccccc',
    'consultation', 'staff-1', 'Synthetic Customer', 'customer@example.test',
    'Africa/Tunis', '2027-02-01 09:00:00+00', '2027-02-01 09:30:00+00', 'smoke-key-0001'
  );
  if v_replay->>'replayed' <> 'true'
     or (v_replay->'appointment'->>'id')::uuid <> v_id then
    raise exception 'Same-payload idempotency replay did not return original request';
  end if;

  v_rejected := false;
  begin
    perform public.request_customer_appointment(
      'cccccccc-cccc-4ccc-8ccc-cccccccccccc',
      'consultation', 'staff-1', 'Different Customer', 'different@example.test',
      'Africa/Tunis', '2027-02-01 09:00:00+00', '2027-02-01 09:30:00+00', 'smoke-key-0001'
    );
  exception when unique_violation then
    v_rejected := true;
  end;
  if not v_rejected then raise exception 'Idempotency key reuse with different payload was accepted'; end if;

  v_rejected := false;
  begin
    perform public.request_customer_appointment(
      'cccccccc-cccc-4ccc-8ccc-cccccccccccc',
      'consultation', 'staff-1', 'Overlap Customer', 'overlap@example.test',
      'Africa/Tunis', '2027-02-01 09:15:00+00', '2027-02-01 09:45:00+00', 'smoke-key-0002'
    );
  exception when exclusion_violation then
    v_rejected := true;
  end;
  if not v_rejected then raise exception 'Overlapping appointment request was accepted'; end if;

  v_second := public.request_customer_appointment(
    'cccccccc-cccc-4ccc-8ccc-cccccccccccc',
    'consultation', 'staff-1', 'Second Customer', 'second@example.test',
    'Africa/Tunis', '2027-02-01 10:00:00+00', '2027-02-01 10:30:00+00', 'smoke-key-0003'
  );
  v_second_id := (v_second->'appointment'->>'id')::uuid;

  v_other_owner := public.request_customer_appointment(
    'dddddddd-dddd-4ddd-8ddd-dddddddddddd',
    'consultation', 'staff-1', 'Other Owner', 'other@example.test',
    'Africa/Tunis', '2027-02-01 09:00:00+00', '2027-02-01 09:30:00+00', 'other-key-0001'
  );
  if v_other_owner->'appointment'->>'status' <> 'requested' then
    raise exception 'A separate customer should have an independent resource namespace';
  end if;

  v_rejected := false;
  begin
    perform public.reschedule_customer_appointment(
      'cccccccc-cccc-4ccc-8ccc-cccccccccccc', v_id,
      '2027-02-01 10:15:00+00', '2027-02-01 10:45:00+00'
    );
  exception when exclusion_violation then
    v_rejected := true;
  end;
  if not v_rejected then raise exception 'Reschedule into occupied slot was accepted'; end if;

  perform public.reschedule_customer_appointment(
    'cccccccc-cccc-4ccc-8ccc-cccccccccccc', v_id,
    '2027-02-01 11:00:00+00', '2027-02-01 11:30:00+00'
  );

  v_rejected := false;
  begin
    perform public.cancel_customer_appointment(
      'dddddddd-dddd-4ddd-8ddd-dddddddddddd', v_id
    );
  exception when no_data_found then
    v_rejected := true;
  end;
  if not v_rejected then raise exception 'Cross-owner cancellation did not fail as not found'; end if;

  v_cancel := public.cancel_customer_appointment(
    'cccccccc-cccc-4ccc-8ccc-cccccccccccc', v_id
  );
  if v_cancel->'appointment'->>'status' <> 'cancelled'
     or v_cancel->>'already_cancelled' <> 'false' then
    raise exception 'Cancellation did not record a first cancellation';
  end if;
  v_cancel_again := public.cancel_customer_appointment(
    'cccccccc-cccc-4ccc-8ccc-cccccccccccc', v_id
  );
  if v_cancel_again->>'already_cancelled' <> 'true' then
    raise exception 'Repeated cancellation was not idempotent';
  end if;

  -- Cancellation releases the interval for a fresh request.
  perform public.request_customer_appointment(
    'cccccccc-cccc-4ccc-8ccc-cccccccccccc',
    'consultation', 'staff-1', 'Replacement Customer', 'replacement@example.test',
    'Africa/Tunis', '2027-02-01 11:00:00+00', '2027-02-01 11:30:00+00', 'smoke-key-0004'
  );

  v_rejected := false;
  begin
    perform public.request_customer_appointment(
      'cccccccc-cccc-4ccc-8ccc-cccccccccccc',
      'consultation', 'staff-1', 'Bad Zone', 'badzone@example.test',
      'Mars/Olympus', '2027-02-01 13:00:00+00', '2027-02-01 13:30:00+00', 'smoke-key-0005'
    );
  exception when invalid_parameter_value then
    v_rejected := true;
  end;
  if not v_rejected then raise exception 'Invalid IANA timezone was accepted'; end if;

  v_rejected := false;
  begin
    perform public.request_customer_appointment(
      'cccccccc-cccc-4ccc-8ccc-cccccccccccc',
      'consultation', 'staff-1', 'Past Slot', 'past@example.test',
      'Africa/Tunis', '2020-02-01 13:00:00+00', '2020-02-01 13:30:00+00', 'smoke-key-0006'
    );
  exception when invalid_parameter_value then
    v_rejected := true;
  end;
  if not v_rejected then raise exception 'Past appointment request was accepted'; end if;
end
$ledger_smoke$;

reset role;
set local role authenticated;
select set_config('request.jwt.claim.sub', 'cccccccc-cccc-4ccc-8ccc-cccccccccccc', true);
do $$
declare v_count integer;
begin
  select count(*) into v_count from public.customer_appointments;
  if v_count <> 3 then
    raise exception 'Owner A should see exactly 3 appointment requests, got %', v_count;
  end if;
end
$$;

select set_config('request.jwt.claim.sub', 'dddddddd-dddd-4ddd-8ddd-dddddddddddd', true);
do $$
declare v_count integer;
begin
  select count(*) into v_count from public.customer_appointments;
  if v_count <> 1 then
    raise exception 'Owner B should see only their own appointment request, got %', v_count;
  end if;
end
$$;

rollback;
