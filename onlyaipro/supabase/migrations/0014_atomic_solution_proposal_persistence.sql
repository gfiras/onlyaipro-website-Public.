-- Persist a complete set of solution proposals atomically.
-- This function is intentionally branch-only until separately reviewed and
-- approved for application to the hosted database.

create or replace function public.persist_solution_proposals(
  p_request_id uuid,
  p_user_id uuid,
  p_proposals jsonb
)
returns jsonb
language plpgsql
security invoker
set search_path = public, pg_temp
as $$
declare
  v_request_status text;
  v_option jsonb;
  v_proposal_id uuid;
  v_item jsonb;
  v_result jsonb := '[]'::jsonb;
begin
  if p_request_id is null or p_user_id is null
     or jsonb_typeof(p_proposals) is distinct from 'array'
     or (case
          when jsonb_typeof(p_proposals) = 'array'
            then jsonb_array_length(p_proposals) not between 1 and 3
          else true
        end) then
    raise exception 'Invalid proposal persistence input' using errcode = '22023';
  end if;

  -- Serialize proposal generation for a request and reject stale lifecycle
  -- transitions before changing any proposal or line-item rows.
  select status into v_request_status
  from public.customer_requests
  where id = p_request_id and user_id = p_user_id
  for update;

  if not found then
    raise exception 'Customer request not found' using errcode = 'P0002';
  end if;
  if v_request_status not in ('intake', 'clarifying') then
    raise exception 'Customer request is no longer editable for proposal generation' using errcode = '55000';
  end if;

  for v_option in select value from jsonb_array_elements(p_proposals)
  loop
    if v_option->>'option_key' is null
       or v_option->>'option_key' not in ('starter', 'balanced', 'advanced')
       or jsonb_typeof(v_option->'lines') is distinct from 'array'
       or (case
            when jsonb_typeof(v_option->'lines') = 'array'
              then jsonb_array_length(v_option->'lines') < 1
            else true
          end) then
      raise exception 'Invalid proposal option or line items' using errcode = '22023';
    end if;

    insert into public.solution_proposals (
      request_id, user_id, option_key, title, summary, scope, tool_ids,
      estimated_days_min, estimated_days_max, currency,
      total_setup_amount, recurring_monthly_amount, annual_billed_total,
      cost_status, assumptions, exclusions, status
    ) values (
      p_request_id,
      p_user_id,
      v_option->>'option_key',
      v_option->>'title',
      v_option->>'summary',
      coalesce(v_option->'scope', '[]'::jsonb),
      coalesce((
        select array_agg(value::uuid)
        from jsonb_array_elements_text(coalesce(v_option->'tool_ids', '[]'::jsonb))
      ), '{}'::uuid[]),
      nullif(v_option->>'estimated_days_min', '')::integer,
      nullif(v_option->>'estimated_days_max', '')::integer,
      coalesce(v_option->>'currency', 'USD'),
      (v_option->>'total_setup_amount')::numeric,
      (v_option->>'recurring_monthly_amount')::numeric,
      (v_option->>'annual_billed_total')::numeric,
      'needs_verification',
      coalesce(v_option->'assumptions', '[]'::jsonb),
      coalesce(v_option->'exclusions', '[]'::jsonb),
      'draft'
    )
    on conflict (request_id, option_key) do update set
      title = excluded.title,
      summary = excluded.summary,
      scope = excluded.scope,
      tool_ids = excluded.tool_ids,
      estimated_days_min = excluded.estimated_days_min,
      estimated_days_max = excluded.estimated_days_max,
      currency = excluded.currency,
      total_setup_amount = excluded.total_setup_amount,
      recurring_monthly_amount = excluded.recurring_monthly_amount,
      annual_billed_total = excluded.annual_billed_total,
      cost_status = 'needs_verification',
      assumptions = excluded.assumptions,
      exclusions = excluded.exclusions,
      status = 'draft'
    where public.solution_proposals.status in ('draft', 'presented')
    returning id into v_proposal_id;

    if v_proposal_id is null then
      raise exception 'Existing proposal is no longer replaceable' using errcode = '55000';
    end if;

    delete from public.proposal_line_items
    where proposal_id = v_proposal_id;

    insert into public.proposal_line_items (
      proposal_id, tool_id, line_type, title, provider_name, amount,
      currency, billing_interval, verification, source_url
    )
    select
      v_proposal_id,
      item.tool_id,
      item.line_type,
      item.title,
      item.provider_name,
      item.amount,
      item.currency,
      item.billing_interval,
      item.verification,
      item.source_url
    from jsonb_to_recordset(v_option->'lines') as item(
      tool_id uuid,
      line_type text,
      title text,
      provider_name text,
      amount numeric,
      currency text,
      billing_interval text,
      verification text,
      source_url text
    );

    update public.solution_proposals
    set cost_status = 'verified', status = 'presented'
    where id = v_proposal_id and request_id = p_request_id and user_id = p_user_id;

    select jsonb_build_object(
      'id', proposal.id,
      'option_key', proposal.option_key,
      'title', proposal.title,
      'summary', proposal.summary,
      'estimated_days_min', proposal.estimated_days_min,
      'estimated_days_max', proposal.estimated_days_max,
      'currency', proposal.currency,
      'total_setup_amount', proposal.total_setup_amount,
      'recurring_monthly_amount', proposal.recurring_monthly_amount,
      'annual_billed_total', proposal.annual_billed_total,
      'cost_status', proposal.cost_status,
      'status', proposal.status,
      'lines', coalesce((
        select jsonb_agg(jsonb_build_object(
          'id', line.id,
          'line_type', line.line_type,
          'title', line.title,
          'provider_name', line.provider_name,
          'amount', line.amount,
          'currency', line.currency,
          'billing_interval', line.billing_interval,
          'verification', line.verification,
          'source_url', line.source_url
        ) order by line.created_at, line.id)
        from public.proposal_line_items line
        where line.proposal_id = proposal.id
      ), '[]'::jsonb)
    ) into v_item
    from public.solution_proposals proposal
    where proposal.id = v_proposal_id;

    v_result := v_result || jsonb_build_array(v_item);
    v_proposal_id := null;
  end loop;

  update public.customer_requests
  set status = 'proposed', updated_at = now()
  where id = p_request_id and user_id = p_user_id
    and status in ('intake', 'clarifying');

  if not found then
    raise exception 'Customer request lifecycle changed during proposal persistence' using errcode = '55000';
  end if;

  return jsonb_build_object('status', 'proposed', 'proposals', v_result);
