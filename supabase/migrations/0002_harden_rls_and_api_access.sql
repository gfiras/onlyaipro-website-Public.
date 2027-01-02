-- NEXORA MarginOS: tighten Data API grants and row-level authorization.
-- Apply after 0001_initial_schema.sql.

grant usage on schema public to authenticated;
grant select, insert, update on public.profiles to authenticated;
grant select, update on public.workspaces to authenticated;
grant select, insert, update, delete on public.workspace_members to authenticated;
grant select, insert, update, delete on public.products to authenticated;

drop policy if exists "Users can insert own profile" on public.profiles;
create policy "Users can insert own profile" on public.profiles
  for insert to authenticated with check (id = (select auth.uid()));

create schema if not exists private;
revoke all on schema private from public, anon;
grant usage on schema private to authenticated;

create or replace function private.is_workspace_member(target_workspace uuid)
returns boolean language sql stable security definer set search_path = ''
as $$
  select exists (
    select 1 from public.workspace_members wm
    where wm.workspace_id = target_workspace and wm.user_id = (select auth.uid())
  );
$$;

create or replace function private.has_workspace_role(target_workspace uuid, allowed_roles text[])
returns boolean language sql stable security definer set search_path = ''
as $$
  select exists (
    select 1 from public.workspace_members wm
    where wm.workspace_id = target_workspace
      and wm.user_id = (select auth.uid())
      and wm.role = any(allowed_roles)
  );
$$;

revoke all on function private.is_workspace_member(uuid) from public, anon;
revoke all on function private.has_workspace_role(uuid, text[]) from public, anon;
grant execute on function private.is_workspace_member(uuid) to authenticated;
grant execute on function private.has_workspace_role(uuid, text[]) to authenticated;

drop policy if exists "Members can read workspaces" on public.workspaces;
create policy "Members can read workspaces" on public.workspaces
  for select to authenticated using (private.is_workspace_member(id));
drop policy if exists "Owners and admins can update workspaces" on public.workspaces;
create policy "Owners and admins can update workspaces" on public.workspaces
  for update to authenticated
  using (private.has_workspace_role(id, array['owner','admin']))
  with check (private.has_workspace_role(id, array['owner','admin']));

drop policy if exists "Members can read membership list" on public.workspace_members;
drop policy if exists "Owners and admins can manage memberships" on public.workspace_members;
create policy "Members can read membership list" on public.workspace_members
  for select to authenticated using (private.is_workspace_member(workspace_id));
create policy "Owners and admins can add memberships" on public.workspace_members
  for insert to authenticated
  with check (private.has_workspace_role(workspace_id, array['owner','admin']));
create policy "Owners and admins can update memberships" on public.workspace_members
  for update to authenticated
  using (private.has_workspace_role(workspace_id, array['owner','admin']))
  with check (private.has_workspace_role(workspace_id, array['owner','admin']));
create policy "Owners and admins can delete memberships" on public.workspace_members
  for delete to authenticated
  using (private.has_workspace_role(workspace_id, array['owner','admin']));

drop policy if exists "Members can read products" on public.products;
create policy "Members can read products" on public.products
  for select to authenticated using (private.is_workspace_member(workspace_id));
drop policy if exists "Editors can insert products" on public.products;
create policy "Editors can insert products" on public.products
  for insert to authenticated
  with check (created_by = (select auth.uid())
    and private.has_workspace_role(workspace_id, array['owner','admin','member']));
drop policy if exists "Editors can update products" on public.products;
create policy "Editors can update products" on public.products
  for update to authenticated
  using (private.has_workspace_role(workspace_id, array['owner','admin','member']))
  with check (private.has_workspace_role(workspace_id, array['owner','admin','member']));
drop policy if exists "Editors can delete products" on public.products;
create policy "Editors can delete products" on public.products
  for delete to authenticated
  using (private.has_workspace_role(workspace_id, array['owner','admin','member']));

drop policy if exists "Users can read own profile" on public.profiles;
create policy "Users can read own profile" on public.profiles
  for select to authenticated using (id = (select auth.uid()));
drop policy if exists "Users can update own profile" on public.profiles;
create policy "Users can update own profile" on public.profiles
  for update to authenticated using (id = (select auth.uid()))
  with check (id = (select auth.uid()));

create index if not exists workspaces_owner_idx on public.workspaces(owner_id);
create index if not exists products_created_by_idx on public.products(created_by);

drop function if exists public.is_workspace_member(uuid);
drop function if exists public.has_workspace_role(uuid, text[]);
