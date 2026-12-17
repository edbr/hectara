import { useEffect, useState, type RefObject } from "react";
import { Check, Droplets, Leaf, MapPinned, Mountain, Trees, Triangle, Waves } from "lucide-react";
import type { Map as MapLibreMap } from "maplibre-gl";
import type { Locale } from "@/i18n/locales";
import { nationalSource, terrain, terrainCredit, grades } from "@/features/boundaries/national";
import { Button } from "./ui/button";

const root = "https://pgeo3.rio.rj.gov.br/arcgis/rest/services/";
const layers = [
  ["flood", Waves, "#2966ae", "Estudos/ISMFI_Indice_de_Suscetibilidade_do_Meio_Fisico_a_Inundacoes"],
  ["water", Droplets, "#287992", "Meio_Ambiente/Hidrografia"],
  ["slope", Triangle, "#b45115", "Meio_Ambiente/Declividade"],
  ["protected", Trees, "#196846", "Meio_Ambiente/%C3%81reas_Protegidas"],
  ["cover", Leaf, "#50742c", "Meio_Ambiente/SIG_Floresta_2018"],
  ["use", MapPinned, "#86612e", "Cartografia/Uso_do_Solo"],
  ["relief", Mountain, "#475b61", ""],
] as const;
type Key = typeof layers[number][0];
const copy = {
  "pt-br": {
    title:"Terreno e ambiente", flood:"Inundação", water:"Hidrografia", slope:"Declividade",
    protected:"Proteção", cover:"Vegetação", use:"Uso do solo", relief:"Relevo",
    notes:["Suscetibilidade a inundações em células de 200 m. Não determina o risco de um lote.",
      "Rede hidrográfica mapeada.", "Inclinação em graus pelo modelo de terreno de 2019.",
      "Áreas sob proteção ambiental.", "Cobertura vegetal e uso das terras em 2018.",
      "Classes de uso do solo urbano.", "Sombreamento do terreno. Áreas escuras representam sombras."],
    strength:"Intensidade", coverage:"Município do Rio · zoom 9+", opacity:"Opacidade", legend:"Legenda", visit:"Ver no Rio", failed:"Camada indisponível", retry:"Tentar novamente",
    hint:"Escolha uma camada. Toque novamente para ocultar.",
  },
  en: {
    title:"Terrain and environment", flood:"Flooding", water:"Waterways", slope:"Slope",
    protected:"Protected", cover:"Vegetation", use:"Land use", relief:"Relief",
    notes:["Flood susceptibility on a 200 m grid. Individual lot risk cannot be determined from this layer.",
      "Mapped drainage network.", "Slope in degrees from the 2019 terrain model.",
      "Environmentally protected areas.", "Vegetation and land cover in 2018.",
      "Urban land use categories.", "Shaded terrain. Dark areas represent shadows."],
    strength:"Strength", coverage:"Rio municipality · zoom 9+", opacity:"Opacity", legend:"Legend", visit:"Explore Rio", failed:"Layer unavailable", retry:"Retry",
    hint:"Choose one layer. Tap it again to hide it.",
  },
  es: {
    title:"Terreno y ambiente", flood:"Inundación", water:"Hidrografía", slope:"Pendiente",
    protected:"Protección", cover:"Vegetación", use:"Uso del suelo", relief:"Relieve",
    notes:["Susceptibilidad a inundaciones en celdas de 200 m. No determina el riesgo de una parcela.",
      "Red hidrográfica cartografiada.", "Pendiente en grados según el modelo de terreno de 2019.",
      "Áreas bajo protección ambiental.", "Vegetación y cobertura del suelo en 2018.",
      "Categorías de uso del suelo urbano.", "Relieve sombreado. Las zonas oscuras representan sombras."],
    strength:"Intensidad", coverage:"Municipio de Río · zoom 9+", opacity:"Opacidad", legend:"Leyenda", visit:"Ver en Río", failed:"Capa no disponible", retry:"Reintentar",
    hint:"Elige una capa. Tócala de nuevo para ocultarla.",
  },
};

