-- Seed only free tiers that were verified against official pricing/help pages on 2026-12-30.
-- No paid amounts are inferred; all paid prices remain unknown until separately verified.
with seed(slug,source_url) as (values
 ('chatgpt','https://chatgpt.com/pricing/'),
 ('claude','https://claude.com/pricing'),
 ('github-copilot','https://github.com/features/copilot/plans'),
 ('gamma','https://gamma.app/pricing'),
 ('canva-ai','https://www.canva.com/pricing/'),
 ('zapier','https://zapier.com/pricing'),
 ('runway','https://help.runwayml.com/hc/en-us/articles/50404627334547-Free-plan-details'),
 ('adobe-firefly','https://www.adobe.com/products/firefly/plans.html'),
 ('elevenlabs','https://elevenlabs.io/pricing')
),
sources as (
 insert into public.tool_sources(tool_id,source_type,source_url,supports_claims,reliability,checked_at)
 select t.id,'pricing',s.source_url,array['free_plan_availability'],'official',now()
 from seed s join public.tools t on t.slug=s.slug
 where not exists(select 1 from public.tool_sources x where x.tool_id=t.id and x.source_url=s.source_url)
 returning tool_id,source_url,id
),
all_sources as (
 select t.id as tool_id,s.source_url,ts.id as source_id
 from seed s join public.tools t on t.slug=s.slug
 join public.tool_sources ts on ts.tool_id=t.id and ts.source_url=s.source_url
)
insert into public.pricing_plans(tool_id,plan_key,plan_name,pricing,source_id,verification,last_verified_at,active)
select tool_id,'free','Free','free',source_id,'verified',now(),true from all_sources
on conflict(tool_id,plan_key) do update set
 plan_name='Free',pricing='free',amount=null,currency=null,billing_interval=null,
 source_id=excluded.source_id,verification='verified',last_verified_at=now(),active=true;
