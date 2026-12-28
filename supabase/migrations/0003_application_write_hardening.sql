-- NEXORA MarginOS: final database hardening for application writes.
create or replace function public.set_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists products_set_updated_at on public.products;
create trigger products_set_updated_at
before update on public.products
for each row execute function public.set_updated_at();

drop trigger if exists workspaces_set_updated_at on public.workspaces;
create trigger workspaces_set_updated_at
before update on public.workspaces
for each row execute function public.set_updated_at();

-- Do not allow clients to change immutable ownership or identity columns.
revoke update on public.workspaces from authenticated;
grant update (name, default_currency, updated_at) on public.workspaces to authenticated;

revoke update on public.products from authenticated;
grant update (name, sku, purchase_cost, shipping_cost, packaging_cost, other_cost,
              sale_price, quantity, currency, notes, updated_at)
on public.products to authenticated;

-- Keep the personal workspace RPC narrowly scoped and search_path-safe.
create or replace function public.create_personal_workspace(workspace_name text default 'My workspace')
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  new_workspace_id uuid;
  current_user_id uuid := (select auth.uid());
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

revoke all on function public.create_personal_workspace(text) from public, anon;
grant execute on function public.create_personal_workspace(text) to authenticated;