const nationwide = {
  "pt-br": {
    country:"Brasil", example:"Ver exemplo no MA", closer:"Aproximar", notes:{
      flood:"IBGE BC250 · 2025. Terrenos sujeitos a inundação mapeados em parte do Brasil. Áreas em branco não indicam ausência de risco.",
      water:"IBGE BC250 · 2025. Rede de drenagem na escala 1:250.000.",
      protected:"Unidades de conservação cartografadas pelo IBGE. Consulte o cadastro atual para confirmar limites.",
      cover:"IBGE · Tipos de vegetação do Brasil, 2017.",
      use:"IBGE · Cobertura e uso da terra, grade estatística revisada de 2020.",
      slope:"Declividade aproximada em graus, calculada com elevações Mapzen. Use como referência regional.",
    },
  },
  en: {
    country:"Brazil", example:"Explore Maranhão", closer:"Zoom in", notes:{
      flood:"IBGE BC250 · 2025. Mapped flood-prone land in parts of Brazil. Blank areas do not indicate safety.",
      water:"IBGE BC250 · 2025. Drainage network at 1:250,000.",
      protected:"Conservation units mapped by IBGE. Confirm boundaries with the current registry.",
      cover:"IBGE · Vegetation types of Brazil, 2017.",
      use:"IBGE · Land cover and use, revised 2020 statistical grid.",
      slope:"Approximate slope in degrees from Mapzen elevations. For regional context.",
    },
  },
  es: {
    country:"Brasil", example:"Ver Maranhão", closer:"Acercar", notes:{
      flood:"IBGE BC250 · 2025. Terrenos inundables cartografiados en partes de Brasil. Las zonas en blanco no garantizan seguridad.",
      water:"IBGE BC250 · 2025. Red de drenaje a escala 1:250.000.",
      protected:"Unidades de conservación del IBGE. Confirma los límites en el registro vigente.",
      cover:"IBGE · Tipos de vegetación de Brasil, 2017.",
      use:"IBGE · Cobertura y uso de la tierra, cuadrícula estadística revisada de 2020.",
      slope:"Pendiente aproximada en grados a partir de elevaciones Mapzen. Referencia regional.",
    },
  },
};

