import { useEffect, useRef, useState } from "react";
import { Brush, Check, CircleDashed, ChevronRight, Fence, Grid3X3, LandPlot, Lightbulb,
  MapPin, Mountain, Route, Shapes, Shovel, Sprout, Tractor, Trees, Waves, X } from "lucide-react";
import { inputs, isArea, jobs, measures, names, translate, type Job, type Text, type Tool } from "@/features/measurement/jobs";
import type { Locale } from "@/i18n/locales";
import { Button } from "./ui/button";

const icons = { area:LandPlot, distance:Route, marker:MapPin, circle:CircleDashed,
  gravel:Grid3X3, fill:Shovel, sand:Mountain, mulch:Sprout, sealcoat:Brush, lights:Lightbulb,
  pasture:Fence, fence:Fence, clearing:Tractor, hydroseed:Waves, mowing:Trees };
const summaries:Record<Job,Text> = {
  gravel:["m³, toneladas e viagens","m³, tonnes and truckloads","m³, toneladas y viajes"],
  fill:["Terra, toneladas e viagens","Soil, tonnes and truckloads","Tierra, toneladas y viajes"],
  sand:["m³, toneladas e viagens","m³, tonnes and truckloads","m³, toneladas y viajes"],
  mulch:["Volume e sacos","Volume and bags","Volumen y bolsas"],
  sealcoat:["Litros por área","Litres by coverage","Litros por superficie"],
  lights:["Luzes ao longo do trajeto","Fixtures along a path","Luces en el recorrido"],
  pasture:["Postes e fios de arame","Posts and wire strands","Postes e hilos de alambre"],
  fence:["Postes, arame e rolos","Posts, wire and rolls","Postes, alambre y rollos"],
  clearing:["Hectares e horas","Hectares and hours","Hectáreas y horas"],
  hydroseed:["Sementes e tanques","Seed and tank loads","Semillas y tanques"],
  mowing:["Preço por visita","Price per visit","Precio por visita"],
};
export function JobPicker({locale,tool,select,busy}:{locale:Locale; tool:Tool; select:(value:Tool)=>void; busy:boolean}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [pins,setPins] = useState<Job[]>(["gravel","fill","lights"]);
  const [editing,setEditing] = useState(false);
  const tr = (words:Text)=>translate(locale,words);
  useEffect(()=>{
    const frame = requestAnimationFrame(()=>{
      try {
        const saved = JSON.parse(localStorage.getItem("hectara.pins") ?? "null");
        if (Array.isArray(saved)) setPins(jobs.filter(j=>saved.includes(j)));
      } catch { /* Keep defaults. */ }
    });
    return ()=>cancelAnimationFrame(frame);
  },[]);
  function choose(value:Tool) {
    if (editing && value in inputs) {
      const key = value as Job;
      const next = pins.includes(key) ? pins.filter(j=>j!==key) : [...pins,key];
      setPins(next);
      try { localStorage.setItem("hectara.pins",JSON.stringify(next)); } catch { /* In memory only. */ }
      return;
    }
    select(value);
    dialog.current?.close();
  }
  function tile(value:Tool) {
    const Icon = icons[value];
    return <Button key={value} aria-pressed={value===tool} onClick={()=>choose(value)}
      className="flex-col gap-1 rounded-xl border bg-background px-1 py-3 text-xs aria-pressed:border-primary aria-pressed:bg-secondary">
      <Icon size={21} className="text-primary"/>{tr(names[value])}
    </Button>;
  }
  const title = tr(["Ferramentas","Tools","Herramientas"]);
  return <>
    <Button disabled={busy} onClick={()=>{setEditing(false);dialog.current?.showModal();}}
      className="gap-1 rounded-xl border px-2 text-xs" aria-haspopup="dialog"><Shapes size={16}/>{title}</Button>
    <dialog ref={dialog} aria-label={title} className="fixed inset-x-0 bottom-0 top-auto mx-auto mb-0 max-h-[85dvh] w-full max-w-lg rounded-t-3xl bg-muted p-4 text-foreground shadow-xl backdrop:bg-black/40 sm:inset-y-0 sm:my-auto sm:rounded-3xl">
      <div className="flex items-center justify-between">
        <h2 className="text-xl font-semibold">{title}</h2>
        <Button aria-label={tr(["Fechar","Close","Cerrar"])} onClick={()=>dialog.current?.close()}><X/></Button>
      </div>
      <div className="flex items-center justify-between">
        <span className="text-sm font-semibold">{tr(["Favoritos","Favorites","Favoritos"])}</span>
        <Button className="px-2 text-primary underline" onClick={()=>setEditing(!editing)}>
          {editing ? tr(["Pronto","Done","Listo"]) : tr(["Editar","Edit","Editar"])}
        </Button>
      </div>
      {editing ? <p className="pb-3 text-sm">{tr(["Escolha os favoritos abaixo.","Select favorites below.","Elige tus favoritos abajo."])}</p> :
        <><div className="grid grid-cols-3 gap-2">{pins.map(tile)}</div>
        <p className="mb-2 mt-4 text-sm font-semibold">{tr(["Medir","Measure","Medir"])}</p>
        <div className="grid grid-cols-4 gap-1">{measures.map(tile)}</div></>}
      <p className="mb-2 mt-4 text-sm font-semibold">{tr(["Todos os serviços","All jobs","Todos los trabajos"])}</p>
      <div className="divide-y rounded-2xl bg-background">
        {jobs.map(job=>{
          const Icon = icons[job];
          const checked = editing ? pins.includes(job) : tool===job;
          return <Button key={job} aria-pressed={checked} onClick={()=>choose(job)}
            className="w-full justify-start gap-3 px-3 py-3 text-left">
            <span className="rounded-full bg-secondary p-2 text-primary"><Icon size={20}/></span>
            <span className="flex-1">{tr(names[job])}
              <span className="block text-xs font-normal text-muted-foreground">{tr(summaries[job])}</span>
            </span>
            {checked ? <Check size={18}/> : editing ? null : <ChevronRight size={16}/>}
          </Button>;
        })}
      </div>
      <p className="pt-3 text-xs">{tr(isArea(tool) ? ["Área líquida","Net area","Área neta"] : names[tool])}</p>
    </dialog>
  </>;
}