end;
$$;

revoke all on function public.persist_solution_proposals(uuid, uuid, jsonb)
  from public, anon, authenticated;
grant execute on function public.persist_solution_proposals(uuid, uuid, jsonb)
  to service_role;


-- Atomically claim a presented proposal and create its pending preview record.
create or replace function public.select_solution_proposal(
  p_proposal_id uuid,
  p_user_id uuid
)
returns jsonb
language plpgsql
security invoker
set search_path = public, pg_temp
as $$
declare
  v_request_id uuid;
  v_request_status text;
  v_proposal_status text;
  v_cost_status text;
  v_preview jsonb;
begin
  if p_proposal_id is null or p_user_id is null then
    raise exception 'Invalid proposal selection input' using errcode = '22023';
  end if;

  -- Resolve the request, then lock it first so competing selections of
  -- different options for the same request are serialized consistently.
  select request_id into v_request_id
  from public.solution_proposals
  where id = p_proposal_id and user_id = p_user_id;
  if not found then
    raise exception 'Proposal not found' using errcode = 'P0002';
  end if;

  select status into v_request_status
  from public.customer_requests
  where id = v_request_id and user_id = p_user_id
  for update;
  if not found then
    raise exception 'Customer request not found' using errcode = 'P0002';
  end if;
  if v_request_status <> 'proposed' then
    raise exception 'Customer request is no longer open for selection' using errcode = '55000';
  end if;

  select status, cost_status into v_proposal_status, v_cost_status
  from public.solution_proposals
  where id = p_proposal_id and request_id = v_request_id and user_id = p_user_id
  for update;
  if not found then
    raise exception 'Proposal not found' using errcode = 'P0002';
  end if;
  if v_proposal_status <> 'presented' or v_cost_status <> 'verified' then
    raise exception 'Only a verified presented proposal can be selected' using errcode = '55000';
  end if;

  update public.solution_proposals
  set status = 'selected'
  where id = p_proposal_id and user_id = p_user_id;

  insert into public.solution_previews (
    proposal_id, request_id, user_id, status, test_report, limitations
  ) values (
    p_proposal_id,
    v_request_id,
    p_user_id,
    'not_started',
    jsonb_build_object('status', 'pending', 'note', 'A sandbox preview must be configured and tested before payment is enabled.'),
    jsonb_build_array('No payment is available until a working preview and acceptance checks are recorded.')
  ) returning jsonb_build_object(
    'id', id,
    'status', status,
    'test_report', test_report,
    'limitations', limitations
  ) into v_preview;

  update public.customer_requests
  set status = 'selected', updated_at = now()
  where id = v_request_id and user_id = p_user_id and status = 'proposed';
  if not found then
    raise exception 'Customer request selection state changed' using errcode = '55000';
  end if;

  return jsonb_build_object(
    'ok', true,
    'selected_proposal_id', p_proposal_id,
    'preview', v_preview,
    'payment_enabled', false,
    'message', 'Your preferred option is saved. The pre-payment preview is not ready yet, so no payment or purchase can proceed.'
  );
end;
$$;

revoke all on function public.select_solution_proposal(uuid, uuid)
  from public, anon, authenticated;
grant execute on function public.select_solution_proposal(uuid, uuid)
  to service_role;
