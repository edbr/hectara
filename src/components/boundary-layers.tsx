"use client";

import { useEffect, useState, type RefObject } from "react";
import type { Map as MapLibreMap } from "maplibre-gl";
import { createPortal } from "react-dom";
import { Layers, Check, Scan, LandPlot } from "lucide-react";
import { messages, type Locale } from "@/i18n/locales";
import { watchSigef, type SigefStatus } from "@/features/boundaries/sigef";
import { archiveLayers, cityCoverage, colors, installArchive, type Overlay } from "@/features/boundaries/tiles";
import { AtlasSearch } from "./rural-value";
import { parcelRecordAt } from "@/features/boundaries/vectors";
import { translate } from "@/features/measurement/jobs";
import { LandLayers } from "./land-layers";
import { Button } from "./ui/button";

type Props = {
  selection: {parcel:GeoJSON.Polygon|null;path:GeoJSON.Position[]};
  locale: Locale;
  ready: boolean;
  map: RefObject<MapLibreMap | null>;
  zoom: number;
};
const keys: Overlay[] = ["states","municipalities","sigef","saopaulo"];
const storage = "hectara.boundaries.v1";

function Layer({name, ready, map, zoom, locale, enabled, toggle, spError,status,setStatus}: Props & {
  status:SigefStatus; setStatus:(value:SigefStatus)=>void;
  spError: (value:boolean) => void;
  name: Overlay; enabled: boolean; toggle: () => void;
}) {
  const t = messages[locale];

  const [retry,setRetry] = useState(0);
  const [failed,setFailed] = useState(false);
  const archive = name === "sigef" ? null : archiveLayers[name];
  const color = name === "sigef" ? colors[name] : archiveLayers[name].color;
  const title = {states:t.states,municipalities:t.municipalities,sigef:"SIGEF",saopaulo:"São Paulo"}[name];
  const caption = {
    states:"IBGE · 2024", municipalities:"IBGE · 2024",
    saopaulo:t.citySP, sigef:t.certified,
  }[name];

  useEffect(() => {
    const instance = map.current;
    if (!enabled || !ready || !instance) return;
    if (name === "sigef") return watchSigef(instance,setStatus);
    const listener = instance.on("error", event => {
      if ("sourceId" in event && event.sourceId === "boundary-" + name) {
        setFailed(true);
        if (name === "saopaulo") spError(true);
      }
    });
    const remove = installArchive(instance,name);
    return () => { listener.unsubscribe(); remove(); };
  }, [map, enabled, name, ready, retry, spError,setStatus]);

  if (name === "saopaulo") return null;
  const overview = name === "states" ? 5 : name === "municipalities" ? 8 : null;
  const detail = !archive ? t[status] : failed ? t.archiveFailed :
    zoom < archive.min ? t.zoomFrom + " " + archive.min :
    zoom >= archive.until ? t.zoomOut : "";
  function go(center:[number,number], level:number) {
    map.current?.easeTo({center,zoom:level,duration:650});
  }
  return (
    <div className="py-1">
      <Button aria-pressed={enabled} aria-label={title} disabled={!ready && !enabled}
        className="w-full justify-start gap-2 px-1 text-left"
        onClick={() => { setFailed(false);
          if (!enabled && archive && overview && zoom < archive.min) map.current?.easeTo({zoom:overview,duration:650});
          toggle(); }}>
        <span className="flex size-5 shrink-0 items-center justify-center rounded-md border border-primary"
          style={{backgroundColor:enabled ? color : "white"}}>{enabled && <Check size={16} aria-hidden />}</span>
        <span className="flex flex-col">{title}<span className="text-xs font-normal text-muted-foreground">{caption}</span></span>
      </Button>
      {enabled && ready && (
        <div className="pl-8 text-xs text-muted-foreground">
          {overview && !failed && zoom > overview && (
            <Button className="text-xs underline" onClick={() => map.current?.easeTo({zoom:overview,duration:650})}>
              {translate(locale,["Ver limites regionais","View regional boundaries","Ver límites regionales"])}
            </Button>
          )}
          {detail && <p aria-live="polite">{detail}</p>}
          {(failed || (name === "sigef" && status === "lotsFailed")) && <Button className="underline" onClick={() => {
            setFailed(false); setRetry(value => value+1);
          }}>{t.retry}</Button>}
          {name === "sigef" && !failed && zoom < 12 &&
            <Button className="text-xs underline" onClick={() => go([-55.67,-12.56],13)}>{t.ruralExample}</Button>}
        </div>
      )}
    </div>
  );
}

