-- Disposable migration smoke tests for service-rate and integration approval audit.
-- This script runs only against ephemeral PostgreSQL in CI.

begin;

insert into auth.users (id) values
  ('11111111-1111-4111-8111-111111111111');

insert into public.tools (id, slug, status, verification)
values ('22222222-2222-4222-8222-222222222222', 'approval-audit-smoke-tool', 'published', 'verified');

insert into public.solution_service_rates (
  service_code, service_name, amount, currency, billing_interval, verified, active
) values (
  'approval_audit_smoke_draft', 'Synthetic audit draft', 1.00, 'USD', 'one_time', false, false
);

do $$
declare
  v_rejected boolean := false;
begin
  begin
    insert into public.solution_service_rates (
      service_code, service_name, amount, currency, billing_interval,
      verified, active, effective_at
    ) values (
      'approval_audit_smoke_invalid', 'Invalid synthetic rate', 1.00, 'USD', 'one_time',
      true, true, now()
    );
  exception when check_violation then
    v_rejected := true;
  end;
  if not v_rejected then
    raise exception 'Verified service rate without approver audit was accepted';
  end if;
end
$$;

insert into public.solution_service_rates (
  service_code, service_name, amount, currency, billing_interval,
  verified, active, effective_at, verified_by, verified_at, verification_notes
) values (
  'approval_audit_smoke_valid', 'Valid synthetic rate', 1.00, 'USD', 'one_time',
  true, true, now(), '11111111-1111-4111-8111-111111111111', now(),
  'Synthetic CI evidence: approved after controlled review.'
);

insert into public.tool_integrations (
  tool_id, integration_name, integration_type, auth_method, docs_url, supports_actions
) values (
  '22222222-2222-4222-8222-222222222222',
  'Synthetic draft integration', 'native_api', 'api_key',
  'https://example.test/docs', '["read_status"]'::jsonb
);

do $$
declare
  v_rejected boolean := false;
begin
  begin
    insert into public.tool_integrations (
      tool_id, integration_name, integration_type, auth_method, docs_url,
      supports_actions, status, last_tested_at, test_evidence_url
    ) values (
      '22222222-2222-4222-8222-222222222222',
      'Invalid synthetic integration', 'native_api', 'api_key',
      'https://example.test/docs', '["read_status"]'::jsonb,
      'verified', now(), 'https://example.test/evidence'
    );
  exception when check_violation then
    v_rejected := true;
  end;
  if not v_rejected then
    raise exception 'Verified integration without approver audit was accepted';
  end if;
end
$$;

insert into public.tool_integrations (
  tool_id, integration_name, integration_type, auth_method, docs_url,
  supports_actions, status, last_tested_at, test_evidence_url,
  verified_by, verified_at, verification_notes
) values (
  '22222222-2222-4222-8222-222222222222',
  'Synthetic verified integration', 'native_api', 'api_key',
  'https://example.test/docs', '["read_status"]'::jsonb,
  'verified', now(), 'https://example.test/evidence',
  '11111111-1111-4111-8111-111111111111', now(),
  'Synthetic CI evidence: endpoint test passed with expected response.'
);

do $$
begin
  if not exists (
    select 1 from public.solution_service_rates
    where service_code = 'approval_audit_smoke_valid' and verified and active
      and verified_by = '11111111-1111-4111-8111-111111111111'
  ) then
    raise exception 'Valid audited service rate was not persisted';
  end if;
  if not exists (
    select 1 from public.tool_integrations
    where integration_name = 'Synthetic verified integration' and status = 'verified'
      and verified_by = '11111111-1111-4111-8111-111111111111'
  ) then
    raise exception 'Valid audited integration was not persisted';
  end if;
end
$$;

rollback;

select 'approval audit migration smoke tests passed' as result;
