-- Search indexing and basic catalog integrity helpers.
-- Uses the "simple" text configuration so multilingual terms are indexed
-- without stemming assumptions tied to one language.

alter table public.tool_translations
  add column search_document tsvector
  generated always as (
    to_tsvector('simple',
      coalesce(name,'') || ' ' ||
      coalesce(tagline,'') || ' ' ||
      coalesce(description,'')
    )
  ) stored;

create index tool_translations_search_gin
  on public.tool_translations using gin(search_document);

create index tool_translations_locale_idx
  on public.tool_translations(locale, tool_id);

create index category_translations_locale_idx
  on public.category_translations(locale, category_id);

create index task_translations_locale_idx
  on public.task_translations(locale, task_id);

create index tool_sources_url_idx
  on public.tool_sources(source_url);

create index verification_logs_tool_time_idx
  on public.verification_logs(tool_id, verified_at desc);

create index pricing_verified_lookup_idx
  on public.pricing_plans(tool_id, verification, active);

-- Explicitly deny direct writes to public client roles.
revoke insert, update, delete, truncate, references, trigger
on all tables in schema public from anon, authenticated;

-- Grant read access only where public-read RLS policies exist.
grant select on
  public.tools,
  public.tool_translations,
  public.categories,
  public.category_translations,
  public.tasks,
  public.task_translations,
  public.tool_categories,
  public.tool_tasks,
  public.pricing_plans,
  public.tool_languages,
  public.tool_countries,
  public.integrations,
  public.tool_integrations
to anon, authenticated;

-- Sensitive and operational tables receive no client privileges.
revoke all on
  public.tool_sources,
  public.pricing_history,
  public.verification_logs,
  public.search_sessions,
  public.recommendations,
  public.comparison_sessions,
  public.tool_change_log
from anon, authenticated;
