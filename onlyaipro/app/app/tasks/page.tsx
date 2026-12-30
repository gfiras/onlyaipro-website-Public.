import Link from "next/link";
import { supabase } from "@/lib/supabase";

type Task = { slug: string; task_translations: { locale: string; name: string }[] };

const copy = {
  en: { back: "← Discover", kicker: "BROWSE BY TASK", title: "What do you want to get done?", lead: "Choose a task to find AI tools suited to the work you need to do.", empty: "Tasks are temporarily unavailable." },
  fr: { back: "← Découvrir", kicker: "EXPLORER PAR TÂCHE", title: "Que souhaitez-vous accomplir ?", lead: "Choisissez une tâche pour découvrir les outils IA adaptés à votre travail.", empty: "Les tâches sont temporairement indisponibles." },
  ar: { back: "← اكتشف", kicker: "تصفح حسب المهمة", title: "ما الذي تريد إنجازه؟", lead: "اختر مهمة لاكتشاف أدوات الذكاء الاصطناعي المناسبة للعمل الذي تريد القيام به.", empty: "المهام غير متاحة مؤقتاً." }
};

export default async function TasksPage({ searchParams }: { searchParams: Promise<{ locale?: string }> }) {
  const params = await searchParams;
  const locale = (["en", "fr", "ar"].includes(params.locale ?? "") ? params.locale : "en") as "en" | "fr" | "ar";
  const t = copy[locale];
  const { data } = supabase
    ? await supabase.from("tasks").select("slug,task_translations!inner(locale,name)").eq("is_active", true).eq("task_translations.locale", locale).order("slug")
    : { data: null };
  const tasks = (data ?? []) as Task[];
  return <main lang={locale} dir={locale === "ar" ? "rtl" : "ltr"} className="content-page">
    <Link href={`/?locale=${locale}`}>{t.back}</Link>
    <span className="kicker">{t.kicker}</span>
    <h1>{t.title}</h1>
    <p className="lead">{t.lead}</p>
    {tasks.length ? <div className="category-grid">{tasks.map((task) => {
      const name = task.task_translations[0]?.name;
      return <Link className="category-card" href={`/?task=${encodeURIComponent(name)}&locale=${locale}#search`} key={task.slug}>
        <span>{name}</span><span className="arrow">↗</span>
      </Link>;
    })}</div> : <p role="status">{t.empty}</p>}
  </main>;
}