export function BoundaryLayers(props: Props & {
  host:HTMLElement|null;
  picking:boolean;
  setPicking:(value:boolean)=>void;
  blocked:boolean;
  onParcel:(shape:GeoJSON.Polygon,code:string)=>boolean;
}) {
  const {locale, map, ready} = props;
  const t = messages[locale];
  const [selected,setSelected] = useState<Overlay[]>(["states"]);
  const [open,setOpen] = useState(false);
  const sp = selected.includes("saopaulo");
  const [miss,setMiss]=useState(false);
  const {picking,setPicking,blocked,onParcel}=props;
  const sigef=selected.includes("sigef");
  const [sigefStatus,setSigefStatus]=useState<SigefStatus>("fetching");
  const available=sigefStatus==="sigefReady" || sigefStatus==="limited";
  function startPicking(){
    setMiss(false);
    if(picking){setPicking(false);return;}
    if(!sigef)save([...selected,"sigef"]);
    if(props.zoom<12)map.current?.easeTo({zoom:13,duration:650});
    setPicking(true);
  }
  useEffect(()=>{
    const m=map.current;
    if(!picking || !ready || !m || !sigef || blocked || !available)return;
    let current=true;
    const listener=m.on("click",async event=>{
      const layer=m.getSource<import("maplibre-gl").GeoJSONSource>("boundary-sigef");
      if(!layer)return;
      try {
        const data=await layer.getData();
        if(!current || layer!==m.getSource("boundary-sigef"))return;
        const parcel=parcelRecordAt(data,event.lngLat.toArray());
        if(parcel && onParcel(parcel.polygon,parcel.code)){
          setMiss(false);
          return;
        }
      } catch { if(!current)return; }
      setMiss(true);
    });
    return ()=>{current=false;listener.unsubscribe();};
  },[picking,ready,map,sigef,blocked,onParcel,available]);
  useEffect(() => {
    const frame = requestAnimationFrame(() => {
      try {
        const saved = JSON.parse(localStorage.getItem(storage) ?? "null");
        if (Array.isArray(saved)) setSelected(keys.filter(k => saved.includes(k)));
      } catch { /* Use session defaults. */ }
    });
    return () => cancelAnimationFrame(frame);
  }, []);
  useEffect(() => {
    if (!ready || !map.current || !sp) return;
    return cityCoverage(map.current);
  }, [map,ready,sp]);

  const [spError, setSpError] = useState(false);
  const [inSP, setInSP] = useState(false);
  useEffect(() => {
    const instance = map.current;
    if (!instance || !ready) return;
    function update() {
      const center = instance?.getCenter().wrap();
      if (center) setInSP(center.lng >= -46.85 && center.lng <= -46.35 && center.lat >= -24.02 && center.lat <= -23.33);
    }
    update();
    const listener = instance.on("moveend",update);
    return () => listener.unsubscribe();
  }, [ready,map]);

  function save(next:Overlay[]) {
    setSelected(next);
    try { localStorage.setItem(storage,JSON.stringify(next)); } catch { /* Keep in memory. */ }
  }
  function toggle(name:Overlay) {
    if (name === "sigef") setPicking(!sigef && !blocked && props.zoom>=12);
    setMiss(false);
    save(selected.includes(name) ? selected.filter(k => k !== name) : [...selected,name]);
  }
  function urban() {
    setSpError(false);
    toggle("saopaulo");
  }
  const spHere = sp && inSP && props.zoom >= 14;
  const pickLabel=translate(locale,["Parcela","Parcel","Parcela"]);
  const pickHint=picking ? translate(locale,["Cancelar seleção SIGEF","Cancel SIGEF selection","Cancelar selección SIGEF"]) :
    translate(locale,["Selecionar parcela do SIGEF no mapa","Select a SIGEF parcel on the map","Seleccionar una parcela SIGEF en el mapa"]);
  return (
    <div className="my-2 rounded-xl border">
      {props.host && createPortal(
        <Button disabled={!ready || blocked} aria-label={pickLabel} title={pickHint} aria-pressed={picking} onClick={startPicking}
          className="order-first flex-col gap-0.5 rounded-xl px-0.5 py-1 text-[10px] leading-3 md:text-[11px] aria-pressed:bg-primary aria-pressed:text-white disabled:opacity-50">
          <LandPlot size={19} aria-hidden />{pickLabel}
        </Button>, props.host)}
      <div className="flex items-center gap-1 p-1">
        <Button className="flex-1 gap-2 px-2" aria-label={t.layers} aria-expanded={open}
          aria-controls="boundary-options" onClick={() => setOpen(!open)}>
          <Layers size={16} aria-hidden />{t.layers}
          <span aria-hidden>{open ? "−" : "+"}</span>
        </Button>
      </div>
      {(inSP || sp) && <div className="flex p-1">
        <Button aria-pressed={sp} disabled={!ready} onClick={urban}
          className="flex-1 gap-1.5 bg-muted px-2 aria-pressed:bg-primary aria-pressed:text-white">
          <Scan size={17} aria-hidden />{t.parcels}
        </Button>
      </div>}
      {spHere && ready && <div className="border-t bg-secondary px-3 py-2 text-xs leading-5">
        <p aria-live="polite">{spError ? t.archiveFailed : t.spLots}</p>
      </div>}
      {ready && <div className="text-xs">
        {picking && !open && <p role="status" className="px-2 py-1 text-muted-foreground">{t[sigefStatus]}</p>}
        {miss && sigef && <p role="status" className="p-2">{translate(locale,["Escolha uma parcela única com contorno completo de até 1.500 pontos.","Choose one complete parcel with up to 1,500 points.","Elige una parcela completa de hasta 1.500 puntos."])}</p>}
      </div>}
      <div id="boundary-options" hidden={!open} className="divide-y px-2 pb-2">
        {open && <AtlasSearch locale={locale}/>}
        <LandLayers {...props} />
        {keys.map(name => <Layer key={name} {...props} name={name} status={sigefStatus} setStatus={setSigefStatus} spError={setSpError}
          enabled={selected.includes(name)} toggle={() => toggle(name)} />)}
      </div>
    </div>
  );
}
