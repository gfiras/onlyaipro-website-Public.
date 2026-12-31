-- OnlyAiPro customer solution lifecycle.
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
  proposal_id uuid not null references public.solution_proposals(id) on delete cascade,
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
  foreign key (proposal_id, request_id, user_id)
    references public.solution_proposals(id, request_id, user_id) on delete cascade,
  check (preview_url is null or preview_url ~ '^https://')
);

create table public.customer_projects (
  id uuid primary key default gen_random_uuid(),
  request_id uuid not null references public.customer_requests(id) on delete restrict,
  proposal_id uuid not null references public.solution_proposals(id) on delete restrict,
  user_id uuid not null references auth.users(id) on delete cascade,
  project_name text not null,
  status text not null default 'awaiting_approval'
    check (status in ('awaiting_approval','approved','in_progress','testing','delivered','maintenance','archived')),
  solution_snapshot jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (proposal_id),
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
