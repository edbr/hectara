import { useEffect, useState } from "react";
import { circleStats, outerPerimeter } from "@/features/measurement/selection";
import { messages, tags, type Locale } from "@/i18n/locales";
import { estimate, jobs, fieldLabel, fieldValue, inputs, isArea, names, translate, type Job, type Settings, type Text, type Tool } from "@/features/measurement/jobs";
import type { Vertex } from "@/features/measurement/model";

type Props = {tool:Tool; locale:Locale; vertices:Vertex[]; area:number; meters:number};
export function JobResult({tool,locale,vertices,area,meters}:Props) {
  const [settings,update] = useState<Partial<Record<Job,Settings>>>({});
  useEffect(()=>{
    const frame = requestAnimationFrame(()=>{
      try {
        const saved = JSON.parse(sessionStorage.getItem("hectara.jobInputs") ?? "null");
        if (!saved) return;
        const restored:Partial<Record<Job,Settings>> = {};
        for (const job of jobs) {
          const fields:Settings = {};
          for (const field of inputs[job]) {
            const value = saved[job]?.[field];
            if (typeof value==="string") fields[field]=value;
          }
          restored[job]=fields;
        }
        update(restored);
      } catch { /* Use editable defaults when session storage is unavailable. */ }
    });
    return ()=>cancelAnimationFrame(frame);
  },[]);
  const tr = (words:Text)=>translate(locale,words);
  const t = messages[locale];
  const format = (value:number,unit:string) => unit==="BRL"
    ? value.toLocaleString(tags[locale],{style:"currency",currency:"BRL"})
    : (value>0 && value<0.001 ? "< "+(0.001).toLocaleString(tags[locale]) : value.toLocaleString(tags[locale],{maximumFractionDigits:3}))+" "+unit;
  const card = "my-2 rounded-xl border-l-4 border-route bg-primary px-4 py-3 text-sm text-white";
  const headline = "block break-words text-2xl font-semibold tabular-nums text-accent";
  const n = vertices.length;
  if (tool==="distance") return null;
  if (tool==="marker") return <div className={card}>
    {n===0 ? t.start : vertices.map(({coordinate:[lng,lat],id},i)=>
      <p key={id} className="py-1 font-mono text-xs">{i+1} · {lat.toFixed(6)}, {lng.toFixed(6)}</p>)}
  </div>;
  if (tool==="circle") {
    const circle = circleStats(meters);
    return <div className={card}>
      {n<2 ? tr(["Marque o centro e a borda.","Tap the center, then the edge.","Marca el centro y el borde."]) :
        <><output className={headline}>{format(circle.area,"m²")}</output>
        {tr(["Raio","Radius","Radio"])} · {format(meters,"m")}<br/>
        {tr(["Circunferência","Circumference","Circunferencia"])} · {format(circle.perimeter,"m")}
        <p className="text-xs">{tr(["Arraste os pontos para ajustar.","Drag the points to adjust.","Arrastra los puntos para ajustar."])}</p></>}
    </div>;
  }
  const polygon = isArea(tool);
  const size = polygon ? area : meters;
  const hint = polygon ? n<3 ? t.trace : t.crossed : n ? t.nextPoint : t.start;
  const perimeter = outerPerimeter(vertices,meters);
  if((tool==="roads" || tool==="similar") && !area)return null;
  if (tool==="area" || tool==="roads" || tool==="similar") return <div className={card}>{!area ? hint : <>
    <output className={headline}>{format(area,"m²")}</output>
    {format(area/10000,"ha")} · {tr(["Perímetro externo","Outer perimeter","Perímetro exterior"])} {format(perimeter,"m")}
  </>}</div>;
  const config = settings[tool] ?? {};
  const results = estimate(tool,size,config);
  const primary = results[0];
  return <div className="my-2">
    <div className={card} aria-live="polite">
      <p className="text-xs text-secondary">{tool==="gravel" ? t.volume : tr(names[tool])}</p>
      <output className={headline}>{primary ? format(primary[1],primary[2]) : "—"}</output>
      {primary && <p>{tr(primary[0])}</p>}
      {results.slice(1).map(([label,value,unit])=>
        <p key={label[1]} className="flex justify-between"><span>{tr(label)}</span>{format(value,unit)}</p>)}
      <p className="mt-1 border-t border-white/25 pt-1">{size ? tr(names[polygon?"area":"distance"])+" · "+format(size,polygon?"m²":"m") : hint}</p>
      {!!size && !primary && <p role="alert">{tr(["Confira os valores informados.","Check the input values.","Revisa los valores."])}</p>}
    </div>
    <div className="grid grid-cols-2 gap-2 text-xs font-medium">
      {inputs[tool].map(key=><label key={key}>{fieldLabel(key,locale)}
        <input className="mt-1 min-h-11 w-full rounded-md border bg-background px-3 text-base"
          inputMode="decimal" value={fieldValue(tool,key,config)} onChange={e=>{
            const value = e.target.value;
            const next = {...settings,[tool]:{...config,[key]:value}};
            update(next);
            try { sessionStorage.setItem("hectara.jobInputs",JSON.stringify(next)); } catch { /* In memory only. */ }
          }}/>
      </label>)}
    </div>
    <p className="my-2 text-xs text-muted-foreground">{tr(["Valores de exemplo. Ajuste antes de comprar.","Example inputs. Adjust before ordering.","Valores de ejemplo. Ajusta antes de comprar."])}</p>
  </div>;
}
