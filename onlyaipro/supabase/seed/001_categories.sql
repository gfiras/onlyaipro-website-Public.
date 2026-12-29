-- Starter taxonomy for OnlyAiPro. No vendor claims or prices are fabricated.
insert into public.categories(slug, sort_order)
values
('writing-content',1),('images-design',2),('video-audio',3),
('chatbots-assistants',4),('automation-agents',5),('websites-apps',6),
('marketing-sales',7),('data-analytics',8),('coding-development',9),
('detection-verification',10),('education-learning',11),('business-management',12)
on conflict (slug) do update set sort_order = excluded.sort_order;

insert into public.category_translations(category_id, locale, name)
select c.id, v.locale, v.name
from public.categories c
join (values
('writing-content','en','Writing & Content'),('writing-content','fr','Rédaction et contenu'),('writing-content','ar','الكتابة والمحتوى'),
('images-design','en','Images & Design'),('images-design','fr','Images et design'),('images-design','ar','الصور والتصميم'),
('video-audio','en','Video & Audio'),('video-audio','fr','Vidéo et audio'),('video-audio','ar','الفيديو والصوت'),
('chatbots-assistants','en','Chatbots & Assistants'),('chatbots-assistants','fr','Chatbots et assistants'),('chatbots-assistants','ar','روبوتات المحادثة والمساعدون'),
('automation-agents','en','Automation & Agents'),('automation-agents','fr','Automatisation et agents'),('automation-agents','ar','الأتمتة والوكلاء'),
('websites-apps','en','Websites & Apps'),('websites-apps','fr','Sites web et applications'),('websites-apps','ar','المواقع والتطبيقات'),
('marketing-sales','en','Marketing & Sales'),('marketing-sales','fr','Marketing et ventes'),('marketing-sales','ar','التسويق والمبيعات'),
('data-analytics','en','Data & Analytics'),('data-analytics','fr','Données et analytique'),('data-analytics','ar','البيانات والتحليلات'),
('coding-development','en','Coding & Development'),('coding-development','fr','Programmation et développement'),('coding-development','ar','البرمجة والتطوير'),
('detection-verification','en','Detection & Verification'),('detection-verification','fr','Détection et vérification'),('detection-verification','ar','الكشف والتحقق'),
('education-learning','en','Education & Learning'),('education-learning','fr','Éducation et apprentissage'),('education-learning','ar','التعليم والتعلم'),
('business-management','en','Business Management'),('business-management','fr','Gestion d’entreprise'),('business-management','ar','إدارة الأعمال')
) as v(slug,locale,name) on v.slug=c.slug
on conflict (category_id, locale) do update set name = excluded.name;
