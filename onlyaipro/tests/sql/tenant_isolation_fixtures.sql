-- Synthetic fixtures for the local Supabase Auth + API tenant-isolation workflow.
-- This file is run only against the disposable local Supabase stack in GitHub Actions.

insert into public.customer_requests (
  id, user_id, locale, request_title, request_description,
  ai_processing_consent, requirements, status
) values (
  'dddddddd-dddd-4ddd-8ddd-dddddddddddd',
  :'user_a'::uuid,
  'en',
  'Synthetic Account A request',
  'Disposable fixture for the OnlyAiPro two-account tenant isolation test.',
  true,
  '{"business_type":"demo","goal":"verify tenant boundaries"}'::jsonb,
  'selected'
);

insert into public.solution_proposals (
  id, request_id, user_id, option_key, title, summary,
  currency, total_setup_amount, recurring_monthly_amount,
  annual_billed_total, cost_status, status
) values (
  'eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee',
  'dddddddd-dddd-4ddd-8ddd-dddddddddddd',
  :'user_a'::uuid,
  'starter',
  'Synthetic Account A proposal',
  'Disposable proposal fixture used only for tenant-isolation testing.',
  'USD',
  99.00,
  0.00,
  0.00,
  'verified',
  'selected'
);

insert into public.proposal_line_items (
  id, proposal_id, line_type, title, provider_name,
  amount, currency, billing_interval, verification
) values (
  'ffffffff-ffff-4fff-8fff-ffffffffffff',
  'eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee',
  'setup',
  'Synthetic setup line',
  'OnlyAiPro test fixture',
  99.00,
  'USD',
  'one_time',
  'verified'
);

insert into public.solution_previews (
  id, proposal_id, request_id, user_id, status, test_report, limitations
) values (
  '11111111-1111-4111-8111-111111111111',
  'eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee',
  'dddddddd-dddd-4ddd-8ddd-dddddddddddd',
  :'user_a'::uuid,
  'not_started',
  '{"fixture":true}'::jsonb,
  '["Synthetic local-only test data"]'::jsonb
);

insert into public.customer_projects (
  id, request_id, proposal_id, user_id, project_name, status, solution_snapshot
) values (
  '22222222-2222-4222-8222-222222222222',
  'dddddddd-dddd-4ddd-8ddd-dddddddddddd',
  'eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee',
  :'user_a'::uuid,
  'Synthetic Account A project',
  'awaiting_approval',
  '{"fixture":true}'::jsonb
);
