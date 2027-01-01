-- Disposable PostgreSQL smoke tests for the Solution Studio transaction RPCs.
-- Run only against the ephemeral PostgreSQL service in GitHub Actions.

insert into auth.users (id) values
  ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'),
  ('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb');

insert into public.tools (id, slug, status, verification)
values ('cccccccc-cccc-4ccc-8ccc-cccccccccccc', 'rpc-smoke-test-tool', 'published', 'verified');

insert into public.customer_requests (
  id, user_id, locale, request_title, request_description, ai_processing_consent, status
) values
  ('dddddddd-dddd-4ddd-8ddd-dddddddddddd', 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
   'en', 'Owner A request', 'Synthetic request used for isolated SQL transaction tests.', true, 'intake'),
  ('eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee', 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',
   'en', 'Owner B request', 'Synthetic request used for isolated SQL transaction tests.', true, 'intake');

-- A later invalid option must roll back the earlier valid option in the same call.
do $$
declare
  v_failed boolean := false;
begin
  begin
    perform public.persist_solution_proposals(
      'eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee',
      'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',
      jsonb_build_array(
        jsonb_build_object(
          'option_key', 'starter', 'title', 'Synthetic starter', 'summary', 'Valid first option',
          'tool_ids', jsonb_build_array('cccccccc-cccc-4ccc-8ccc-cccccccccccc'),
          'estimated_days_min', 1, 'estimated_days_max', 2, 'currency', 'USD',
          'total_setup_amount', 99, 'recurring_monthly_amount', 12, 'annual_billed_total', 144,
          'lines', jsonb_build_array(
            jsonb_build_object('tool_id', 'cccccccc-cccc-4ccc-8ccc-cccccccccccc',
              'line_type', 'third_party_tool', 'title', 'Synthetic vendor plan',
              'provider_name', 'Synthetic provider', 'amount', 12, 'currency', 'USD',
              'billing_interval', 'month', 'verification', 'verified',
              'source_url', 'https://example.test/pricing'),
            jsonb_build_object('tool_id', null, 'line_type', 'setup', 'title', 'Synthetic setup',
              'provider_name', 'OnlyAiPro', 'amount', 99, 'currency', 'USD',
              'billing_interval', 'one_time', 'verification', 'verified', 'source_url', null)
          )
        ),
        jsonb_build_object('option_key', 'not-a-tier', 'lines', jsonb_build_array(jsonb_build_object('title', 'bad')))
      )
    );
  exception when others then
    v_failed := true;
  end;
  if not v_failed then raise exception 'Expected invalid second option to abort proposal transaction'; end if;
  if exists (select 1 from public.solution_proposals where request_id = 'eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee') then
    raise exception 'Proposal transaction left a partial proposal behind';
  end if;
  if (select status from public.customer_requests where id = 'eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee') <> 'intake' then
    raise exception 'Failed proposal transaction changed request lifecycle';
  end if;
end
$$;

-- Malformed JSON scalar input must fail as a controlled validation error.
do $block$
declare
  v_failed boolean := false;
begin
  begin
    perform public.persist_solution_proposals(
      'eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee',
      'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',
      '"not-an-array"'::jsonb
    );
  exception when sqlstate '22023' then
    v_failed := true;
  end;
  if not v_failed then raise exception 'Malformed proposal payload was not rejected with a validation error'; end if;
end
$block$;

-- Cross-owner calls must not expose or mutate another customer's request.
do $$
declare
  v_failed boolean := false;
begin
  begin
    perform public.persist_solution_proposals(
      'dddddddd-dddd-4ddd-8ddd-dddddddddddd',
      'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',
      '[{"option_key":"starter","lines":[{"title":"synthetic"}]}]'::jsonb
    );
  exception when sqlstate 'P0002' then
    v_failed := true;
  end;
  if not v_failed then raise exception 'Cross-owner proposal persistence was not rejected'; end if;
end
$$;

-- A valid proposal is committed as one complete set with the request transition.
do $$
declare
  v_result jsonb;
  v_proposal_id uuid;
