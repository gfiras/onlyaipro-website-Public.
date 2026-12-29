-- OnlyAiPro Discovery isolated schema foundation.
-- Apply ONLY to a dedicated OnlyAiPro Supabase project, never MarginOS.
create extension if not exists pgcrypto;

create schema if not exists private;

create type public.catalog_status as enum ('draft','published','archived','discontinued');
create type public.verification_status as enum ('verified','needs_review','unconfirmed','unsupported');
create type public.pricing_model as enum ('free','freemium','paid','free_trial','contact_sales','undisclosed');
create type public.language_capability as enum ('interface','input','output');

create table public.tools (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique,
  website_url text,
  logo_url text,
  status public.catalog_status not null default 'draft',
  verification public.verification_status not null default 'unconfirmed',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  published_at timestamptz,
  check (website_url is null or website_url ~ '^https?://')
);

create table public.tool_translations (
  tool_id uuid not null references public.tools(id) on delete cascade,
  locale text not null check (locale in ('en','fr','ar')),
  localized_slug text not null,
  name text not null,
  tagline text,
  description text,
  primary key (tool_id, locale),
  unique (locale, localized_slug)
);

create table public.categories (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique,
  parent_id uuid references public.categories(id),
  sort_order integer not null default 0,
  is_active boolean not null default true
);

create table public.category_translations (
  category_id uuid not null references public.categories(id) on delete cascade,
  locale text not null check (locale in ('en','fr','ar')),
  name text not null,
  description text,
  primary key (category_id, locale)
);

create table public.tasks (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique,
  parent_id uuid references public.tasks(id),
  is_active boolean not null default true
);

create table public.task_translations (
  task_id uuid not null references public.tasks(id) on delete cascade,
  locale text not null check (locale in ('en','fr','ar')),
  name text not null,
  description text,
  synonyms text[] not null default '{}',
  primary key (task_id, locale)
);

create table public.tool_categories (
  tool_id uuid not null references public.tools(id) on delete cascade,
  category_id uuid not null references public.categories(id) on delete cascade,
  primary key (tool_id, category_id)
);

create table public.tool_tasks (
  tool_id uuid not null references public.tools(id) on delete cascade,
  task_id uuid not null references public.tasks(id) on delete cascade,
  relevance numeric(5,2) check (relevance between 0 and 100),
  primary key (tool_id, task_id)
);

create table public.tool_sources (
  id uuid primary key default gen_random_uuid(),
  tool_id uuid not null references public.tools(id) on delete cascade,
  source_type text not null check (source_type in ('official','documentation','pricing','support','independent')),
  source_url text not null check (source_url ~ '^https?://'),
  supports_claims text[] not null default '{}',
  reliability text not null default 'unknown' check (reliability in ('official','high','medium','low','unknown')),
  checked_at timestamptz,
  created_at timestamptz not null default now()
);

create table public.pricing_plans (
  id uuid primary key default gen_random_uuid(),
  tool_id uuid not null references public.tools(id) on delete cascade,
  plan_key text not null,
  plan_name text not null,
  pricing public.pricing_model not null,
  amount numeric(14,2),
  currency char(3),
  billing_interval text check (billing_interval in ('month','year','week','day','one_time')),
  trial_days integer check (trial_days is null or trial_days >= 0),
  limits jsonb not null default '{}',
  source_id uuid references public.tool_sources(id),
  verification public.verification_status not null default 'unconfirmed',
  last_verified_at timestamptz,
  active boolean not null default true,
  created_at timestamptz not null default now(),
  check (
    (pricing = 'paid' and amount is not null and currency ~ '^[A-Z]{3}$')
    or (pricing <> 'paid' and amount is null and currency is null)
  ),
  check (amount is null or amount >= 0),
  unique (tool_id, plan_key)
);

-- Immutable observations preserve historical prices and their validity windows.
create table public.pricing_history (
  id uuid primary key default gen_random_uuid(),
  pricing_plan_id uuid not null references public.pricing_plans(id) on delete cascade,
  pricing public.pricing_model not null,
  amount numeric(14,2),
  currency char(3),
  billing_interval text,
  valid_from timestamptz not null,
  observed_at timestamptz not null default now(),
  source_id uuid references public.tool_sources(id),
  verification public.verification_status not null default 'unconfirmed',
  check (amount is null or amount >= 0),
  check ((pricing = 'paid' and amount is not null and currency ~ '^[A-Z]{3}$')
      or (pricing <> 'paid' and amount is null and currency is null))
);

