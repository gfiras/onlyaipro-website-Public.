-- Public source references are safe to expose for published tools and are
-- necessary for transparent evidence links on tool profiles.
create policy "published tool evidence sources are readable"
on public.tool_sources for select to anon, authenticated
using (exists (select 1 from public.tools t where t.id=tool_sources.tool_id and t.status='published'));
grant select on public.tool_sources to anon, authenticated;

-- Starter task taxonomy. These are task labels, not claims about any vendor.
insert into public.tasks(slug) values
('write-blog-posts'),('rewrite-and-edit'),('translate-text'),('summarize-documents'),
('generate-images'),('edit-images'),('create-presentations'),('edit-videos'),
('generate-voiceovers'),('transcribe-audio'),('build-chatbots'),('automate-workflows'),
('research-information'),('analyze-spreadsheets'),('visualize-data'),('write-code'),
('debug-code'),('build-websites'),('create-marketing-content'),('manage-social-media'),
('detect-ai-content'),('check-plagiarism'),('learn-new-skills'),('manage-projects')
on conflict (slug) do nothing;

insert into public.task_translations(task_id,locale,name,synonyms)
select t.id,v.locale,v.name,v.synonyms
from public.tasks t
join (values
('write-blog-posts','en','Write blog posts',array['blog writing','articles','long form content']),('write-blog-posts','fr','Rédiger des articles',array['rédaction de blog','articles']),('write-blog-posts','ar','كتابة مقالات المدونات',array['كتابة المقالات','محتوى طويل']),
('rewrite-and-edit','en','Rewrite and edit text',array['proofreading','copy editing','rewrite']),('rewrite-and-edit','fr','Réécrire et corriger des textes',array['relecture','correction']),('rewrite-and-edit','ar','إعادة صياغة النصوص وتحريرها',array['تدقيق لغوي','تحرير النص']),
('translate-text','en','Translate text',array['translation','localization']),('translate-text','fr','Traduire des textes',array['traduction','localisation']),('translate-text','ar','ترجمة النصوص',array['ترجمة','تعريب']),
('summarize-documents','en','Summarize documents',array['summarization','summaries','extract key points']),('summarize-documents','fr','Résumer des documents',array['résumé','synthèse']),('summarize-documents','ar','تلخيص المستندات',array['تلخيص','استخراج الأفكار']),
('generate-images','en','Generate images',array['image generation','AI art','illustrations']),('generate-images','fr','Générer des images',array['génération d’images','illustrations']),('generate-images','ar','إنشاء الصور',array['توليد الصور','رسوم توضيحية']),
('edit-images','en','Edit images',array['photo editing','image enhancement']),('edit-images','fr','Modifier des images',array['retouche photo']),('edit-images','ar','تحرير الصور',array['تعديل الصور','تحسين الصور']),
('create-presentations','en','Create presentations',array['slides','pitch decks']),('create-presentations','fr','Créer des présentations',array['diapositives']),('create-presentations','ar','إنشاء العروض التقديمية',array['شرائح','عروض']),
('edit-videos','en','Edit videos',array['video editing','short clips','reels']),('edit-videos','fr','Monter des vidéos',array['montage vidéo','clips']),('edit-videos','ar','تحرير الفيديو',array['مونتاج','مقاطع قصيرة']),
('generate-voiceovers','en','Generate voiceovers',array['AI voice','text to speech']),('generate-voiceovers','fr','Générer des voix off',array['synthèse vocale']),('generate-voiceovers','ar','إنشاء التعليق الصوتي',array['تحويل النص إلى صوت']),
('transcribe-audio','en','Transcribe audio',array['speech to text','transcription']),('transcribe-audio','fr','Transcrire un audio',array['transcription audio']),('transcribe-audio','ar','تفريغ التسجيلات الصوتية',array['تحويل الصوت إلى نص']),
('build-chatbots','en','Build chatbots',array['conversational AI','virtual assistant']),('build-chatbots','fr','Créer des chatbots',array['assistant virtuel']),('build-chatbots','ar','إنشاء روبوتات محادثة',array['مساعد افتراضي']),
('automate-workflows','en','Automate workflows',array['workflow automation','no code automation']),('automate-workflows','fr','Automatiser des processus',array['automatisation']),('automate-workflows','ar','أتمتة سير العمل',array['أتمتة المهام']),
('research-information','en','Research information',array['web research','fact finding']),('research-information','fr','Rechercher des informations',array['recherche web']),('research-information','ar','البحث عن المعلومات',array['بحث','جمع المعلومات']),
('analyze-spreadsheets','en','Analyze spreadsheets',array['excel analysis','spreadsheet formulas']),('analyze-spreadsheets','fr','Analyser des feuilles de calcul',array['analyse excel']),('analyze-spreadsheets','ar','تحليل جداول البيانات',array['تحليل إكسل']),
('visualize-data','en','Visualize data',array['charts','dashboards']),('visualize-data','fr','Visualiser des données',array['graphiques']),('visualize-data','ar','تصوير البيانات',array['مخططات','لوحات بيانات']),
('write-code','en','Write code',array['coding','programming']),('write-code','fr','Écrire du code',array['programmation']),('write-code','ar','كتابة الأكواد',array['برمجة','تطوير']),
('debug-code','en','Debug code',array['fix bugs','troubleshooting code']),('debug-code','fr','Déboguer du code',array['corriger des bugs']),('debug-code','ar','تصحيح الأكواد',array['إصلاح الأخطاء البرمجية']),
('build-websites','en','Build websites',array['website builder','web development']),('build-websites','fr','Créer des sites web',array['développement web']),('build-websites','ar','إنشاء المواقع',array['تطوير الويب']),
('create-marketing-content','en','Create marketing content',array['ad copy','campaign content']),('create-marketing-content','fr','Créer du contenu marketing',array['publicité']),('create-marketing-content','ar','إنشاء محتوى تسويقي',array['إعلانات','حملات تسويقية']),
('manage-social-media','en','Manage social media',array['social scheduling','social posts']),('manage-social-media','fr','Gérer les réseaux sociaux',array['publication sociale']),('manage-social-media','ar','إدارة وسائل التواصل الاجتماعي',array['منشورات','جدولة المحتوى']),
('detect-ai-content','en','Detect AI-generated content',array['AI detector']),('detect-ai-content','fr','Détecter les contenus générés par IA',array['détecteur IA']),('detect-ai-content','ar','كشف المحتوى المولد بالذكاء الاصطناعي',array['كاشف الذكاء الاصطناعي']),
('check-plagiarism','en','Check plagiarism',array['similarity checker']),('check-plagiarism','fr','Vérifier le plagiat',array['détection de plagiat']),('check-plagiarism','ar','كشف الانتحال',array['فحص السرقة الأدبية']),
('learn-new-skills','en','Learn new skills',array['tutoring','study assistant']),('learn-new-skills','fr','Apprendre de nouvelles compétences',array['apprentissage']),('learn-new-skills','ar','تعلم مهارات جديدة',array['تعليم','مساعد دراسة']),
('manage-projects','en','Manage projects',array['project management','task management']),('manage-projects','fr','Gérer des projets',array['gestion de projet']),('manage-projects','ar','إدارة المشاريع',array['إدارة المهام'])
) as v(slug,locale,name,synonyms) on v.slug=t.slug
on conflict (task_id,locale) do update set name=excluded.name,synonyms=excluded.synonyms;
