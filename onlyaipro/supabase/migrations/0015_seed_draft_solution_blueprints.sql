-- Seed only unverified blueprint shells for the Solution Studio library.
-- These records are deliberately draft/untested: no component integrations,
-- provider prices, service rates, delivery estimates, or quote readiness are implied.
-- Safe to apply only after the migration set has been reviewed for the target DB.

with blueprint_seed(slug, business_domain, option_tier, outcome, constraints) as (
  values
    (
      'appointment-booking-workflow',
      'appointments',
      'starter',
      'A web-based appointment request and scheduling workflow with staff review, calendar visibility, and customer notifications.',
      '["Draft only: confirm country-specific privacy and consumer rules.","Do not collect or process patient records or health details in this baseline.","Calendar, messaging, identity, and hosting integrations must be independently verified before use.","Define cancellation, rescheduling, time-zone, and staff-approval rules with the customer."]'::jsonb
    ),
    (
      'lead-capture-and-crm',
      'sales',
      'starter',
      'A lead-capture workflow that validates inquiries, routes them to an approved customer-management system, and notifies the responsible team.',
      '["Draft only: confirm consent, retention, and marketing requirements for the target jurisdiction.","CRM, email, messaging, and automation integrations must be independently verified before use.","Define duplicate handling, ownership, opt-out, and failure-retry behavior.","Do not promise conversion improvements or revenue outcomes."]'::jsonb
    ),
    (
      'customer-support-knowledge-assistant',
      'customer_support',
      'balanced',
      'A knowledge-grounded support assistant that answers approved FAQs, captures unresolved questions, and escalates uncertain cases to a human.',
      '["Draft only: approved knowledge sources and content owners are required.","AI model, retrieval, ticketing, and channel integrations must be independently verified before use.","Define human escalation, unsafe-answer handling, and audit requirements.","The assistant must not issue refunds, change accounts, or make binding commitments autonomously."]'::jsonb
    )
),
inserted as (
  insert into public.solution_blueprints (
    slug, business_domain, option_tier, outcome, status, test_status, constraints
  )
  select slug, business_domain, option_tier, outcome, 'draft', 'untested', constraints
  from blueprint_seed
  on conflict (slug) do update set
    business_domain = excluded.business_domain,
    outcome = excluded.outcome,
    constraints = excluded.constraints,
    updated_at = now()
  returning id, slug
),
translation_seed(slug, locale, title, summary) as (
  values
    ('appointment-booking-workflow', 'en', 'Appointment booking workflow', 'A draft foundation for appointment requests, staff scheduling, calendar visibility, and customer notifications.'),
    ('appointment-booking-workflow', 'fr', 'Flux de réservation de rendez-vous', 'Une base préliminaire pour les demandes de rendez-vous, la planification du personnel, le calendrier et les notifications.'),
    ('appointment-booking-workflow', 'ar', 'سير عمل حجز المواعيد', 'قاعدة أولية لطلبات المواعيد وجدولة الموظفين وعرض التقويم وإشعارات العملاء.'),
    ('lead-capture-and-crm', 'en', 'Lead capture and CRM workflow', 'A draft foundation for collecting inquiries, routing leads, and notifying the responsible team.'),
    ('lead-capture-and-crm', 'fr', 'Collecte de prospects et flux CRM', 'Une base préliminaire pour recueillir les demandes, acheminer les prospects et informer l’équipe responsable.'),
    ('lead-capture-and-crm', 'ar', 'جمع العملاء المحتملين وربطهم بنظام CRM', 'قاعدة أولية لجمع الاستفسارات وتوجيه العملاء المحتملين وإخطار الفريق المسؤول.'),
    ('customer-support-knowledge-assistant', 'en', 'Customer support knowledge assistant', 'A draft foundation for answers grounded in approved knowledge, with human escalation for uncertain cases.'),
    ('customer-support-knowledge-assistant', 'fr', 'Assistant de support basé sur les connaissances', 'Une base préliminaire pour répondre à partir de sources approuvées et transférer les cas incertains à une personne.'),
    ('customer-support-knowledge-assistant', 'ar', 'مساعد دعم العملاء المعتمد على المعرفة', 'قاعدة أولية لإجابات تستند إلى مصادر معتمدة مع إحالة الحالات غير الواضحة إلى موظف مختص.')
)
insert into public.solution_blueprint_translations (blueprint_id, locale, title, summary)
select b.id, t.locale, t.title, t.summary
from translation_seed t
join public.solution_blueprints b on b.slug = t.slug
on conflict (blueprint_id, locale) do update set
  title = excluded.title,
  summary = excluded.summary;
