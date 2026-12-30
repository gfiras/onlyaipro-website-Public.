-- Official US list prices checked on 2026-12-30.
-- Annual prices store the total annual charge; limits preserve monthly equivalents,
-- billing basis, per-seat units, and vendor caveats. Local prices/tax may vary.
-- Official US list prices checked 2026-12-30. Region/tax and usage-based charges may vary.
insert into public.tool_sources(tool_id,source_type,source_url,supports_claims,reliability,checked_at)
select t.id,'pricing',s.source_url,array['paid_plan_price','billing_period','plan_identity'],'official',now()
from (values
 ('chatgpt','https://chatgpt.com/pricing/'),
 ('claude','https://claude.com/pricing'),
 ('perplexity','https://www.perplexity.ai/help-center/en/articles/11187416-which-perplexity-subscription-plan-is-right-for-you'),
 ('github-copilot','https://github.com/features/copilot/plans'),
 ('gamma','https://gamma.app/pricing'),
 ('canva-ai','https://www.canva.com/pricing/'),
 ('zapier','https://zapier.com/pricing'),
 ('runway','https://app.runwayml.com/'),
 ('replit-agent','https://replit.com/'),
 ('adobe-firefly','https://www.adobe.com/products/firefly/plans.html'),
 ('elevenlabs','https://elevenlabs.io/pricing'),
 ('notion-ai','https://www.notion.com/pricing')
) as s(slug,source_url)
join public.tools t on t.slug=s.slug
where not exists(select 1 from public.tool_sources x where x.tool_id=t.id and x.source_url=s.source_url);

