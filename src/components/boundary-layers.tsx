"use client";

import { useEffect, useState, type RefObject } from "react";
import type { Map as MapLibreMap } from "maplibre-gl";
import { Layers, Check, Scan } from "lucide-react";
import { messages, type Locale } from "@/i18n/locales";
import { watchParcels, type NearbyLot, type ParcelStatus } from "@/features/rio-parcels";
import { watchSigef, type SigefStatus } from "@/features/boundaries/sigef";
import { archiveLayers, cityCoverage, colors, installArchive, type Overlay } from "@/features/boundaries/tiles";
import { parcelAt } from "@/features/boundaries/vectors";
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
const keys: Overlay[] = ["states","municipalities","sigef","car","rio","saopaulo"];
const storage = "hectara.boundaries.v1";

function Layer({name, ready, map, zoom, locale, enabled, toggle, rioStatus, spError}: Props & {
  rioStatus: ParcelStatus; spError: (value:boolean) => void;
  name: Overlay; enabled: boolean; toggle: () => void;
}) {
  const t = messages[locale];
  const [ruralStatus,setStatus] = useState<SigefStatus>("fetching");
  const status = name === "rio" ? rioStatus : ruralStatus;
  const [retry,setRetry] = useState(0);
  const [failed,setFailed] = useState(false);
  const archive = name === "rio" || name === "sigef" ? null : archiveLayers[name];
  const color = name === "rio" || name === "sigef" ? colors[name] : archiveLayers[name].color;
  const title = {states:t.states,municipalities:t.municipalities,sigef:"SIGEF",car:"CAR",rio:"Rio de Janeiro",saopaulo:"São Paulo"}[name];
  const caption = {
    states:"IBGE · 2024", municipalities:"IBGE · 2024",
    rio:t.rioSources, saopaulo:t.citySP, car:t.declared, sigef:t.certified,
  }[name];

  useEffect(() => {
    const instance = map.current;
    if (!enabled || !ready || !instance) return;
    if (name === "rio") return;
    if (name === "sigef") return watchSigef(instance,setStatus);
    const listener = instance.on("error", event => {
      if ("sourceId" in event && event.sourceId === "boundary-" + name) {
        setFailed(true);
        if (name === "saopaulo") spError(true);
      }
    });
    const remove = installArchive(instance,name);
    return () => { listener.unsubscribe(); remove(); };
  }, [map, enabled, name, ready, retry, spError]);

  const detail = name === "rio" ? "" : !archive ? t[status] : failed ? t.archiveFailed :
    zoom < archive.min ? t.zoomFrom + " " + archive.min :
    zoom >= archive.until ? t.zoomOut : "";
  function go(center:[number,number], level:number) {
    map.current?.easeTo({center,zoom:level,duration:650});
  }
  return (
    <div className="py-1">
      <Button aria-pressed={enabled} aria-label={title} disabled={!ready && !enabled}
        className="w-full justify-start gap-2 px-1 text-left"
        onClick={() => { setFailed(false); toggle(); }}>
        <span className="flex size-5 shrink-0 items-center justify-center rounded-md border border-primary"
          style={{backgroundColor:enabled ? color : "white"}}>{enabled && <Check size={16} aria-hidden />}</span>
        <span className="flex flex-col">{title}<span className="text-xs font-normal text-muted-foreground">{caption}</span></span>
      </Button>
      {enabled && ready && (
        <div className="pl-8 text-xs text-muted-foreground">
          {detail && <p aria-live="polite">{detail}</p>}
          {(failed || (name === "sigef" && status === "lotsFailed")) && <Button className="underline" onClick={() => {
            setFailed(false); if (name === "saopaulo") spError(false); setRetry(value => value+1);
          }}>{t.retry}</Button>}
          {name === "saopaulo" && !failed &&
            <Button className="text-xs underline" onClick={() => go([-46.6556,-23.5615],18)}>{t.spExample}</Button>}
          {(name === "sigef" || name === "car") && !failed && zoom < 12 &&
            <Button className="text-xs underline" onClick={() => go([-55.67,-12.56],13)}>{t.ruralExample}</Button>}
        </div>
      )}
    </div>
  );
}

