-- Add remaining officially documented free/free-trial access modes.
-- Replit Free Mode is a no-cost mode; Notion AI is a complimentary trial on its Free plan.
with seed(slug,source_url,plan_key,plan_name,pricing,supports_claim) as (values
 ('perplexity','https://www.perplexity.ai/help-center/en/articles/11187416-which-perplexity-subscription-plan-is-right-for-you','standard-free','Standard (Free)','free','free_standard_tier'),
 ('replit-agent','https://docs.replit.com/billing/ai-billing','free-mode','Free Mode','free','free_mode_no_cost'),
 ('cursor','https://cursor.com/start','hobby','Hobby','free','free_hobby_plan'),
 ('notion-ai','https://www.notion.com/help/complimentary-ai-responses','ai-trial','AI trial on Free plan','free_trial','complimentary_ai_responses')
),
sources as (
 insert into public.tool_sources(tool_id,source_type,source_url,supports_claims,reliability,checked_at)
 select t.id,'pricing',s.source_url,array[s.supports_claim],'official',now()
 from seed s join public.tools t on t.slug=s.slug
 where not exists(select 1 from public.tool_sources x where x.tool_id=t.id and x.source_url=s.source_url)
 returning tool_id,source_url,id
),
all_sources as (
 select t.id as tool_id,s.plan_key,s.plan_name,s.pricing,ts.id as source_id
 from seed s join public.tools t on t.slug=s.slug
 join public.tool_sources ts on ts.tool_id=t.id and ts.source_url=s.source_url
)
insert into public.pricing_plans(tool_id,plan_key,plan_name,pricing,source_id,verification,last_verified_at,active)
select tool_id,plan_key,plan_name,pricing::public.pricing_model,source_id,'verified',now(),true from all_sources
on conflict(tool_id,plan_key) do update set
 plan_name=excluded.plan_name,pricing=excluded.pricing,amount=null,currency=null,billing_interval=null,
 source_id=excluded.source_id,verification=excluded.verification,last_verified_at=now(),active=true;
