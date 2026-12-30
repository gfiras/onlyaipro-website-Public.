"use client";

import { FormEvent, useEffect, useState } from "react";
import { supabase } from "@/lib/supabase";

type Category = { id: string; slug: string; sort_order: number; category_translations: { locale: string; name: string }[] };
type Tool = { id: string; slug: string; website_url: string | null; score: number; verification: string; tool_translations: { name: string; tagline: string | null; locale: string }[] };
type DiscoverRow = { id: string; slug: string; website_url: string | null; score: number; verification: string; name: string; tagline: string | null };

const copy = {
  en: { nav: "Discover", compare: "Compare", guides: "Guides", sign: "About", login: "Admin sign in", eyebrow: "Find the right AI for the work that matters", title: "Less searching.\nBetter decisions.", sub: "Describe what you want to accomplish. Discover AI tools that fit your task, budget, and workflow.", placeholder: "e.g. I need to turn long videos into short social clips…", cta: "Find matching tools", categories: "Explore by category", popular: "A clearer way to choose", step1: "Describe your goal", step2: "Compare what matters", step3: "Choose with confidence", note: "Independent discovery. Clear sources. No paid ranking.", empty: "No matching published tools yet. Try a broader task.", loading: "Searching the catalog…", error: "Could not reach the catalog. Check the connection settings." },
  fr: { nav: "Découvrir", compare: "Comparer", guides: "Guides", sign: "À propos", login: "Connexion admin", eyebrow: "Trouvez l’IA adaptée à vos besoins", title: "Moins de recherche.\nDe meilleurs choix.", sub: "Décrivez votre objectif. Découvrez les outils IA adaptés à votre tâche, votre budget et votre méthode de travail.", placeholder: "Ex. : Je veux transformer de longues vidéos en clips courts…", cta: "Trouver des outils", categories: "Explorer par catégorie", popular: "Une façon plus claire de choisir", step1: "Décrivez votre objectif", step2: "Comparez l’essentiel", step3: "Choisissez en confiance", note: "Découverte indépendante. Sources claires. Aucun classement payant.", empty: "Aucun outil publié ne correspond. Essayez une recherche plus large.", loading: "Recherche dans le catalogue…", error: "Connexion au catalogue impossible. Vérifiez la configuration." },
  ar: { nav: "اكتشف", compare: "قارن", guides: "الأدلة", sign: "حول المنصة", login: "دخول الإدارة", eyebrow: "اعثر على الذكاء الاصطناعي المناسب لعملك", title: "بحث أقل.\nاختيارات أفضل.", sub: "صف ما تريد إنجازه، واكتشف أدوات الذكاء الاصطناعي المناسبة لمهمتك وميزانيتك وطريقة عملك.", placeholder: "مثال: أريد تحويل الفيديوهات الطويلة إلى مقاطع قصيرة…", cta: "اعثر على الأدوات", categories: "استكشف حسب المجال", popular: "طريقة أوضح للاختيار", step1: "صف هدفك", step2: "قارن ما يهمك", step3: "اختر بثقة", note: "اكتشاف مستقل. مصادر واضحة. لا ترتيب مدفوع.", empty: "لا توجد أدوات منشورة مطابقة بعد. جرّب وصفاً أوسع.", loading: "جارٍ البحث في الدليل…", error: "تعذر الاتصال بالدليل. تحقق من إعدادات الاتصال." }
};

const icons = ["✍", "✳", "▶", "◉", "⌘", "▧", "↗", "▥", "</>", "✓", "▱", "▦"];

