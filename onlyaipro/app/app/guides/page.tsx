import Link from "next/link";

const copy = {
  en: { back: "← Back to discovery", kicker: "LEARN", title: "Practical guides", lead: "Make informed choices with clear criteria and transparent evidence.", guides: [["How to choose an AI writing tool", "Compare output quality, language support, privacy, and export formats before committing."], ["Understanding AI tool pricing", "Check usage caps, billing periods, trial conditions, and the difference between free and freemium."], ["How we verify AI tools", "Learn how official sources, pricing checks, regional availability, and review dates affect our catalog."]] },
  fr: { back: "← Retour à la découverte", kicker: "APPRENDRE", title: "Guides pratiques", lead: "Faites des choix éclairés grâce à des critères clairs et des sources transparentes.", guides: [["Choisir un outil d’écriture IA", "Comparez la qualité des résultats, les langues prises en charge, la confidentialité et les formats d’exportation."], ["Comprendre les tarifs des outils IA", "Vérifiez les limites d’utilisation, les périodes de facturation, les essais et la différence entre gratuit et freemium."], ["Comment nous vérifions les outils IA", "Découvrez le rôle des sources officielles, des contrôles tarifaires, de la disponibilité régionale et des dates de vérification."]] },
  ar: { back: "← العودة إلى الاكتشاف", kicker: "المعرفة", title: "أدلة عملية", lead: "اتخذ قرارات واعية بالاعتماد على معايير واضحة ومصادر شفافة.", guides: [["كيف تختار أداة كتابة بالذكاء الاصطناعي", "قارن جودة النتائج ودعم اللغات والخصوصية وصيغ تصدير الملفات قبل الاشتراك."], ["فهم أسعار أدوات الذكاء الاصطناعي", "تحقق من حدود الاستخدام وفترات الفوترة وشروط التجربة والفرق بين المجاني ونموذج Freemium."], ["كيف نتحقق من أدوات الذكاء الاصطناعي", "تعرف على دور المصادر الرسمية ومراجعة الأسعار والتوفر الجغرافي وتواريخ التحقق في دليلنا."]] }
} as const;

export default async function Guides({ searchParams }: { searchParams: Promise<{ locale?: string }> }) {
  const params = await searchParams;
  const locale = (["en", "fr", "ar"].includes(params.locale ?? "") ? params.locale : "en") as keyof typeof copy;
  const t = copy[locale];
  return <main lang={locale} dir={locale === "ar" ? "rtl" : "ltr"} className="content-page"><Link href={`/?locale=${locale}`}>{t.back}</Link><span className="kicker">{t.kicker}</span><h1>{t.title}</h1><p className="lead">{t.lead}</p><div className="steps">{t.guides.map(([title, description]) => <article key={title}><h2>{title}</h2><p>{description}</p></article>)}</div></main>;
}
