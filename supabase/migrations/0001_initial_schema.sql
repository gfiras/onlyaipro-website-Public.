-- NEXORA MarginOS: initial multi-tenant schema for Supabase Postgres.
-- Apply only after creating a Supabase project and reviewing the project settings.
create extension if not exists pgcrypto;

create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  display_name text,
  created_at timestamptz not null default now()
);

create table if not exists public.workspaces (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(trim(name)) between 2 and 100),
  owner_id uuid not null references auth.users(id) on delete restrict,
  default_currency char(3) not null default 'TND',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.workspace_members (
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  role text not null default 'owner' check (role in ('owner','admin','member','viewer')),
  created_at timestamptz not null default now(),
  primary key (workspace_id, user_id)
);

create table if not exists public.products (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  name text not null check (char_length(trim(name)) between 1 and 120),
  sku text,
  purchase_cost numeric(14,3) not null default 0 check (purchase_cost >= 0),
  shipping_cost numeric(14,3) not null default 0 check (shipping_cost >= 0),
  packaging_cost numeric(14,3) not null default 0 check (packaging_cost >= 0),
  other_cost numeric(14,3) not null default 0 check (other_cost >= 0),
  sale_price numeric(14,3) not null check (sale_price > 0),
  quantity integer not null default 1 check (quantity >= 0),
  currency char(3) not null default 'TND',
  notes text,
  created_by uuid not null references auth.users(id) on delete restrict,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists products_workspace_updated_idx
  on public.products(workspace_id, updated_at desc);
create index if not exists workspace_members_user_idx
  on public.workspace_members(user_id);

create or replace function public.is_workspace_member(target_workspace uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.workspace_members wm
    where wm.workspace_id = target_workspace
      and wm.user_id = auth.uid()
  );
$$;

create or replace function public.has_workspace_role(target_workspace uuid, allowed_roles text[])
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.workspace_members wm
    where wm.workspace_id = target_workspace
      and wm.user_id = auth.uid()
      and wm.role = any(allowed_roles)
  );
$$;

alter table public.profiles enable row level security;
alter table public.workspaces enable row level security;
alter table public.workspace_members enable row level security;
alter table public.products enable row level security;

drop policy if exists "Users can read own profile" on public.profiles;
create policy "Users can read own profile" on public.profiles
  for select to authenticated using (id = auth.uid());
drop policy if exists "Users can update own profile" on public.profiles;
create policy "Users can update own profile" on public.profiles
  for update to authenticated using (id = auth.uid()) with check (id = auth.uid());

drop policy if exists "Members can read workspaces" on public.workspaces;
create policy "Members can read workspaces" on public.workspaces
  for select to authenticated using (public.is_workspace_member(id));
drop policy if exists "Owners and admins can update workspaces" on public.workspaces;
create policy "Owners and admins can update workspaces" on public.workspaces
  for update to authenticated using (public.has_workspace_role(id, array['owner','admin']))
  with check (public.has_workspace_role(id, array['owner','admin']));

drop policy if exists "Members can read membership list" on public.workspace_members;
create policy "Members can read membership list" on public.workspace_members
  for select to authenticated using (public.is_workspace_member(workspace_id));
drop policy if exists "Owners and admins can manage memberships" on public.workspace_members;
create policy "Owners and admins can manage memberships" on public.workspace_members
  for all to authenticated
  using (public.has_workspace_role(workspace_id, array['owner','admin']))
  with check (public.has_workspace_role(workspace_id, array['owner','admin']));

drop policy if exists "Members can read products" on public.products;
create policy "Members can read products" on public.products
  for select to authenticated using (public.is_workspace_member(workspace_id));
drop policy if exists "Editors can insert products" on public.products;
create policy "Editors can insert products" on public.products
  for insert to authenticated
  with check (
    created_by = auth.uid()
    and public.has_workspace_role(workspace_id, array['owner','admin','member'])
  );
drop policy if exists "Editors can update products" on public.products;
create policy "Editors can update products" on public.products
  for update to authenticated
  using (public.has_workspace_role(workspace_id, array['owner','admin','member']))
  with check (public.has_workspace_role(workspace_id, array['owner','admin','member']));
drop policy if exists "Editors can delete products" on public.products;
create policy "Editors can delete products" on public.products
  for delete to authenticated
  using (public.has_workspace_role(workspace_id, array['owner','admin','member']));

-- Create a personal workspace after signup. This RPC is safe to call once per user.
create or replace function public.create_personal_workspace(workspace_name text default 'My workspace')
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  new_workspace_id uuid;
  current_user_id uuid := auth.uid();
begin
  if current_user_id is null then
    raise exception 'Authentication required';
  end if;

  select wm.workspace_id into new_workspace_id
  from public.workspace_members wm
  where wm.user_id = current_user_id and wm.role = 'owner'
  order by wm.created_at
  limit 1;

  if new_workspace_id is not null then
    return new_workspace_id;
  end if;

  insert into public.workspaces(name, owner_id)
  values (coalesce(nullif(trim(workspace_name), ''), 'My workspace'), current_user_id)
  returning id into new_workspace_id;

  insert into public.workspace_members(workspace_id, user_id, role)
  values (new_workspace_id, current_user_id, 'owner');

  return new_workspace_id;
end;
$$;

grant execute on function public.create_personal_workspace(text) to authenticated;