with plans(slug,source_url,plan_key,plan_name,amount,currency,billing_interval,limits) as (values
 ('chatgpt','https://chatgpt.com/pricing/','go','Go',8,'USD','month','{"market":"US","price_note":"US list price; localized pricing may vary."}'::jsonb),
 ('chatgpt','https://chatgpt.com/pricing/','plus','Plus',20,'USD','month','{"market":"US","price_note":"US list price; localized pricing may vary."}'::jsonb),
 ('claude','https://claude.com/pricing','pro-monthly','Pro (monthly)',20,'USD','month','{"market":"US","price_note":"Annual subscription is also offered at $200 billed upfront."}'::jsonb),
 ('claude','https://claude.com/pricing','pro-annual','Pro (annual)',200,'USD','year','{"market":"US","price_note":"Annual subscription billed upfront; equivalent to about $16.67/month."}'::jsonb),
 ('perplexity','https://www.perplexity.ai/help-center/en/articles/11187416-which-perplexity-subscription-plan-is-right-for-you','pro-monthly','Pro (monthly)',20,'USD','month','{"market":"US","price_note":"US list price; annual option is also available."}'::jsonb),
 ('perplexity','https://www.perplexity.ai/help-center/en/articles/11187416-which-perplexity-subscription-plan-is-right-for-you','pro-annual','Pro (annual)',200,'USD','year','{"market":"US","price_note":"Annual subscription billed upfront."}'::jsonb),
 ('github-copilot','https://github.com/features/copilot/plans','pro','Pro',10,'USD','month','{"market":"US","billing_unit":"per user","price_note":"Individual plan; usage-based AI credits may be billed separately."}'::jsonb),
 ('github-copilot','https://github.com/features/copilot/plans','business','Business',19,'USD','month','{"market":"US","billing_unit":"per seat","price_note":"Per granted seat; organization plan."}'::jsonb),
 ('gamma','https://gamma.app/pricing','plus','Plus',108,'USD','year','{"market":"US","monthly_equivalent_usd":9,"billed_annually":true}'::jsonb),
 ('gamma','https://gamma.app/pricing','pro','Pro',216,'USD','year','{"market":"US","monthly_equivalent_usd":18,"billed_annually":true}'::jsonb),
 ('gamma','https://gamma.app/pricing','ultra','Ultra',1080,'USD','year','{"market":"US","monthly_equivalent_usd":90,"billed_annually":true}'::jsonb),
 ('canva-ai','https://www.canva.com/pricing/','pro','Pro',18,'USD','month','{"market":"US","billing_unit":"per person"}'::jsonb),
 ('canva-ai','https://www.canva.com/pricing/','business','Business',25,'USD','month','{"market":"US","billing_unit":"per person"}'::jsonb),
 ('zapier','https://zapier.com/pricing','professional','Professional (starting)',239.88,'USD','year','{"market":"US","monthly_equivalent_usd":19.99,"billed_annually":true,"starting_price":true,"price_note":"Starting price; task volume changes the price."}'::jsonb),
 ('zapier','https://zapier.com/pricing','team','Team (starting)',828,'USD','year','{"market":"US","monthly_equivalent_usd":69,"billed_annually":true,"starting_price":true,"price_note":"Starting price; task volume changes the price."}'::jsonb),
 ('runway','https://app.runwayml.com/','standard','Standard',144,'USD','year','{"market":"US","monthly_equivalent_usd":12,"billed_annually":true}'::jsonb),
 ('runway','https://app.runwayml.com/','pro','Pro',336,'USD','year','{"market":"US","monthly_equivalent_usd":28,"billed_annually":true}'::jsonb),
 ('runway','https://app.runwayml.com/','max','Max',912,'USD','year','{"market":"US","monthly_equivalent_usd":76,"billed_annually":true}'::jsonb),
 ('replit-agent','https://replit.com/','core','Core',216,'USD','year','{"market":"US","monthly_equivalent_usd":18,"billed_annually":true}'::jsonb),
 ('replit-agent','https://replit.com/','pro','Pro',1080,'USD','year','{"market":"US","monthly_equivalent_usd":90,"billed_annually":true}'::jsonb),
 ('adobe-firefly','https://www.adobe.com/products/firefly/plans.html','standard','Standard',9.99,'USD','month','{"market":"US","price_note":"Limited generative credits; see vendor plan details."}'::jsonb),
 ('adobe-firefly','https://www.adobe.com/products/firefly/plans.html','pro','Pro',19.99,'USD','month','{"market":"US","price_note":"See vendor plan details for generative credit allowance."}'::jsonb),
 ('adobe-firefly','https://www.adobe.com/products/firefly/plans.html','pro-plus','Pro Plus',49.99,'USD','month','{"market":"US","price_note":"See vendor plan details for generative credit allowance."}'::jsonb),
 ('adobe-firefly','https://www.adobe.com/products/firefly/plans.html','premium','Premium',199.99,'USD','month','{"market":"US","price_note":"See vendor plan details for generative credit allowance."}'::jsonb),
 ('elevenlabs','https://elevenlabs.io/pricing','starter','Starter',6,'USD','month','{"market":"US","price_note":"Monthly billing; first-month promotions may differ."}'::jsonb),
 ('elevenlabs','https://elevenlabs.io/pricing','creator','Creator',22,'USD','month','{"market":"US","price_note":"Monthly billing; first-month promotions may differ."}'::jsonb),
 ('elevenlabs','https://elevenlabs.io/pricing','pro','Pro',99,'USD','month','{"market":"US"}'::jsonb),
 ('notion-ai','https://www.notion.com/pricing','business','Business',20,'USD','month','{"market":"US","billing_unit":"per member","price_note":"Business plan includes Notion AI features; check workspace eligibility and AI credit terms."}'::jsonb)
)
insert into public.pricing_plans(tool_id,plan_key,plan_name,pricing,amount,currency,billing_interval,limits,source_id,verification,last_verified_at,active)
select t.id,p.plan_key,p.plan_name,'paid',p.amount,p.currency,p.billing_interval,p.limits,s.id,'verified',now(),true
from plans p
join public.tools t on t.slug=p.slug
join public.tool_sources s on s.tool_id=t.id and s.source_url=p.source_url
on conflict(tool_id,plan_key) do update set
 plan_name=excluded.plan_name,pricing=excluded.pricing,amount=excluded.amount,currency=excluded.currency,
 billing_interval=excluded.billing_interval,limits=excluded.limits,source_id=excluded.source_id,
 verification='verified',last_verified_at=now(),active=true;
