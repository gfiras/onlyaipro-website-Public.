-- Index all remaining public foreign-key columns.
-- These indexes support joins and avoid parent-row update/delete scans.
create index if not exists categories_parent_id_idx on public.categories(parent_id);
create index if not exists pricing_history_source_id_idx on public.pricing_history(source_id);
create index if not exists pricing_plans_source_id_idx on public.pricing_plans(source_id);
create index if not exists recommendations_tool_id_idx on public.recommendations(tool_id);
create index if not exists tasks_parent_id_idx on public.tasks(parent_id);
create index if not exists tool_countries_source_id_idx on public.tool_countries(source_id);
create index if not exists tool_integrations_integration_id_idx on public.tool_integrations(integration_id);
create index if not exists tool_integrations_source_id_idx on public.tool_integrations(source_id);
create index if not exists tool_languages_source_id_idx on public.tool_languages(source_id);
create index if not exists verification_logs_source_id_idx on public.verification_logs(source_id);