type Props = { zoom:number; map:RefObject<MapLibreMap|null>; ready:boolean; locale:Locale };
export function LandLayers({map,ready,locale,zoom}:Props) {
  const t = copy[locale];
  const br = nationwide[locale];
  const [rio,setRio] = useState(false);
  const [active,setActive] = useState<Key|null>(null);
  const [opacity,setOpacity] = useState(60);
  const [retry,setRetry] = useState(0);
  const [failed,setFailed] = useState(false);
  const index = layers.findIndex(([key]) => key === active);
  const path = layers[index]?.[3];
  const service = root + path + "/MapServer";
  const id = "boundary-land-" + (rio ? "rio-" : "br-") + active;
  const ibge = !rio && active && active!=="slope" && active!=="relief" ? nationalSource(active) : null;
  const relief = active === "relief";

  useEffect(() => {
    const instance = map.current;
    if (!instance || !ready || !active) return;
    const listener = instance.on("error", event => {
      if ("sourceId" in event && event.sourceId === id) setFailed(true);
    });
    const before = instance.getStyle().layers.find(layer =>
      layer.id.startsWith("boundary-") || layer.id.startsWith("parcel-") || layer.id === "hectara-area")?.id;
    const bounds:[number,number,number,number] = [-74.1,-34,-28.6,5.5];
    if (relief) {
      instance.addSource(id, {
        type:"raster-dem", encoding:"terrarium", tileSize:256, maxzoom:13,
        tiles:[terrain+"{z}/{x}/{y}.png"],
        attribution:terrainCredit,
      });
      instance.addLayer({id,source:id,type:"hillshade"},before);
    } else if (!rio) {
      if (active==="slope") {
        instance.addSource(id,{type:"raster",bounds,tileSize:256,maxzoom:13,
          tiles:["slope://{z}/{x}/{y}.png"],attribution:terrainCredit});
      } else {
        const source = nationalSource(active);
        instance.addSource(id,{type:"raster",bounds,tileSize:512,minzoom:source.min,maxzoom:source.max,
          tiles:[source.tile],attribution:'<a href="https://geoservicos.ibge.gov.br/geoserver/web/">IBGE</a>'});
      }
      instance.addLayer({id,source:id,type:"raster",paint:{"raster-resampling":"nearest"}},before);
    } else {
      instance.addSource(id, {
        type:"raster", bounds:[-43.81,-23.09,-43.09,-22.72], minzoom:9, maxzoom:15, tileSize:512,
        tiles:[service+"/export?bbox={bbox-epsg-3857}&bboxSR=3857&imageSR=3857&size=512,512&format=png32&transparent=true&f=image"],
        attribution:'<a href="'+service+'">Prefeitura do Rio · IPP</a>',
      });
      instance.addLayer({id,source:id,type:"raster",paint:{"raster-resampling":"nearest"}},before);
    }
    return () => {
      listener.unsubscribe();
      if (instance.style && instance.getLayer(id)) instance.removeLayer(id);
      if (instance.style && instance.getSource(id)) instance.removeSource(id);
    };
  },[map,ready,active,id,service,relief,retry,rio]);

  useEffect(() => {
    const instance = map.current;
    if (ready && active && instance?.getLayer(id)) {
      instance.setPaintProperty(id,relief ? "hillshade-exaggeration" : "raster-opacity",opacity/100);
    }
  },[map,ready,active,id,opacity,relief,retry]);

  return <section className="py-3 text-xs">
    <h2 className="text-sm font-semibold">{t.title}</h2>
    <div className="mt-2 grid grid-cols-2 rounded-xl bg-muted p-1">
      {[false,true].map(local=><Button key={String(local)} aria-pressed={rio===local}
        className="rounded-lg text-xs aria-pressed:bg-primary aria-pressed:text-white"
        onClick={()=>{setFailed(false);setRio(local);}}>
        {local ? "Rio · IPP" : br.country}
      </Button>)}
    </div>
    <p className="mt-1 text-muted-foreground">{t.hint}</p>
    <div className="my-2 grid grid-cols-3 gap-1">
      {layers.map(([key,Icon,color]) => <button key={key} disabled={!ready}
        aria-pressed={key===active} aria-label={t[key]}
        className="relative flex min-h-20 flex-col items-start gap-1 rounded-xl border p-1.5 text-left hover:bg-muted aria-pressed:border-primary aria-pressed:bg-secondary"
        onClick={() => { setFailed(false); setActive(key===active ? null : key); }}>
        <span className="rounded-lg p-1.5 text-white" style={{backgroundColor:color}}><Icon size={16}/></span>
        {key===active && <Check className="absolute right-1 top-2" size={15}/>}
        <span className="font-medium leading-tight [overflow-wrap:anywhere]">{t[key]}</span>
        <span className="text-[10px] text-muted-foreground">{key==="relief" || (!rio && key==="slope") ? "Mapzen" : rio ? "Rio · IPP" : "IBGE"}</span>
      </button>)}
    </div>
    {active && <div className="rounded-xl bg-muted p-3 leading-5">
      {!rio && active!=="relief" ? <>
        <p className="font-semibold">{br.country} · {active==="slope" ? "Mapzen" : "IBGE"}</p>
        <p>{br.notes[active]}</p>
        {active==="slope" && <div className="my-2 flex text-[10px]">
          {grades.map(([start,color],i)=><span key={start} className="flex-1 border-t-8 text-center" style={{borderColor:color}}>
            {start}{i===grades.length-1 ? "°+" : "–"+grades[i+1][0]+"°"}
          </span>)}
        </div>}
        {ibge && <div className="flex flex-wrap items-center justify-between gap-1">
          {zoom<ibge.min && <Button className="text-xs underline" onClick={()=>map.current?.easeTo({zoom:ibge.min+1})}>{br.closer} · z{ibge.min}+</Button>}
          {active==="flood" && <Button className="text-xs underline" onClick={()=>map.current?.easeTo({center:[-44.874,-3.046],zoom:11})}>{br.example}</Button>}
          <a className="underline" href={ibge.legend} target="_blank" rel="noreferrer">{t.legend} ↗</a>
        </div>}
      </> : <>
      {!relief && <p className="font-semibold">{t.coverage}</p>}
      <p>{t.notes[index]}</p>
      {!relief && <div className="flex items-center justify-between">
        <Button className="text-xs underline" onClick={() => map.current?.easeTo({center:[-43.35,-22.96],zoom:12})}>{t.visit}</Button>
        <a className="underline" target="_blank" rel="noreferrer" href={service+"/legend"}>{t.legend} ↗</a>
      </div>}
      </>}
      <label className="block font-medium">{relief ? t.strength : t.opacity} · {opacity}%
        <input type="range" min="0" max="100" value={opacity} className="block h-8 w-full accent-primary"
          onChange={e => setOpacity(Number(e.target.value))}/>
      </label>
      {failed && <p role="alert">{t.failed} <Button className="underline" onClick={() => {
        setFailed(false); setRetry(n=>n+1);
      }}>{t.retry}</Button></p>}
    </div>}
  </section>;
}