begin
  v_result := public.persist_solution_proposals(
    'dddddddd-dddd-4ddd-8ddd-dddddddddddd',
    'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
    jsonb_build_array(jsonb_build_object(
      'option_key', 'starter', 'title', 'Synthetic starter', 'summary', 'Synthetic verified option',
      'scope', jsonb_build_array(jsonb_build_object('role', 'booking')),
      'tool_ids', jsonb_build_array('cccccccc-cccc-4ccc-8ccc-cccccccccccc'),
      'estimated_days_min', 1, 'estimated_days_max', 2, 'currency', 'USD',
      'total_setup_amount', 99, 'recurring_monthly_amount', 12, 'annual_billed_total', 144,
      'assumptions', jsonb_build_array('Synthetic data only'),
      'exclusions', jsonb_build_array('No purchase'),
      'lines', jsonb_build_array(
        jsonb_build_object('tool_id', 'cccccccc-cccc-4ccc-8ccc-cccccccccccc',
          'line_type', 'third_party_tool', 'title', 'Synthetic vendor plan',
          'provider_name', 'Synthetic provider', 'amount', 12, 'currency', 'USD',
          'billing_interval', 'month', 'verification', 'verified',
          'source_url', 'https://example.test/pricing'),
        jsonb_build_object('tool_id', null, 'line_type', 'setup', 'title', 'Synthetic setup',
          'provider_name', 'OnlyAiPro', 'amount', 99, 'currency', 'USD',
          'billing_interval', 'one_time', 'verification', 'verified', 'source_url', null)
      )
    ))
  );
  if v_result->>'status' <> 'proposed' or jsonb_array_length(v_result->'proposals') <> 1 then
    raise exception 'Valid proposal persistence returned an unexpected result';
  end if;
  v_proposal_id := (v_result->'proposals'->0->>'id')::uuid;
  if (select status from public.customer_requests where id = 'dddddddd-dddd-4ddd-8ddd-dddddddddddd') <> 'proposed' then
    raise exception 'Valid proposal did not transition request to proposed';
  end if;
  if (select count(*) from public.proposal_line_items where proposal_id = v_proposal_id) <> 2 then
    raise exception 'Valid proposal did not persist all line items';
  end if;
  if (select status from public.solution_proposals where id = v_proposal_id) <> 'presented' then
    raise exception 'Valid proposal was not presented';
  end if;
end
$$;

-- Selection and preview creation are a single transaction; payment stays disabled.
do $$
declare
  v_proposal_id uuid;
  v_result jsonb;
begin
  select id into v_proposal_id from public.solution_proposals
  where request_id = 'dddddddd-dddd-4ddd-8ddd-dddddddddddd' and option_key = 'starter';

  v_result := public.select_solution_proposal(
    v_proposal_id,
    'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'
  );
  if v_result->>'ok' <> 'true' or v_result->>'payment_enabled' <> 'false' then
    raise exception 'Selection result did not preserve the payment approval gate';
  end if;
  if v_result->'preview'->>'status' <> 'not_started' then
    raise exception 'Selection did not create a pending preview record';
  end if;
  if (select status from public.customer_requests where id = 'dddddddd-dddd-4ddd-8ddd-dddddddddddd') <> 'selected' then
    raise exception 'Selection did not transition request to selected';
  end if;
  if (select status from public.solution_proposals where id = v_proposal_id) <> 'selected' then
    raise exception 'Selection did not mark proposal selected';
  end if;
  if (select count(*) from public.solution_previews where proposal_id = v_proposal_id) <> 1 then
    raise exception 'Selection did not create exactly one preview';
  end if;
end
$$;

-- Create one synthetic project for Account A to cover the final lifecycle table.
insert into public.customer_projects (request_id, proposal_id, user_id, project_name, status)
select proposal.request_id, proposal.id, proposal.user_id, 'Synthetic Account A project', 'awaiting_approval'
from public.solution_proposals proposal
where proposal.request_id = 'dddddddd-dddd-4ddd-8ddd-dddddddddddd'
  and proposal.option_key = 'starter';

-- A second selection attempt and a cross-owner selection must fail without new previews.
do $$
declare
  v_proposal_id uuid;
  v_failed boolean := false;
