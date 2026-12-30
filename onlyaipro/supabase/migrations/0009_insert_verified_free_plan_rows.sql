-- Insert verified free and free-trial plan rows after the official pricing
-- source records have been seeded by migrations 0007 and 0008.
with seed(slug,source_url,plan_key,plan_name,pricing) as (values
 ('chatgpt','https://chatgpt.com/pricing/','free','Free','free'),
 ('claude','https://claude.com/pricing','free','Free','free'),
 ('github-copilot','https://github.com/features/copilot/plans','free','Free','free'),
 ('gamma','https://gamma.app/pricing','free','Free','free'),
 ('canva-ai','https://www.canva.com/pricing/','free','Free','free'),
 ('zapier','https://zapier.com/pricing','free','Free','free'),
 ('runway','https://help.runwayml.com/hc/en-us/articles/50404627334547-Free-plan-details','free','Free','free'),
 ('adobe-firefly','https://www.adobe.com/products/firefly/plans.html','free','Firefly Free','free'),
 ('elevenlabs','https://elevenlabs.io/pricing','free','Free','free'),
 ('perplexity','https://www.perplexity.ai/help-center/en/articles/11187416-which-perplexity-subscription-plan-is-right-for-you','standard-free','Standard (Free)','free'),
 ('replit-agent','https://docs.replit.com/billing/ai-billing','free-mode','Free Mode','free'),
 ('cursor','https://cursor.com/start','hobby','Hobby','free'),
 ('notion-ai','https://www.notion.com/help/complimentary-ai-responses','ai-trial','AI trial on Free plan','free_trial')
)
insert into public.pricing_plans(tool_id,plan_key,plan_name,pricing,source_id,verification,last_verified_at,active)
select t.id,s.plan_key,s.plan_name,s.pricing::public.pricing_model,ts.id,'verified',now(),true
from seed s
join public.tools t on t.slug=s.slug
join public.tool_sources ts on ts.tool_id=t.id and ts.source_url=s.source_url
on conflict(tool_id,plan_key) do update set
 plan_name=excluded.plan_name,pricing=excluded.pricing,amount=null,currency=null,billing_interval=null,
 source_id=excluded.source_id,verification=excluded.verification,last_verified_at=now(),active=true;
