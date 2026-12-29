-- Starter taxonomy for OnlyAiPro. No vendor claims or prices are fabricated.
with category_seed(slug, sort_order, en, fr, ar) as (
  values
  ('writing-content',1,'Writing & Content','Rédaction et contenu','الكتابة والمحتوى'),
  ('images-design',2,'Images & Design','Images et design','الصور والتصميم'),
  ('video-audio',3,'Video & Audio','Vidéo et audio','الفيديو والصوت'),
  ('chatbots-assistants',4,'Chatbots & Assistants','Chatbots et assistants','روبوتات المحادثation والمساعدون'),
  ('automation-agents',5,'Automation & Agents','Automatisation et agents','الأتمتة والوكلاء'),
  ('websites-apps',6,'Websites & Apps','Sites web et applications','المواقع والتطبيقات'),
  ('marketing-sales',7,'Marketing & Sales','Marketing et ventes','التسويق والمبيعات'),
  ('data-analytics',8,'Data & Analytics','Données et analytique','البيانات والتحليلات'),
  ('coding-development',9,'Coding & Development','Programmation et développement','البرمجة والتطوير'),
  ('detection-verification',10,'Detection & Verification','Détection et vérification','الكشف والتحقق'),
  ('education-learning',11,'Education & Learning','Éducation et apprentissage','التعليم والتعلم'),
  ('business-management',12,'Business Management','Gestion d’entreprise','إدارة الأعمال')
),
inserted as (
  insert into public.categories(slug, sort_order)
  select slug, sort_order from category_seed
  on conflict (slug) do update set sort_order = excluded.sort_order
  returning id, slug
)
insert into public.category_translations(category_id, locale, name)
select c.id, l.locale, l.name
from public.categories c
join category_seed s on s.slug = c.slug
cross join lateral (values ('en',s.en),('fr',s.fr),('ar',s.ar)) as l(locale,name)
on conflict (category_id, locale) do update set name = excluded.name;