begin
  select id into v_proposal_id from public.solution_proposals
  where request_id = 'dddddddd-dddd-4ddd-8ddd-dddddddddddd' and option_key = 'starter';
  begin
    perform public.select_solution_proposal(v_proposal_id, 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa');
  exception when sqlstate '55000' then
    v_failed := true;
  end;
  if not v_failed then raise exception 'Duplicate selection was not rejected'; end if;

  v_failed := false;
  begin
    perform public.select_solution_proposal(v_proposal_id, 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb');
  exception when sqlstate 'P0002' then
    v_failed := true;
  end;
  if not v_failed then raise exception 'Cross-owner selection was not rejected'; end if;

  if (select count(*) from public.solution_previews where proposal_id = v_proposal_id) <> 1 then
    raise exception 'Rejected selection created an extra preview';
  end if;
end
$$;

-- Browser roles cannot invoke the service-only transaction functions.
do $$
begin
  if has_function_privilege('anon', 'public.persist_solution_proposals(uuid,uuid,jsonb)', 'EXECUTE') then
    raise exception 'anon unexpectedly has proposal RPC execute privilege';
  end if;
  if has_function_privilege('authenticated', 'public.select_solution_proposal(uuid,uuid)', 'EXECUTE') then
    raise exception 'authenticated unexpectedly has selection RPC execute privilege';
  end if;
  if not has_function_privilege('service_role', 'public.persist_solution_proposals(uuid,uuid,jsonb)', 'EXECUTE') then
    raise exception 'service_role is missing proposal RPC execute privilege';
  end if;
end
$$;

select 'atomic Solution Studio RPC smoke tests passed' as result;

-- Verify the authenticated RLS boundary for two synthetic customer identities.
begin;
set local role authenticated;
select set_config('request.jwt.claim.sub', 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', true);
do $$
declare
  v_requests integer;
  v_proposals integer;
  v_lines integer;
  v_previews integer;
  v_projects integer;
begin
  select count(*) into v_requests from public.customer_requests;
  select count(*) into v_proposals from public.solution_proposals;
  select count(*) into v_lines from public.proposal_line_items;
  select count(*) into v_previews from public.solution_previews;
  select count(*) into v_projects from public.customer_projects;
  if v_requests <> 1 or v_proposals <> 1 or v_lines <> 2 or v_previews <> 1 or v_projects <> 1 then
    raise exception 'Owner A RLS visibility mismatch: requests %, proposals %, lines %, previews %, projects %',
      v_requests, v_proposals, v_lines, v_previews, v_projects;
  end if;
end
$$;
select set_config('request.jwt.claim.sub', 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb', true);
do $$
declare
  v_requests integer;
  v_proposals integer;
  v_lines integer;
  v_previews integer;
  v_projects integer;
begin
  select count(*) into v_requests from public.customer_requests;
  select count(*) into v_proposals from public.solution_proposals;
  select count(*) into v_lines from public.proposal_line_items;
  select count(*) into v_previews from public.solution_previews;
  select count(*) into v_projects from public.customer_projects;
  if v_requests <> 1 or v_proposals <> 0 or v_lines <> 0 or v_previews <> 0 or v_projects <> 0 then
    raise exception 'Owner B RLS isolation mismatch: requests %, proposals %, lines %, previews %, projects %',
      v_requests, v_proposals, v_lines, v_previews, v_projects;
  end if;
end
$$;

-- Browser roles must have no write grants on any customer lifecycle table.
do $$
declare
  table_name text;
begin
  foreach table_name in array array[
    'customer_requests',
    'solution_proposals',
    'proposal_line_items',
    'solution_previews',
    'customer_projects'
  ]
  loop
    if has_table_privilege('authenticated', format('public.%I', table_name), 'INSERT') or
       has_table_privilege('authenticated', format('public.%I', table_name), 'UPDATE') or
       has_table_privilege('authenticated', format('public.%I', table_name), 'DELETE') then
      raise exception 'authenticated unexpectedly has a browser write privilege on public.%', table_name;
    end if;
  end loop;
end
$$;

rollback;
