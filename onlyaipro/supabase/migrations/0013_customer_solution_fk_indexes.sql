-- Prepared index-only remediation for the eight unindexed foreign keys
-- reported by the Supabase performance advisor on 2027-01-01.
--
-- This file is part of the review branch only. It has NOT been applied to the
-- hosted database. Validate on an isolated non-production database, compare
-- advisor findings and query plans, then obtain separate approval before any
-- production application.
--
-- Composite indexes follow the exact column order of the corresponding
-- owner-aware foreign keys. The single-column indexes support their direct
-- foreign-key lookups.

create index if not exists customer_projects_proposal_owner_idx
  on public.customer_projects (proposal_id, request_id, user_id);

create index if not exists customer_projects_request_id_idx
  on public.customer_projects (request_id);

create index if not exists proposal_line_items_tool_id_idx
  on public.proposal_line_items (tool_id);

create index if not exists solution_blueprint_components_integration_tool_idx
  on public.solution_blueprint_components (integration_id, tool_id);

create index if not exists solution_blueprint_components_tool_id_idx
  on public.solution_blueprint_components (tool_id);

create index if not exists solution_previews_proposal_owner_idx
  on public.solution_previews (proposal_id, request_id, user_id);

create index if not exists solution_previews_request_id_idx
  on public.solution_previews (request_id);

create index if not exists solution_proposals_request_owner_idx
  on public.solution_proposals (request_id, user_id);
