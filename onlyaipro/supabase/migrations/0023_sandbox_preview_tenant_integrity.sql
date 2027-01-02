-- Enforce tenant ownership for every sandbox job linked to a preview.
-- This migration must run only after preview migrations 0019-0021 and job store 0022.
-- NULL preview_id remains valid for maintenance jobs that are not tied to a preview.

alter table public.solution_previews
  add constraint solution_previews_user_id_id_key unique (user_id, id);

create index sandbox_jobs_tenant_preview_idx
  on public.sandbox_jobs (tenant_id, preview_id)
  where preview_id is not null;

alter table public.sandbox_jobs
  add constraint sandbox_jobs_preview_tenant_fkey
  foreign key (tenant_id, preview_id)
  references public.solution_previews (user_id, id)
  on update restrict
  on delete restrict
  not valid;

-- Validation deliberately fails closed if any pre-existing non-null preview_id
-- is missing or belongs to a different tenant. Reconcile those rows explicitly;
-- never rewrite tenant ownership automatically.
alter table public.sandbox_jobs
  validate constraint sandbox_jobs_preview_tenant_fkey;

comment on constraint sandbox_jobs_preview_tenant_fkey
  on public.sandbox_jobs is
  'A sandbox job may reference only a preview owned by the same tenant; NULL is allowed for non-preview maintenance jobs.';
