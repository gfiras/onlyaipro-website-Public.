-- Preserve the earlier catalog link table, which used this name before the
-- Solution Studio integration registry was introduced. It is empty in the
-- current hosted project; keep it intact for compatibility and avoid a drop.
do $$
begin
  if to_regclass('public.tool_integrations') is not null
     and exists (
       select 1
       from information_schema.columns
       where table_schema = 'public'
         and table_name = 'tool_integrations'
         and column_name = 'integration_id'
     )
     and not exists (
       select 1
       from information_schema.columns
       where table_schema = 'public'
         and table_name = 'tool_integrations'
         and column_name = 'integration_name'
     ) then
    alter table public.tool_integrations rename to catalog_tool_integrations_legacy;
  end if;
end
$$;

-- OnlyAiPro customer solution lifecycle.
-- The solution engine must be able to assemble AI products with ordinary SaaS,
-- automation, communication, payment and infrastructure services.
alter table public.tools
  add column provider_kind text not null default 'ai_tool'
  check (provider_kind in ('ai_tool','saas','automation','communication','payment','infrastructure','other'));
create index tools_provider_kind_status_idx on public.tools(provider_kind,status);

-- Apply only to the dedicated OnlyAiPro Supabase project after review.
-- Customer-facing writes are performed by trusted server routes after validating
-- the Supabase access token. RLS keeps each customer's records isolated.