create table public.tool_languages (
  tool_id uuid not null references public.tools(id) on delete cascade,
  language_code text not null,
  capability public.language_capability not null,
  verification public.verification_status not null default 'unconfirmed',
  source_id uuid references public.tool_sources(id),
  last_verified_at timestamptz,
  primary key (tool_id, language_code, capability)
);

create table public.tool_countries (
  tool_id uuid not null references public.tools(id) on delete cascade,
  country_code char(2) not null,
  availability public.verification_status not null default 'unconfirmed',
  notes text,
  source_id uuid references public.tool_sources(id),
  last_verified_at timestamptz,
  primary key (tool_id, country_code)
);

create table public.integrations (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique,
  name text not null
);

create table public.tool_integrations (
  tool_id uuid not null references public.tools(id) on delete cascade,
  integration_id uuid not null references public.integrations(id) on delete cascade,
  verification public.verification_status not null default 'unconfirmed',
  source_id uuid references public.tool_sources(id),
  primary key (tool_id, integration_id)
);

create table public.verification_logs (
  id uuid primary key default gen_random_uuid(),
  tool_id uuid not null references public.tools(id) on delete cascade,
  field_name text not null,
  previous_status public.verification_status,
  new_status public.verification_status not null,
  source_id uuid references public.tool_sources(id),
  reviewer_note text,
  verified_at timestamptz not null default now()
);

create table public.search_sessions (
  id uuid primary key default gen_random_uuid(),
  anonymous_session_id uuid not null,
  locale text check (locale in ('en','fr','ar')),
  normalized_task text,
  filters jsonb not null default '{}',
  created_at timestamptz not null default now(),
  expires_at timestamptz not null,
  check (expires_at > created_at)
);

create table public.recommendations (
  id uuid primary key default gen_random_uuid(),
  search_session_id uuid not null references public.search_sessions(id) on delete cascade,
  tool_id uuid not null references public.tools(id),
  score numeric(6,2) not null check (score between 0 and 100),
  explanation jsonb not null default '{}',
  limitations jsonb not null default '[]',
  rank_position integer not null check (rank_position > 0),
  created_at timestamptz not null default now(),
  unique (search_session_id, rank_position),
  unique (search_session_id, tool_id)
);

create table public.comparison_sessions (
  id uuid primary key default gen_random_uuid(),
  anonymous_session_id uuid not null,
  tool_ids uuid[] not null check (cardinality(tool_ids) between 2 and 5),
  comparison_data jsonb not null default '{}',
  created_at timestamptz not null default now(),
  expires_at timestamptz not null,
  check (expires_at > created_at)
);

create table public.tool_change_log (
  id uuid primary key default gen_random_uuid(),
  tool_id uuid not null references public.tools(id),
  field_name text not null,
  old_value jsonb,
  new_value jsonb,
  changed_by uuid,
  changed_at timestamptz not null default now()
);

create index tools_publication_idx on public.tools(status, verification);
create index tool_tasks_task_idx on public.tool_tasks(task_id);
create index tool_categories_category_idx on public.tool_categories(category_id);
create index pricing_tool_active_idx on public.pricing_plans(tool_id, active);
create index pricing_history_plan_time_idx on public.pricing_history(pricing_plan_id, valid_from desc);
create index tool_sources_checked_idx on public.tool_sources(tool_id, checked_at desc);
create index tool_languages_lookup_idx on public.tool_languages(language_code, capability, verification);
create index tool_countries_lookup_idx on public.tool_countries(country_code, availability);
create index search_expiry_idx on public.search_sessions(expires_at);
create index recommendation_session_idx on public.recommendations(search_session_id, rank_position);
create index change_history_tool_time_idx on public.tool_change_log(tool_id, changed_at desc);

-- Enable RLS on every exposed public table. Policies are added in migration 0002.
do $$
declare t record;
begin
  for t in
    select tablename from pg_tables where schemaname = 'public'
  loop
    execute format('alter table public.%I enable row level security', t.tablename);
  end loop;
end $$;