export default function Home() {
  const [locale, setLocale] = useState<"en" | "fr" | "ar">("en");
  const [categories, setCategories] = useState<Category[]>([]);
  const [tools, setTools] = useState<Tool[]>([]);
  const [query, setQuery] = useState("");
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState("");
  const [selected, setSelected] = useState<string[]>([]);
  const [menuOpen, setMenuOpen] = useState(false);
  const t = copy[locale];
  const rtl = locale === "ar";
  const navLabels = {
    en: ["Home", "AI Tools", "Categories", "Tasks", "Compare", "Guides", "About"],
    fr: ["Accueil", "Outils IA", "Catégories", "Tâches", "Comparer", "Guides", "À propos"],
    ar: ["الرئيسية", "أدوات الذكاء الاصطناعي", "التصنيفات", "المهام", "المقارنة", "الأدلة", "حول المنصة"]
  }[locale];

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const requested = params.get("locale");
    const task = params.get("task");
    if (requested && ["en", "fr", "ar"].includes(requested)) setLocale(requested as "en" | "fr" | "ar");
    if (task) setQuery(task);
  }, []);

  useEffect(() => {
    document.documentElement.lang = locale;
    document.documentElement.dir = locale === "ar" ? "rtl" : "ltr";
  }, [locale]);

  useEffect(() => {
    if (!supabase) return;
    supabase.from("categories").select("id,slug,sort_order,category_translations(locale,name)").eq("is_active", true).order("sort_order")
      .then(({ data }) => setCategories((data ?? []) as Category[]));
  }, []);

  async function search(event: FormEvent) {
    event.preventDefault();
    if (!query.trim() || !supabase) { setMessage(t.error); return; }
    setLoading(true); setMessage("");
    try {
      const response = await fetch("/api/discover", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ task: query.trim(), locale }) });
      const payload = await response.json() as { results?: DiscoverRow[]; error?: string };
      const data = response.ok ? payload.results ?? [] : null;
      setTools(data ? data.map((row) => ({ id: row.id, slug: row.slug, website_url: row.website_url, score: row.score, verification: row.verification, tool_translations: [{ name: row.name, tagline: row.tagline, locale }] })) : []);
      setMessage(!response.ok ? (payload.error ?? t.error) : (data?.length ? "" : t.empty));
    } catch {
      setTools([]);
      setMessage(t.error);
    } finally {
      setLoading(false);
    }
  }

  return <main dir={rtl ? "rtl" : "ltr"} className={rtl ? "rtl" : ""}>
    <header className="topbar" id="top"><a className="brand" href="#top"><span className="brand-mark">O</span>OnlyAiPro</a><button className="menu-toggle" type="button" aria-label={menuOpen ? "Close navigation" : "Open navigation"} aria-expanded={menuOpen} aria-controls="primary-navigation" onClick={() => setMenuOpen(open => !open)}><span></span><span></span><span></span></button><nav id="primary-navigation" className={menuOpen ? "primary-nav is-open" : "primary-nav"} aria-label="Main navigation"><a href="#top" onClick={() => setMenuOpen(false)}>{navLabels[0]}</a><a href="#search" onClick={() => setMenuOpen(false)}>{navLabels[1]}</a><a href="#categories" onClick={() => setMenuOpen(false)}>{navLabels[2]}</a><a href={`/tasks?locale=${locale}`} onClick={() => setMenuOpen(false)}>{navLabels[3]}</a><a href={`/compare?locale=${locale}`}>{navLabels[4]}</a><a href={`/guides?locale=${locale}`}>{navLabels[5]}</a><a href={`/about?locale=${locale}`}>{navLabels[6]}</a></nav><div className="header-actions"><a className="signin" href={`/admin?locale=${locale}`} onClick={() => setMenuOpen(false)}>{t.login}</a><select aria-label="Language" value={locale} onChange={e => { setLocale(e.target.value as "en"|"fr"|"ar"); setMenuOpen(false); }}><option value="en">EN</option><option value="fr">FR</option><option value="ar">AR</option></select></div></header>
    <section className="hero"><div className="hero-copy"><div className="eyebrow"><span></span>{t.eyebrow}</div><h1>{t.title.split("\n").map((line,i)=><span key={i}>{line}{i===0?<br/>:null}</span>)}</h1><p>{t.sub}</p>
      <form id="search" className="searchbox" onSubmit={search}><span className="search-icon">⌕</span><input value={query} onChange={e=>setQuery(e.target.value)} placeholder={t.placeholder} aria-label={t.placeholder}/><button disabled={loading}>{loading ? "…" : t.cta}<span>↗</span></button></form>
      <div className="trustline"><span>✓</span>{t.note}</div></div><div className="hero-art"><div className="orbit orbit-one"></div><div className="orbit orbit-two"></div><div className="orb-core">AI<span>✳</span></div><div className="float-card card-a"><b>✦</b><span>Discover</span></div><div className="float-card card-b"><b>◎</b><span>Compare</span></div><div className="float-card card-c"><b>↗</b><span>Choose</span></div><div className="spark s1">✳</div><div className="spark s2">✧</div></div></section>
    {message && <div className="result-message" role="status">{message}</div>}
    {tools.length > 0 && <section className="results"><div className="section-head"><div><span className="kicker">MATCHES</span><h2>{locale==="ar"?"الأدوات المناسبة":locale==="fr"?"Outils correspondants":"Matching tools"}</h2></div></div><div className="tool-grid">{tools.map(tool=><article className="tool-card" key={tool.id}><div className="tool-icon">✳</div><h3>{tool.tool_translations[0].name}</h3><p>{tool.tool_translations[0].tagline}</p><div className="data-row"><span>Match score</span><b>{tool.score}/100</b></div><small className="muted">Verification: {tool.verification.replace("_"," ")}</small><p><a href={"/tools/"+tool.slug+"?locale="+locale}>View details ↗</a></p><label className="compare-check"><input type="checkbox" checked={selected.includes(tool.id)} disabled={!selected.includes(tool.id) && selected.length>=5} onChange={e=>setSelected(current=>e.target.checked?[...current,tool.id]:current.filter(id=>id!==tool.id))}/> Compare</label></article>)}</div>{selected.length>=2 && <a className="primary-link" href={"/compare?ids="+selected.join(",")+"&locale="+locale}>Compare selected ({selected.length})</a>}</section>}
    <section id="categories" className="categories"><div className="section-head"><div><span className="kicker">THE AI LANDSCAPE</span><h2>{t.categories}</h2></div><span className="muted">12 fields · 3 languages</span></div><div className="category-grid">{(categories.length ? categories : []).map((c,i)=><a className="category-card" href={"/categories/"+c.slug+"?locale="+locale} key={c.id}><span className="category-icon">{icons[i] ?? "✳"}</span><span>{c.category_translations.find(x=>x.locale===locale)?.name ?? c.slug}</span><span className="arrow">↗</span></a>)}</div></section>
    <section id="how" className="how"><div className="section-head"><div><span className="kicker">THE ONLYAIPRO METHOD</span><h2>{t.popular}</h2></div></div><div className="steps"><article><span>01</span><h3>{t.step1}</h3><p>Start with your real task, not a list of product names.</p></article><article><span>02</span><h3>{t.step2}</h3><p>See pricing, language support, limitations, and verified sources.</p></article><article><span>03</span><h3>{t.step3}</h3><p>Make an informed choice with transparent, independent recommendations.</p></article></div></section>
    <footer><a className="brand" href="#"><span className="brand-mark">O</span>OnlyAiPro</a><span>Discover. Compare. Choose.</span><nav className="footer-links"><a href="/privacy">Privacy</a><a href="/terms">Terms</a><a href="/editorial-policy">Editorial policy</a><a href="/about">About</a><a href="/admin">Admin</a></nav><span>© {new Date().getFullYear()} OnlyAiPro</span></footer>
  </main>;
}
