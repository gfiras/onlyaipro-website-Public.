-- Repair the eight foreign-key index gaps still reported by the hosted
-- Supabase performance advisor. These indexes are additive and preserve data.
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
