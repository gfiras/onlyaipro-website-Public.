-- OnlyAiPro public read policies.
-- Internal/search/audit tables intentionally have no anon/authenticated policies.
-- Admin writes must be performed by trusted server-side code after authorization.

create policy "published tools are readable"
on public.tools for select to anon, authenticated
using (status = 'published');

create policy "published tool translations are readable"
on public.tool_translations for select to anon, authenticated
using (exists (
  select 1 from public.tools t
  where t.id = tool_translations.tool_id and t.status = 'published'
));

create policy "active categories are readable"
on public.categories for select to anon, authenticated
using (is_active = true);

create policy "active category translations are readable"
on public.category_translations for select to anon, authenticated
using (exists (
  select 1 from public.categories c
  where c.id = category_translations.category_id and c.is_active = true
));

create policy "active tasks are readable"
on public.tasks for select to anon, authenticated
using (is_active = true);

create policy "active task translations are readable"
on public.task_translations for select to anon, authenticated
using (exists (
  select 1 from public.tasks t
  where t.id = task_translations.task_id and t.is_active = true
));

create policy "published tool category links are readable"
on public.tool_categories for select to anon, authenticated
using (exists (
  select 1 from public.tools t
  where t.id = tool_categories.tool_id and t.status = 'published'
));

create policy "published tool task links are readable"
on public.tool_tasks for select to anon, authenticated
using (exists (
  select 1 from public.tools t
  where t.id = tool_tasks.tool_id and t.status = 'published'
));

create policy "published tool pricing is readable"
on public.pricing_plans for select to anon, authenticated
using (active = true and exists (
  select 1 from public.tools t
  where t.id = pricing_plans.tool_id and t.status = 'published'
));

create policy "published tool language capabilities are readable"
on public.tool_languages for select to anon, authenticated
using (exists (
  select 1 from public.tools t
  where t.id = tool_languages.tool_id and t.status = 'published'
));

create policy "published tool country availability is readable"
on public.tool_countries for select to anon, authenticated
using (exists (
  select 1 from public.tools t
  where t.id = tool_countries.tool_id and t.status = 'published'
));

create policy "integrations are readable when attached to published tools"
on public.integrations for select to anon, authenticated
using (exists (
  select 1
  from public.tool_integrations ti
  join public.tools t on t.id = ti.tool_id
  where ti.integration_id = integrations.id and t.status = 'published'
));

create policy "published tool integrations are readable"
on public.tool_integrations for select to anon, authenticated
using (exists (
  select 1 from public.tools t
  where t.id = tool_integrations.tool_id and t.status = 'published'
));

-- Sources, verification logs, pricing history, search sessions,
-- recommendations, comparison sessions, and change logs remain private.
-- No INSERT/UPDATE/DELETE policies are created for public roles.