export function BoundaryLayers(props: Props) {
  const {locale, map, ready} = props;
  const t = messages[locale];
  const [selected,setSelected] = useState<Overlay[]>(["states"]);
  const [open,setOpen] = useState(false);
  const rio = selected.includes("rio");
  const sp = selected.includes("saopaulo");
  const [picked,setPicked]=useState<{source:Overlay;previous:Props["selection"];shape:Props["selection"]}>();
  const [miss,setMiss]=useState(false);
  const choice=picked && selected.includes(picked.source) && picked.previous===props.selection ? picked : undefined;
  async function pick(source:"rio"|"sigef"){
    const m=map.current;
    const layer=m?.getSource<import("maplibre-gl").GeoJSONSource>("boundary-"+source);
    if(!layer || !m)return;
    const point=m.getCenter().toArray();
    try{
      const parcel=parcelAt(await layer.getData(),point);
      if(parcel){
        setPicked({source,previous:props.selection,shape:{parcel,path:parcel.coordinates[0]}});
        setMiss(false);
        setOpen(true);
        return;
      }
    }catch{/* Source unavailable while changing map style. */}
    setMiss(true);
  }
  useEffect(()=>{
    const m=map.current;
    const parcel=choice?.shape.parcel;
    if(!ready || !parcel || !m)return;
    const id="boundary-picked";
    m.addSource(id,{type:"geojson",data:{type:"Feature",properties:{},geometry:parcel},maxzoom:20,tolerance:0});
    m.addLayer({id,type:"line",source:id,paint:{"line-color":"#ffffff","line-width":4,"line-dasharray":[3,1]}},"hectara-outline");
    return ()=>{
      if(m.style && m.getLayer(id))m.removeLayer(id);
      if(m.style && m.getSource(id))m.removeSource(id);
    };
  },[choice,ready,map]);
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
    if (!ready || !map.current || !(rio || sp)) return;
    const cities: ("rio" | "saopaulo")[] = [];
    if (rio) cities.push("rio");
    if (sp) cities.push("saopaulo");
    return cityCoverage(map.current,cities);
  }, [map,ready,rio,sp]);

  const [nearby,setNearby] = useState<NearbyLot>();
  const [rioStatus, setRioStatus] = useState<ParcelStatus>("fetching");
  const [spError, setSpError] = useState(false);
  const [inSP, setInSP] = useState(false);
  const [retryRio, setRetryRio] = useState(0);
  useEffect(() => {
    const instance = map.current;
    if (!instance || !ready || !rio) return;
    return watchParcels(instance, (status, point) => {
      setRioStatus(status);
      setNearby(point);
    }, t.lot);
  }, [ready, map, rio, retryRio, t.lot]);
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
    if (name === "saopaulo") setSpError(false);
    if(picked?.source===name)setPicked(undefined);
    setMiss(false);
    save(selected.includes(name) ? selected.filter(k => k !== name) : [...selected,name]);
  }
  function urban() {
    setSpError(false);
    if(picked?.source==="rio")setPicked(undefined);
    setMiss(false);
    save(rio || sp ? selected.filter(k => k !== "rio" && k !== "saopaulo") : [...selected,"rio","saopaulo"]);
  }
  const spHere = sp && inSP && props.zoom >= 14;
  const status = spHere ? (spError ? t.archiveFailed : t.spLots) :
    rio && (rioStatus !== "outside" || !sp) ? t[rioStatus] : t.urbanCoverage;
  return (
    <div className="my-2 rounded-xl border">
      <div className="flex items-center gap-1 p-1">
        <Button aria-pressed={rio || sp} disabled={!ready} onClick={urban}
          className="flex-1 gap-1.5 bg-muted px-2 aria-pressed:bg-primary aria-pressed:text-white">
          <Scan size={17} aria-hidden />{t.parcels}
        </Button>
        <Button className="flex-1 gap-2 px-2" aria-label={t.layers} aria-expanded={open}
          aria-controls="boundary-options" onClick={() => setOpen(!open)}>
          <Layers size={16} aria-hidden />{t.layers}
          <span aria-hidden>{open ? "−" : "+"}</span>
        </Button>
      </div>
      {(rio || sp) && ready && <div className="border-t bg-secondary px-3 py-2 text-xs leading-5">
        {rio && !spHere && nearby && <p className="font-semibold text-sm">
          {t.lot} {nearby.lot}
          {nearby.block != null && ` · ${t.block} ${nearby.block}`}
          {nearby.plan != null && ` · PAL ${nearby.plan}`}
          <span className="block text-xs font-normal">GeoPAL · ≈{Math.round(nearby.meters)} m {t.fromCenter}</span>
        </p>}
        <p aria-live="polite">{status}</p>
        {rio && !spHere && ["lotsFailed","partialResponse"].includes(rioStatus) &&
          <Button className="underline" onClick={() => setRetryRio(n => n+1)}>{t.retry}</Button>}
        {rio && !spHere && ["outside","closer","noLots","numbersOnly","zoomNumbers"].includes(rioStatus) &&
          <Button className="text-xs underline" onClick={() => map.current?.easeTo({
            center:[-43.18358,-22.95575],zoom:18,duration:650,
          })}>{t.rioExample}</Button>}
      </div>}
      {ready && <div className="text-xs">
        {(["rio","sigef"] as const).map(source=>selected.includes(source) &&
          (source==="rio"?["lotsReady","partialResponse"].includes(rioStatus):props.zoom>=12) &&
          <Button key={source} className="w-full border-t text-xs" onClick={()=>pick(source)}>
            {translate(locale,["Selecionar lote central","Select center parcel","Seleccionar lote central"])} · {source==="rio"?"Rio":"SIGEF"}
          </Button>)}
        {miss && <p role="status" className="p-2">{translate(locale,["Centralize um único lote com contorno completo.","Center one parcel with a complete outline.","Centra un lote con contorno completo."])}</p>}
        {choice && <Button className="w-full text-xs underline" onClick={()=>{setPicked(undefined);setMiss(false);}}>
          {translate(locale,["Remover seleção","Deselect parcel","Quitar selección"])} · {choice.source.toUpperCase()}
        </Button>}
      </div>}
      <div id="boundary-options" hidden={!open} className="divide-y px-2 pb-2">
        <LandLayers open={open} {...props} selection={choice?.shape??props.selection} />
        {keys.map(name => <Layer key={name} {...props} name={name} rioStatus={rioStatus} spError={setSpError}
          enabled={selected.includes(name)} toggle={() => toggle(name)} />)}
        <p className="p-2 text-xs leading-5 text-muted-foreground">{t.partial}</p>
      </div>
    </div>
  );
}
