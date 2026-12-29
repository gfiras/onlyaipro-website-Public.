-- Integrity hardening: paid prices require an explicit ISO currency.
alter table public.pricing_plans
  drop constraint if exists pricing_plans_check,
  add constraint pricing_plans_paid_currency_required
    check (pricing <> 'paid' or (amount is not null and currency is not null and currency ~ '^[A-Z]{3}$'));

alter table public.pricing_history
  drop constraint if exists pricing_history_check,
  add constraint pricing_history_paid_currency_required
    check (pricing <> 'paid' or (amount is not null and currency is not null and currency ~ '^[A-Z]{3}$'));

-- Keep tool modification timestamps current for trusted admin writes.
create or replace function private.set_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists tools_set_updated_at on public.tools;
create trigger tools_set_updated_at
before update on public.tools
for each row execute function private.set_updated_at();

-- Server-side cleanup primitive. Schedule it later with Supabase Cron after
-- confirming the desired retention policy and operational cadence.
create or replace function private.purge_expired_search_sessions()
returns bigint
language plpgsql
security definer
set search_path = ''
as $$
declare deleted_count bigint;
begin
  delete from public.search_sessions where expires_at <= now();
  get diagnostics deleted_count = row_count;
  return deleted_count;
end;
$$;

revoke all on function private.purge_expired_search_sessions() from public, anon, authenticated;
revoke all on function private.set_updated_at() from public, anon, authenticated;
