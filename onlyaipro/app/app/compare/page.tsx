"use client";
import Link from "next/link";
import { Suspense, useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import { supabase } from "@/lib/supabase";

type Item = { id:string; slug:string; website_url:string|null; tool_translations:{name:string;tagline:string|null}[]; pricing_plans:{plan_name:string;pricing:string;amount:number|null;currency:string|null;billing_interval:string|null;verification:string}[]; tool_languages:{language_code:string;capability:string;verification:string}[]; verification:string };
const copy = {
 en:{back:"← Back to discovery",kicker:"SIDE-BY-SIDE",title:"Compare AI tools",lead:"Compare verified details and see where information is still missing.",choose:"Choose between two and five published tools to compare.",error:"Comparison could not be loaded.",verification:"Verification",plans:"Plans",notVerified:"Not verified",languages:"Languages",profile:"Full profile ↗",loading:"Loading comparison…",empty:"No published tools were found for these selections."},
 fr:{back:"← Retour à la découverte",kicker:"COMPARAISON",title:"Comparer les outils IA",lead:"Comparez les informations vérifiées et repérez les données encore manquantes.",choose:"Choisissez entre deux et cinq outils publiés à comparer.",error:"Impossible de charger la comparaison.",verification:"Vérification",plans:"Offres",notVerified:"Non vérifié",languages:"Langues",profile:"Profil complet ↗",loading:"Chargement de la comparaison…",empty:"Aucun outil publié ne correspond à cette sélection."},
 ar:{back:"← العودة إلى الاكتشاف",kicker:"مقارنة جنباً إلى جنب",title:"قارن أدوات الذكاء الاصطناعي",lead:"قارن المعلومات التي تم التحقق منها واكتشف البيانات التي ما زالت غير متوفرة.",choose:"اختر أداتين إلى خمس أدوات منشورة لإجراء المقارنة.",error:"تعذر تحميل المقارنة.",verification:"حالة التحقق",plans:"الخطط والأسعار",notVerified:"لم يتم التحقق",languages:"اللغات",profile:"الملف الكامل ↗",loading:"جارٍ تحميل المقارنة…",empty:"لم يتم العثور على أدوات منشورة ضمن الاختيارات."}
} as const;

function CompareContent() {
 const params=useSearchParams(); const idsParam=params.get("ids") ?? ""; const requestedLocale=params.get("locale") ?? "en"; const locale=(["en","fr","ar"].includes(requestedLocale)?requestedLocale:"en") as keyof typeof copy; const t=copy[locale];
 const [items,setItems]=useState<Item[]>([]); const [error,setError]=useState(""); const [loading,setLoading]=useState(true);
 useEffect(()=>{let active=true;const ids=idsParam.split(",").filter(Boolean).slice(0,5);setItems([]);setError("");if(!supabase||ids.length<2){setError(t.choose);setLoading(false);return()=>{active=false;};}
 setLoading(true);
 void (async()=>{try{const {data,error}=await supabase.from("tools").select("id,slug,website_url,verification,tool_translations!inner(name,tagline,locale),pricing_plans(plan_name,pricing,amount,currency,billing_interval,verification),tool_languages(language_code,capability,verification)").in("id",ids).eq("status","published").eq("tool_translations.locale",locale);if(!active)return;if(error){setError(t.error);setItems([]);}else{setItems((data??[]) as Item[]);}}catch{if(active){setError(t.error);setItems([]);}}finally{if(active)setLoading(false);}})();
 return()=>{active=false;};
 },[idsParam,locale,t.choose,t.error]);
 return <main lang={locale} dir={locale==="ar"?"rtl":"ltr"} className="content-page"><Link href={`/?locale=${locale}`}>{t.back}</Link><span className="kicker">{t.kicker}</span><h1>{t.title}</h1><p className="lead">{t.lead}</p>{loading&&<p role="status" aria-live="polite">{t.loading}</p>}{error&&<p role="status">{error}</p>}{!loading&&!error&&items.length===0&&<p role="status">{t.empty}</p>}<div className="compare-grid">{items.map(item=><article className="detail-panel" key={item.id}><h2>{item.tool_translations[0]?.name}</h2><p>{item.tool_translations[0]?.tagline}</p><div className="data-row"><b>{t.verification}</b><span>{item.verification}</span></div><h3>{t.plans}</h3>{item.pricing_plans?.filter(p=>p.verification==="verified").length?item.pricing_plans.filter(p=>p.verification==="verified").map(p=><p key={p.plan_name}>{p.plan_name}: {p.pricing==="paid"?`${p.amount} ${p.currency} / ${p.billing_interval}`:p.pricing}</p>):<p>{t.notVerified}</p>}<h3>{t.languages}</h3>{item.tool_languages?.length?item.tool_languages.map(l=><p key={l.language_code+l.capability}>{l.language_code.toUpperCase()} · {l.capability} ({l.verification})</p>):<p>{t.notVerified}</p>}<Link href={`/tools/${item.slug}?locale=${locale}`}>{t.profile}</Link></article>)}</div></main>;
}
export default function ComparePage(){return <Suspense fallback={<main className="content-page">Loading…</main>}><CompareContent /></Suspense>;}
