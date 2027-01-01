-- Acceptance checks for the draft Solution Studio blueprint seed.
-- Runs after all migrations and replays migration 0015 to verify idempotency.

do $$
declare
  blueprint_count integer;
  translation_count integer;
  incomplete_count integer;
begin
  select count(*) into blueprint_count
  from public.solution_blueprints
  where slug in (
    'appointment-booking-workflow',
    'lead-capture-and-crm',
    'customer-support-knowledge-assistant'
  );

  if blueprint_count <> 3 then
    raise exception 'Expected 3 seeded solution blueprints, found %', blueprint_count;
  end if;

  select count(*) into translation_count
  from public.solution_blueprint_translations t
  join public.solution_blueprints b on b.id = t.blueprint_id
  where b.slug in (
    'appointment-booking-workflow',
    'lead-capture-and-crm',
    'customer-support-knowledge-assistant'
  )
  and t.locale in ('en', 'fr', 'ar');

  if translation_count <> 9 then
    raise exception 'Expected 9 blueprint translations (3 locales x 3 blueprints), found %', translation_count;
  end if;

  select count(*) into incomplete_count
  from public.solution_blueprints
  where slug in (
    'appointment-booking-workflow',
    'lead-capture-and-crm',
    'customer-support-knowledge-assistant'
  )
  and (status <> 'draft' or test_status <> 'untested');

  if incomplete_count <> 0 then
    raise exception 'Draft blueprint seed contains rows that are not draft/untested';
  end if;

  if exists (
    select 1
    from public.solution_blueprints b
    left join public.solution_blueprint_translations t on t.blueprint_id = b.id
    where b.slug in (
      'appointment-booking-workflow',
      'lead-capture-and-crm',
      'customer-support-knowledge-assistant'
    )
    group by b.id
    having count(distinct t.locale) <> 3
  ) then
    raise exception 'At least one seeded blueprint is missing an en/fr/ar translation';
  end if;
end;
$$;