create table public.customer_requests (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  locale text not null default 'en' check (locale in ('en','fr','ar')),
  request_title text not null check (char_length(request_title) between 3 and 160),
  request_description text not null check (char_length(request_description) between 10 and 6000),
  business_type text,
  ai_processing_consent boolean not null default false,
  requirements jsonb not null default '{}'::jsonb,
  status text not null default 'intake'
    check (status in ('intake','clarifying','proposed','preview','selected','in_progress','delivered','archived')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.solution_proposals (
  id uuid primary key default gen_random_uuid(),
  request_id uuid not null references public.customer_requests(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  option_key text not null check (option_key in ('starter','balanced','advanced')),
  title text not null,
  summary text not null,
  scope jsonb not null default '[]'::jsonb,
  tool_ids uuid[] not null default '{}',
  estimated_days_min integer check (estimated_days_min is null or estimated_days_min > 0),
  estimated_days_max integer check (estimated_days_max is null or estimated_days_max >= estimated_days_min),
  currency char(3) not null default 'USD' check (currency ~ '^[A-Z]{3}$'),
  total_setup_amount numeric(12,2) check (total_setup_amount is null or total_setup_amount >= 0),
  recurring_monthly_amount numeric(12,2) check (recurring_monthly_amount is null or recurring_monthly_amount >= 0),
  annual_billed_total numeric(12,2) check (annual_billed_total is null or annual_billed_total >= 0),
  cost_status text not null default 'needs_verification'
    check (cost_status in ('needs_verification','partially_verified','verified')),
  assumptions jsonb not null default '[]'::jsonb,
  exclusions jsonb not null default '[]'::jsonb,
  status text not null default 'draft'
    check (status in ('draft','presented','selected','rejected','expired')),
  created_at timestamptz not null default now(),
  unique (request_id, option_key),
  unique (id, request_id, user_id)
);

create table public.proposal_line_items (
  id uuid primary key default gen_random_uuid(),
  proposal_id uuid not null references public.solution_proposals(id) on delete cascade,
  tool_id uuid references public.tools(id) on delete set null,
  line_type text not null check (line_type in ('third_party_tool','setup','integration','support','other')),
  title text not null,
  provider_name text,
  amount numeric(12,2) check (amount is null or amount >= 0),
  currency char(3) not null default 'USD' check (currency ~ '^[A-Z]{3}$'),
  billing_interval text not null check (billing_interval in ('one_time','month','year')),
  verification text not null default 'unconfirmed'
    check (verification in ('verified','needs_review','unconfirmed')),
  source_url text,
  notes text,
  created_at timestamptz not null default now(),
  check (source_url is null or source_url ~ '^https://')
);

create table public.solution_previews (
  id uuid primary key default gen_random_uuid(),
  proposal_id uuid not null,
  request_id uuid not null references public.customer_requests(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  status text not null default 'not_started'
    check (status in ('not_started','building','ready','failed','expired')),
  preview_url text,
  test_report jsonb not null default '{}'::jsonb,
  limitations jsonb not null default '[]'::jsonb,
  expires_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (proposal_id),
  constraint solution_previews_proposal_owner_fkey
    foreign key (proposal_id, request_id, user_id)
    references public.solution_proposals(id, request_id, user_id) on delete cascade,
  check (preview_url is null or preview_url ~ '^https://')
);

create table public.customer_projects (
  id uuid primary key default gen_random_uuid(),
  request_id uuid not null references public.customer_requests(id) on delete restrict,
  proposal_id uuid not null,
  user_id uuid not null references auth.users(id) on delete cascade,
  project_name text not null,
  status text not null default 'awaiting_approval'
    check (status in ('awaiting_approval','approved','in_progress','testing','delivered','maintenance','archived')),
  solution_snapshot jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (proposal_id),
  constraint customer_projects_proposal_owner_fkey
    foreign key (proposal_id, request_id, user_id)
    references public.solution_proposals(id, request_id, user_id) on delete restrict
);

create index customer_requests_user_created_idx
  on public.customer_requests(user_id, created_at desc);
create index solution_proposals_user_request_idx
  on public.solution_proposals(user_id, request_id, created_at desc);
create index proposal_line_items_proposal_idx
  on public.proposal_line_items(proposal_id);
create index solution_previews_user_idx
  on public.solution_previews(user_id, created_at desc);
create index customer_projects_user_idx
  on public.customer_projects(user_id, created_at desc);

alter table public.customer_requests enable row level security;
alter table public.solution_proposals enable row level security;
alter table public.proposal_line_items enable row level security;
alter table public.solution_previews enable row level security;
alter table public.customer_projects enable row level security;

create policy "customers read their own requests"
on public.customer_requests for select to authenticated
using (user_id = (select auth.uid()));
create policy "customers read their own proposals"
on public.solution_proposals for select to authenticated
using (user_id = (select auth.uid()));
create policy "customers read line items for their proposals"
on public.proposal_line_items for select to authenticated
using (exists (
  select 1 from public.solution_proposals p
  where p.id = proposal_line_items.proposal_id and p.user_id = (select auth.uid())
));
create policy "customers read their own previews"
on public.solution_previews for select to authenticated
using (user_id = (select auth.uid()));
create policy "customers read their own projects"
on public.customer_projects for select to authenticated
using (user_id = (select auth.uid()));

revoke all on public.customer_requests, public.solution_proposals,
  public.proposal_line_items, public.solution_previews, public.customer_projects
from anon, authenticated;
grant select on public.customer_requests, public.solution_proposals,
  public.proposal_line_items, public.solution_previews, public.customer_projects
to authenticated;

-- No browser-side INSERT/UPDATE/DELETE grants or policies are created.
-- Trusted API routes validate the user's access token, then write using the
-- server-only service-role client and the verified auth.users.id.

-- Verified integration registry: a component cannot be quoted merely because
-- someone typed an integration method into a blueprint.
create table public.tool_integrations (
  id uuid primary key default gen_random_uuid(),
  tool_id uuid not null references public.tools(id) on delete restrict,
  integration_name text not null,
  integration_type text not null
    check (integration_type in ('native_api','native_app','webhook','automation_platform','manual')),
  auth_method text not null
    check (auth_method in ('api_key','oauth2','webhook_secret','none','manual')),
  status text not null default 'draft'
    check (status in ('draft','verified','retired')),
  docs_url text not null check (docs_url ~ '^https://'),
  supports_actions jsonb not null default '[]'::jsonb,
  rate_limit_notes text,
  data_processing_notes text,
  last_tested_at timestamptz,
  test_evidence_url text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (tool_id, integration_name),
  unique (id, tool_id),
  check (test_evidence_url is null or test_evidence_url ~ '^https://'),
  check (status <> 'verified' or (last_tested_at is not null and test_evidence_url is not null))
);
create index tool_integrations_tool_status_idx on public.tool_integrations(tool_id,status);
alter table public.tool_integrations enable row level security;
revoke all on public.tool_integrations from anon, authenticated;

-- Reviewed solution blueprints are the platform's reusable "tested tools-to-outcome" knowledge.
-- A blueprint is not customer-facing until its components and acceptance tests pass review.
create table public.solution_blueprints (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique,
  business_domain text not null,
  option_tier text not null check (option_tier in ('starter','balanced','advanced')),
  outcome text not null,
  status text not null default 'draft'
    check (status in ('draft','in_review','verified','retired')),
  test_status text not null default 'untested'
    check (test_status in ('untested','passed','failed')),
  estimated_days_min integer check (estimated_days_min is null or estimated_days_min > 0),
  estimated_days_max integer check (estimated_days_max is null or estimated_days_max >= estimated_days_min),
  constraints jsonb not null default '[]'::jsonb,
  last_tested_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (status <> 'verified' or (test_status = 'passed' and last_tested_at is not null))
);

create table public.solution_blueprint_translations (
  blueprint_id uuid not null references public.solution_blueprints(id) on delete cascade,
  locale text not null check (locale in ('en','fr','ar')),
  title text not null,
  summary text not null,
  primary key (blueprint_id, locale)
);

create table public.solution_blueprint_components (
  id uuid primary key default gen_random_uuid(),
  blueprint_id uuid not null references public.solution_blueprints(id) on delete cascade,
  tool_id uuid not null references public.tools(id) on delete restrict,
  integration_id uuid not null,
  component_role text not null,
  required boolean not null default true,
  integration_method text,
  setup_notes text,
  verification text not null default 'unconfirmed'
    check (verification in ('verified','needs_review','unconfirmed')),
  source_url text,
  created_at timestamptz not null default now(),
  unique (blueprint_id, tool_id, component_role),
  constraint solution_blueprint_components_integration_tool_fkey
    foreign key (integration_id, tool_id)
    references public.tool_integrations(id, tool_id) on delete restrict,
  check (source_url is null or source_url ~ '^https://')
);

create table public.solution_blueprint_tests (
  id uuid primary key default gen_random_uuid(),
  blueprint_id uuid not null references public.solution_blueprints(id) on delete cascade,
  test_name text not null,
  expected_result text not null,
  actual_result text,
  status text not null default 'not_run'
    check (status in ('not_run','passed','failed','blocked')),
  evidence_url text,
  tested_at timestamptz,
  created_at timestamptz not null default now(),
  check (evidence_url is null or evidence_url ~ '^https://'),
  check (status <> 'passed' or (actual_result is not null and tested_at is not null))
);

create index solution_blueprints_status_domain_idx
  on public.solution_blueprints(status, business_domain);
create index solution_blueprint_components_blueprint_idx
  on public.solution_blueprint_components(blueprint_id);
create index solution_blueprint_tests_blueprint_idx
  on public.solution_blueprint_tests(blueprint_id, status);

alter table public.solution_blueprints enable row level security;
alter table public.solution_blueprint_translations enable row level security;
alter table public.solution_blueprint_components enable row level security;
alter table public.solution_blueprint_tests enable row level security;

-- Blueprints and test evidence are internal operating knowledge. Only trusted
-- server-side service-role operations may read or change them.
revoke all on public.solution_blueprints, public.solution_blueprint_translations,
  public.solution_blueprint_components, public.solution_blueprint_tests
from anon, authenticated;

-- Internal OnlyAiPro service price book. Empty by default: the quote engine must
-- withhold a final total until the operator has explicitly configured rates.
create table public.solution_service_rates (
  id uuid primary key default gen_random_uuid(),
  service_code text not null unique,
  service_name text not null,
  amount numeric(12,2) not null check (amount >= 0),
  currency char(3) not null default 'USD' check (currency ~ '^[A-Z]{3}$'),
  billing_interval text not null check (billing_interval in ('one_time','month','year')),
  verified boolean not null default false,
  active boolean not null default false,
  effective_at timestamptz,
  created_at timestamptz not null default now(),
  check (not active or (verified and effective_at is not null))
);
alter table public.solution_service_rates enable row level security;
revoke all on public.solution_service_rates from anon, authenticated;
