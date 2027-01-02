-- Integration acceptance tests for migration 0023.
-- Uses disposable PostgreSQL identities and rolls back every fixture.
begin;
insert into auth.users (id) values
 ('11111111-1111-4111-8111-111111111111'),
 ('22222222-2222-4222-8222-222222222222');
insert into public.customer_requests (id,user_id,locale,request_title,request_description,ai_processing_consent,status)
values ('33333333-3333-4333-8333-333333333333','11111111-1111-4111-8111-111111111111','en','Tenant A preview','Synthetic preview request for tenant A.',false,'selected');
insert into public.solution_proposals (id,request_id,user_id,option_key,title,summary,scope,status)
values ('44444444-4444-4444-8444-444444444444','33333333-3333-4333-8333-333333333333','11111111-1111-4111-8111-111111111111','starter','Tenant A solution','Synthetic solution for tenant ownership tests.','[]'::jsonb,'selected');
insert into public.solution_previews (id,proposal_id,request_id,user_id)
values ('55555555-5555-4555-8555-555555555555','44444444-4444-4444-8444-444444444444','33333333-3333-4333-8333-333333333333','11111111-1111-4111-8111-111111111111');

-- Same tenant reference succeeds.
insert into public.sandbox_jobs (id,tenant_id,preview_id,operation,provider_key,idempotency_key,request_digest,state,expires_at,next_attempt_at)
values ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa','11111111-1111-4111-8111-111111111111','55555555-5555-4555-8555-555555555555','preview_create','unconfigured','tenant-preview-key-0001',repeat('a',64),'queued',now()+interval '5 minutes',now());

-- NULL preview is allowed for maintenance jobs.
insert into public.sandbox_jobs (id,tenant_id,operation,provider_key,idempotency_key,request_digest,state,expires_at,next_attempt_at)
values ('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb','22222222-2222-4222-8222-222222222222','preview_cleanup','unconfigured','tenant-maint-key-0002',repeat('b',64),'queued',now()+interval '5 minutes',now());

-- Existing preview owned by another tenant is rejected.
do $test$
declare v_rejected boolean := false;
begin
 begin
  insert into public.sandbox_jobs (tenant_id,preview_id,operation,provider_key,idempotency_key,request_digest,state,expires_at,next_attempt_at)
  values ('22222222-2222-4222-8222-222222222222','55555555-5555-4555-8555-555555555555','preview_create','unconfigured','cross-tenant-key-0003',repeat('c',64),'queued',now()+interval '5 minutes',now());
 exception when foreign_key_violation then v_rejected := true;
 end;
 if not v_rejected then raise exception 'Cross-tenant preview reference was accepted'; end if;
end $test$;

-- Unknown preview is rejected.
do $test$
declare v_rejected boolean := false;
begin
 begin
  insert into public.sandbox_jobs (tenant_id,preview_id,operation,provider_key,idempotency_key,request_digest,state,expires_at,next_attempt_at)
  values ('11111111-1111-4111-8111-111111111111','99999999-9999-4999-8999-999999999999','preview_create','unconfigured','unknown-preview-key-0004',repeat('d',64),'queued',now()+interval '5 minutes',now());
 exception when foreign_key_violation then v_rejected := true;
 end;
 if not v_rejected then raise exception 'Unknown preview reference was accepted'; end if;
end $test$;

-- Deleting a referenced preview is restricted.
do $test$
declare v_rejected boolean := false;
begin
 begin
  delete from public.solution_previews where id='55555555-5555-4555-8555-555555555555';
 exception when foreign_key_violation then v_rejected := true;
 end;
 if not v_rejected then raise exception 'Referenced preview deletion was not restricted'; end if;
end $test$;

-- Verify the composite FK is validated and uses RESTRICT.
do $test$
begin
 if not exists (
  select 1 from pg_constraint c
  where c.conrelid='public.sandbox_jobs'::regclass
    and c.conname='sandbox_jobs_preview_tenant_fkey'
    and c.contype='f' and c.convalidated
    and pg_get_constraintdef(c.oid) ilike '%FOREIGN KEY (tenant_id, preview_id)%'
    and pg_get_constraintdef(c.oid) ilike '%REFERENCES solution_previews(user_id, id)%'
    and pg_get_constraintdef(c.oid) ilike '%ON DELETE RESTRICT%'
 ) then raise exception 'Validated tenant-aware preview FK metadata is missing'; end if;
end $test$;
rollback;
select 'sandbox preview tenant integrity tests passed' as result;
