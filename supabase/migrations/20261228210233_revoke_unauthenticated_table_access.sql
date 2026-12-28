-- Anonymous visitors do not need direct Data API privileges on application tables.
-- Authenticated users retain the explicitly granted privileges and remain subject to RLS.
revoke all on table public.profiles, public.workspaces, public.workspace_members, public.products from anon;
