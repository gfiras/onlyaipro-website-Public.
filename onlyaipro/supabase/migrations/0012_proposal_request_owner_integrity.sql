-- Enforce that a proposal's owner is also the owner of its customer request.
-- The API already checks both values; this constraint makes the invariant
-- impossible to bypass through trusted server-side writes or future routes.

alter table public.customer_requests
  add constraint customer_requests_id_user_id_key unique (id, user_id);

-- Replace the single-column request FK with the composite owner-aware FK.
-- Keeping both would make PostgREST relationship inference ambiguous.
alter table public.solution_proposals
  drop constraint solution_proposals_request_id_fkey;

alter table public.solution_proposals
  add constraint solution_proposals_request_owner_fkey
  foreign key (request_id, user_id)
  references public.customer_requests (id, user_id)
  on delete cascade;
