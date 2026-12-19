"use client";

import { useState } from "react";
import { ArrowRight, Calculator } from "lucide-react";
import { estimate, fieldLabel, fieldValue, inputs, isArea, jobs, names, translate, type Job, type Settings } from "@/features/measurement/jobs";
import { tags, type Locale } from "@/i18n/locales";

const copy = {
  "pt-br": {
    title:"O que cabe na sua área?",
    body:"Meça a área útil uma vez e compare os materiais para a obra. Para cercas e iluminação, use o comprimento do trecho que você marcou.",
    example:"Simule um serviço", area:"Área útil (m²)", length:"Comprimento (m)",
    hint:"Altere os valores de exemplo para estimar seu projeto.", invalid:"Confira os valores informados.",
  },
  en: {
    title:"What does your project need?",
    body:"Measure the usable area once and compare materials for the same space. For fencing and lighting, use the length of the line you traced.",
    example:"Try a job estimate", area:"Usable area (m²)", length:"Length (m)",
    hint:"Adjust the sample values to estimate your project.", invalid:"Check the input values.",
  },
  es: {
    title:"¿Qué necesitas para tu terreno?",
    body:"Mide el área útil una vez y compara materiales para el mismo espacio. Para cercas e iluminación, usa la longitud del tramo que marcaste.",
    example:"Simula un trabajo", area:"Área útil (m²)", length:"Longitud (m)",
    hint:"Ajusta los valores de ejemplo para estimar tu proyecto.", invalid:"Revisa los valores.",
  },
};

export function EstimatePreview({locale,plansLabel,example}:{locale:Locale;plansLabel:string;example?:{job:Job;area:string;length:string;depth?:string}}) {
  const t=copy[locale];
  const [job,select]=useState<Job>("gravel");
  const [sizes,setSizes]=useState({area:"100",length:"40"});
  const [options,setOptions]=useState<Partial<Record<Job,Settings>>>({});
  const [last,setLast]=useState<typeof example>();
  const [unitPrice,setPrice]=useState("180");
  if(example && last!==example){
    setLast(example);
    select(example.job);
    setSizes({area:example.area,length:example.length});
    if(example.depth)setOptions({...options,gravel:{...options.gravel,depth:example.depth}});
  }
  const bulk=["gravel","sand","fill","mulch"].includes(job);
  const price=Number(unitPrice.replace(",","."));
  const size=isArea(job)?"area":"length";
  const values=options[job]??{};
  const raw=sizes[size].trim().replace(",",".");
  const results=estimate(job,/^\d+(\.\d+)?$/.test(raw)?Number(raw):0,values);
  const input="mt-1.5 block min-h-11 w-full rounded-lg border border-[#7d948d] bg-white px-3 text-base font-medium focus:outline-primary";
  return <section aria-labelledby="estimate-title" className="bg-[#163c34] text-white">
    <div className="mx-auto grid max-w-7xl gap-9 px-5 py-14 sm:px-8 lg:grid-cols-2 lg:items-center lg:gap-16 lg:px-12 lg:py-20">
      <div>
        <p className="eyebrow">02 / {t.example}</p>
        <h2 id="estimate-title" className="text-3xl font-semibold tracking-tight md:text-4xl">{t.title}</h2>
        <p className="mt-4 max-w-lg leading-7 text-secondary">{t.body}</p>
        <div role="group" aria-label={t.example} className="mt-7 flex flex-wrap gap-2">
          {jobs.map(option=><button key={option} aria-pressed={job===option} onClick={()=>select(option)}
            className="min-h-11 rounded-full border border-white/50 px-4 text-sm font-medium hover:border-white aria-pressed:border-accent aria-pressed:bg-accent aria-pressed:text-foreground">
            {translate(locale,names[option])}
          </button>)}
        </div>
      </div>
      <div key={job} className="calcPanel rounded-3xl bg-[#f8faf5] p-5 text-foreground sm:p-8">
        <h3 className="flex items-center gap-2 text-xl font-semibold"><Calculator size={22}/>{translate(locale,names[job])}</h3>
        <p className="mt-2 text-sm text-muted-foreground">{t.hint}</p>
        <div className="my-5 grid grid-cols-2 gap-3 text-sm font-medium">
          <label>{t[size]}<input className={input} inputMode="decimal" value={sizes[size]}
            onChange={e=>setSizes({...sizes,[size]:e.target.value})}/></label>
          {inputs[job].map(key=><label key={key}>{fieldLabel(key,locale)}
            <input className={input} inputMode="decimal" value={fieldValue(job,key,values)}
              onChange={e=>setOptions({...options,[job]:{...values,[key]:e.target.value}})}/>
          </label>)}
          {bulk && <label>{translate(locale,["Preço (R$/m³)","Price (R$/m³)","Precio (R$/m³)"])}<input className={input} inputMode="decimal" value={unitPrice} onChange={e=>setPrice(e.target.value)}/></label>}
        </div>
        <div aria-live="polite" className="flex flex-wrap gap-x-7 gap-y-3 border-t border-primary/25 pt-4">
          {results.length?results.map(([label,value,unit])=><div key={label[1]}>
            <span className="block text-sm text-muted-foreground">{translate(locale,label)}</span>
            <output className="break-all text-2xl font-semibold tabular-nums">{unit==="BRL"
              ? value.toLocaleString(tags[locale],{style:"currency",currency:"BRL"})
              : (value>0 && value<0.001?"< "+(0.001).toLocaleString(tags[locale]):value.toLocaleString(tags[locale],{maximumFractionDigits:3}))+(unit?" "+unit:"")}</output>
          </div>):<p>{t.invalid}</p>}
        </div>
        {bulk && <div className="mt-5 border-t border-primary/20 pt-4" aria-live="polite">
          <p className="text-sm">{translate(locale,["Custo estimado do material","Estimated material cost","Costo estimado del material"])}</p>
          <output className="block break-words text-3xl font-semibold tracking-tight">{results.length && Number.isFinite(price) && price>0?(results[0][1]*price).toLocaleString(tags[locale],{style:"currency",currency:"BRL"}):"—"}</output>
          <p className="mt-1 text-xs text-muted-foreground">{translate(locale,["Exemplo sem frete ou mão de obra. Use o preço do fornecedor.","Example excludes delivery and labor. Enter a supplier price.","Ejemplo sin flete ni mano de obra. Usa el precio del proveedor."])}</p>
        </div>}
        <a href={`/${locale}/plans/`} className="mt-6 flex min-h-12 items-center justify-center gap-2 rounded-xl bg-primary font-semibold text-white hover:bg-foreground">{plansLabel}<ArrowRight size={18}/></a>
      </div>
    </div>
  </section>;
}
