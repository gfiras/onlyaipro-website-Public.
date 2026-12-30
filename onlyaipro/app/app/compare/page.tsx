"use client";
import Link from "next/link";
import { Suspense } from "react";
import { useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import { supabase } from "@/lib/supabase";
type Item = { id:string; slug:string; website_url:string|null; tool_translations:{name:string;tagline:string|null}[]; pricing_plans:{plan_name:string;pricing:string;amount:number|null;currency:string|null;billing_interval:string|null;verification:string}[]; tool_languages:{language_code:string;capability:string;verification:string}[]; verification:string };
function CompareContent() {
 const params=useSearchParams(); const idsParam=params.get("ids") ?? ""; const requestedLocale=params.get("locale") ?? "en"; const locale=["en","fr","ar"].includes(requestedLocale)?requestedLocale:"en";
 const [items,setItems]=useState<Item[]>([]); const [error,setError]=useState("");
 useEffect(()=>{const ids=idsParam.split(",").filter(Boolean).slice(0,5);if(!supabase||ids.length<2){setError("Choose between two and five published tools to compare.");return;}
 supabase.from("tools").select("id,slug,website_url,verification,tool_translations!inner(name,tagline,locale),pricing_plans(plan_name,pricing,amount,currency,billing_interval,verification),tool_languages(language_code,capability,verification)").in("id",ids).eq("status","published").eq("tool_translations.locale",locale).then(({data,error})=>{if(error)setError("Comparison could not be loaded.");else setItems((data??[]) as Item[]);});
 },[idsParam,locale]);
 return <main lang={locale} dir={locale === "ar" ? "rtl" : "ltr"} className="content-page"><Link href={`/?locale=${locale}`}>← Back to discovery</Link><span className="kicker">SIDE-BY-SIDE</span><h1>Compare AI tools</h1><p className="lead">Compare verified details and see where information is still missing.</p>{error&&<p role="status">{error}</p>}<div className="compare-grid">{items.map(item=><article className="detail-panel" key={item.id}><h2>{item.tool_translations[0]?.name}</h2><p>{item.tool_translations[0]?.tagline}</p><div className="data-row"><b>Verification</b><span>{item.verification}</span></div><h3>Plans</h3>{item.pricing_plans?.filter(p=>p.verification==="verified").length?item.pricing_plans.filter(p=>p.verification==="verified").map(p=><p key={p.plan_name}>{p.plan_name}: {p.pricing==="paid"?`${p.amount} ${p.currency} / ${p.billing_interval}`:p.pricing}</p>):<p>Not verified</p>}<h3>Languages</h3>{item.tool_languages?.length?item.tool_languages.map(l=><p key={l.language_code+l.capability}>{l.language_code.toUpperCase()} · {l.capability} ({l.verification})</p>):<p>Not verified</p>}<Link href={`/tools/${item.slug}`}>Full profile ↗</Link></article>)}</div></main>;
}

export default function ComparePage(){return <Suspense fallback={<main className="content-page">Loading comparison…</main>}><CompareContent /></Suspense>;}
