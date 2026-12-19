import { useEffect, useState, type RefObject } from "react";
import { Check, Droplets, Leaf, MapPinned, Mountain, Trees, Triangle, Waves } from "lucide-react";
import type { Map as MapLibreMap } from "maplibre-gl";
import type { Locale } from "@/i18n/locales";
import { nationalSource, terrain, terrainCredit, grades } from "@/features/boundaries/national";
import { translate } from "@/features/measurement/jobs";
import { citation, masks, mapbiomas, native } from "@/features/boundaries/detail";
import legend from "@/features/boundaries/mapbiomas.json";
import { vectors, clipped, type VectorKey } from "@/features/boundaries/vectors";
import { TerrainTools } from "./terrain-tools";
import { Button } from "./ui/button";

const layers = [
  ["flood", Waves, "#2966ae"],
  ["water", Droplets, "#287992"],
  ["slope", Triangle, "#b45115"],
  ["protected", Trees, "#196846"],
  ["cover", Leaf, "#50742c"],
  ["use", MapPinned, "#86612e"],
  ["relief", Mountain, "#475b61"],
] as const;
type Key = (typeof layers)[number][0];
const copy = {
  "pt-br": {
    title: "Terreno e ambiente",
    flood: "Inundação",
    water: "Hidrografia",
    slope: "Declividade",
    protected: "Proteção",
    cover: "Vegetação",
    use: "Uso do solo",
    relief: "Relevo",
    reliefNote: "Sombreamento do terreno. Áreas escuras representam sombras.",
    strength: "Intensidade",
    opacity: "Opacidade",
    legend: "Legenda",
    failed: "Camada indisponível",
    retry: "Tentar novamente",
  },
  en: {
    title: "Terrain and environment",
    flood: "Flooding",
    water: "Waterways",
    slope: "Slope",
    protected: "Protected",
    cover: "Vegetation",
    use: "Land use",
    relief: "Relief",
    reliefNote: "Shaded terrain. Dark areas represent shadows.",
    strength: "Strength",
    opacity: "Opacity",
    legend: "Legend",
    failed: "Layer unavailable",
    retry: "Retry",
  },
  es: {
    title: "Terreno y ambiente",
    flood: "Inundación",
    water: "Hidrografía",
    slope: "Pendiente",
    protected: "Protección",
    cover: "Vegetación",
    use: "Uso del suelo",
    relief: "Relieve",
    reliefNote: "Relieve sombreado. Las zonas oscuras representan sombras.",
    strength: "Intensidad",
    opacity: "Opacidad",
    legend: "Leyenda",
    failed: "Capa no disponible",
    retry: "Reintentar",
  },
};

const nationwide = {
  "pt-br": {
    country: "Brasil",
    example: "Ver exemplo no MA",
    closer: "Aproximar",
    notes: {
      flood:
        "IBGE BC250 · 2025. Terrenos sujeitos a inundação mapeados em parte do Brasil. Áreas em branco não indicam ausência de risco.",
      water: "IBGE BC250 · 2025. Rede de drenagem na escala 1:250.000.",
      protected:
        "Unidades de conservação cartografadas pelo IBGE. Consulte o cadastro atual para confirmar limites.",
      cover: "IBGE · Tipos de vegetação do Brasil, 2017.",
      use: "IBGE · Cobertura e uso da terra, grade estatística revisada de 2020.",
      slope: "Declividade aproximada em graus, calculada com elevações Mapzen. Use como referência regional.",
    },
  },
  en: {
    country: "Brazil",
    example: "Explore Maranhão",
    closer: "Zoom in",
    notes: {
      flood: "IBGE BC250 · 2025. Mapped flood-prone land in parts of Brazil. Blank areas do not indicate safety.",
      water: "IBGE BC250 · 2025. Drainage network at 1:250,000.",
      protected: "Conservation units mapped by IBGE. Confirm boundaries with the current registry.",
      cover: "IBGE · Vegetation types of Brazil, 2017.",
      use: "IBGE · Land cover and use, revised 2020 statistical grid.",
      slope: "Approximate slope in degrees from Mapzen elevations. For regional context.",
    },
  },
  es: {
    country: "Brasil",
    example: "Ver Maranhão",
    closer: "Acercar",
    notes: {
      flood:
        "IBGE BC250 · 2025. Terrenos inundables cartografiados en partes de Brasil. Las zonas en blanco no garantizan seguridad.",
      water: "IBGE BC250 · 2025. Red de drenaje a escala 1:250.000.",
      protected: "Unidades de conservación del IBGE. Confirma los límites en el registro vigente.",
      cover: "IBGE · Tipos de vegetación de Brasil, 2017.",
      use: "IBGE · Cobertura y uso de la tierra, cuadrícula estadística revisada de 2020.",
      slope: "Pendiente aproximada en grados a partir de elevaciones Mapzen. Referencia regional.",
    },
  },
};

type Props = {
  zoom: number;
  map: RefObject<MapLibreMap | null>;
  ready: boolean;
  locale: Locale;
  selection: { parcel: GeoJSON.Polygon | null; path: GeoJSON.Position[] };
};
export function LandLayers(props: Props) {
  const { ready, locale, zoom, selection } = props;
  const t = copy[locale];
  const [compare, setCompare] = useState(false);
  const [clip, setClip] = useState(false);
  const [active, setActive] = useState<Key[]>([]);
  const detailed = (key: Key) => zoom >= 11 && (key === "cover" || key === "use");
  return (
    <section className="py-3 text-xs">
      <h2 className="text-sm font-semibold">{t.title}</h2>
      <div className="my-2 grid grid-cols-3 gap-1">
        {layers.map(([key, Icon, color]) => (
          <button
            key={key}
            disabled={!ready}
            aria-pressed={active.includes(key)}
            aria-label={t[key]}
            className="relative flex min-h-20 flex-col items-start gap-1 rounded-xl border p-1.5 text-left hover:bg-muted aria-pressed:border-primary aria-pressed:bg-secondary"
            onClick={() => {
              setActive(
                active.includes(key) ? active.filter((k) => k !== key) : compare ? [...active, key] : [key],
              );
            }}
          >
            <span className="rounded-lg p-1.5 text-white" style={{ backgroundColor: color }}>
              <Icon size={16} />
            </span>
            {active.includes(key) && <Check className="absolute right-1 top-2" size={15} />}
            <span className="font-medium leading-tight [overflow-wrap:anywhere]">{t[key]}</span>
            <span className="text-[10px] text-muted-foreground">
              {key === "relief" || key === "slope" ? "Mapzen" : detailed(key) ? "MapBiomas" : "IBGE"}
            </span>
          </button>
        ))}
      </div>

      <label className="flex items-center gap-2 py-1">
        <input
          type="checkbox"
          checked={compare}
          onChange={() => {
            if (compare) setActive(active.slice(-1));
            setCompare(!compare);
          }}
        />
        {translate(locale, ["Comparar camadas", "Compare layers", "Comparar capas"])}
      </label>
      {selection.parcel && (
        <label className="flex items-center gap-2 py-1">
          <input type="checkbox" checked={clip} onChange={() => setClip(!clip)} />
          {translate(locale, [
            "Recortar camadas temáticas ao lote",
            "Clip thematic layers to parcel",
            "Recortar capas temáticas al lote",
          ])}
        </label>
      )}
      {active.map((key) => (
        <Overlay
          {...props}
          key={key + String(detailed(key)) + String(zoom >= 13)}
          active={key}
          detail={detailed(key)}
          clip={clip ? selection.parcel : null}
        />
      ))}
      <TerrainTools {...props} />
    </section>
  );
}

function Overlay({
  map,
  ready,
  locale,
  zoom,
  active,
  detail,
  clip,
}: Props & { active: Key; detail: boolean; clip: GeoJSON.Polygon | null }) {
  const t = copy[locale],
    br = nationwide[locale];
  const [opacity, setOpacity] = useState(60);
  const [retry, setRetry] = useState(0);
  const [failed, setFailed] = useState(false);
  const [fallback, setFallback] = useState(false);
  const vector = zoom >= 13 && (active === "water" || active === "protected" || active === "flood");
  const mb = detail && !fallback;
  const raster = active !== "relief" && (!vector || fallback);
  const limit = mb ? 14 : active === "slope" || active === "relief" ? 12 : nationalSource(active).max;
  const [fade, setFade] = useState(true);
  const softened = raster && fade && zoom > limit;
  const effective = softened ? Math.round(opacity * Math.max(0.25, 1 - (zoom - limit) * 0.18)) : opacity;
  const [template, setTemplate] = useState("");
  useEffect(() => {
    if (!mb) return;
    let live = true;
    function refresh() {
      mapbiomas(active === "cover" ? "native" : "")
        .then((url) => {
          if (live) setTemplate(url);
        })
        .catch(() => {
          if (live) setFallback(true);
        });
    }
    refresh();
    const timer = setInterval(refresh, 660000);
    return () => {
      live = false;
      clearInterval(timer);
    };
  }, [mb, active, retry]);
  const id = "boundary-land-br-" + active;
  const ibge = active && active !== "slope" && active !== "relief" ? nationalSource(active) : null;
  const relief = active === "relief";

  useEffect(() => {
    const instance = map.current;
    if (!instance || !ready || !active) return;
    if (mb && !template) return;

    const listener = instance.on("error", (event) => {
      if ("sourceId" in event && event.sourceId === id) {
        if (mb || (vector && !fallback)) setFallback(true);
        else setFailed(true);
      }
    });
    const before = instance
      .getStyle()
      .layers.find(
        (layer) =>
          layer.id.startsWith("parcel-") ||
          layer.id === "hectara-area" ||
          (layer.id.startsWith("boundary-") && !layer.id.startsWith("boundary-land-")),
      )?.id;
    const bounds: [number, number, number, number] = [-74.1, -34, -28.6, 5.5];
    let stop: (() => void) | undefined;
    if (relief) {
      instance.addSource(id, {
        type: "raster-dem",
        encoding: "terrarium",
        tileSize: 256,
        maxzoom: 13,
        tiles: [terrain + "{z}/{x}/{y}.png"],
        attribution: terrainCredit,
      });
      instance.addLayer({ id, source: id, type: "hillshade" }, before);
    } else if (vector && !fallback) {
      instance.addSource(id, {
        type: "geojson",
        data: { type: "FeatureCollection", features: [] },
        tolerance: 0,
        maxzoom: 20,
        attribution: "IBGE",
      });
      const color = active === "water" ? "#37cbff" : active === "protected" ? "#28af61" : "#478cec";
      if (active !== "water")
        instance.addLayer(
          {
            id: id + "-fill",
            source: id,
            type: "fill",
            paint: { "fill-color": color },
          },
          before,
        );
      instance.addLayer(
        {
          id,
          source: id,
          type: "line",
          paint: {
            "line-color": color,
            "line-width": active === "water" ? 2.5 : 1.25,
          },
        },
        before,
      );
      let current: AbortController;
      async function update() {
        if (!instance) return;
        current?.abort();
        current = new AbortController();
        const { signal } = current;
        const b = instance.getBounds();
        try {
          const data = await vectors(
            active as VectorKey,
            [b.getWest(), b.getSouth(), b.getEast(), b.getNorth()],
            signal,
          );
          if (!signal.aborted)
            instance
              .getSource<import("maplibre-gl").GeoJSONSource>(id)
              ?.setData(clip ? clipped(data, clip) : data);
        } catch {
          if (!signal.aborted) setFallback(true);
        }
      }
      const sub = instance.on("moveend", update);
      void update();
      stop = () => {
        current.abort();
        sub.unsubscribe();
      };
    } else {
      const src = active === "slope" ? null : nationalSource(active);
      const url = mb ? template : (src?.tile ?? "slope://{z}/{x}/{y}.png");
      const max = mb ? 15 : (src?.max ?? 13);
      if (clip)
        masks.set(id, {
          url,
          polygon: clip,
          max,
          smooth: active === "slope",
          tiles: new Map(),
          controller: new AbortController(),
        });
      instance.addSource(id, {
        type: "raster",
        bounds,
        tileSize: mb || !src ? 256 : 512,
        minzoom: mb ? 10 : (src?.min ?? 0),
        maxzoom: clip ? 22 : max,
        tiles: [clip ? "landmask://" + id + "/{z}/{x}/{y}" : url],
        attribution: mb
          ? '<a href="' + citation + '">MapBiomas Brasil · 4 · 2025</a>'
          : src
            ? "IBGE"
            : terrainCredit,
      });
      instance.addLayer(
        {
          id,
          source: id,
          type: "raster",
          paint: { "raster-resampling": active === "slope" && !clip ? "linear" : "nearest" },
        },
        before,
      );
    }
    return () => {
      stop?.();
      masks.get(id)?.controller.abort();
      masks.delete(id);
      if (instance.style && instance.getLayer(id + "-fill")) instance.removeLayer(id + "-fill");

      listener.unsubscribe();
      if (instance.style && instance.getLayer(id)) instance.removeLayer(id);
      if (instance.style && instance.getSource(id)) instance.removeSource(id);
    };
  }, [map, ready, active, id, relief, retry, mb, template, vector, fallback, clip]);

  useEffect(() => {
    const instance = map.current;
    if (ready && active && instance?.getLayer(id)) {
      instance.setPaintProperty(
        id,
        relief ? "hillshade-exaggeration" : vector && !fallback ? "line-opacity" : "raster-opacity",
        effective / 100,
      );
      if (instance.getLayer(id + "-fill")) instance.setPaintProperty(id + "-fill", "fill-opacity", opacity / 160);
    }
  }, [map, ready, active, id, opacity, effective, relief, retry, mb, template, vector, fallback, clip]);

  return (
    <div className="mt-2 rounded-xl bg-muted p-3 leading-5">
      <strong>{t[active]}</strong>
      {vector && !fallback && <span className="ml-2">{translate(locale, ["Vetor", "Vector", "Vector"])}</span>}
      {fallback && (
        <p>
          {translate(locale, [
            "Detalhe indisponível · visão geral",
            "Detail unavailable · overview",
            "Detalle no disponible · vista general",
          ])}
        </p>
      )}
      {mb ? (
        <>
          <a className="block underline" href={citation} target="_blank" rel="noreferrer">
            MapBiomas Brasil · 4 · 2025 · 10 m ↗
          </a>
          <p>
            {translate(locale, [
              "Pixels de 10 m. Limites aproximados.",
              "10 m pixels. Approximate boundaries.",
              "Píxeles de 10 m. Límites aproximados.",
            ])}
          </p>
          <details>
            <summary>{t.legend}</summary>
            {legend
              .filter(([id]) => active === "use" || native.has(Number(id)))
              .map(([id, color, pt, en, es]) => (
                <div key={id}>
                  <span className="mr-1 inline-block size-3" style={{ background: String(color) }} />
                  {translate(locale, [String(pt), String(en), String(es)])}
                </div>
              ))}
          </details>
        </>
      ) : active !== "relief" ? (
        <>
          <p className="font-semibold">
            {br.country} · {active === "slope" ? "Mapzen" : "IBGE"}
          </p>
          <p>{br.notes[active]}</p>
          {active === "slope" && (
            <div className="my-2 flex text-[10px]">
              {grades.map(([start, color], i) => (
                <span key={start} className="flex-1 border-t-8 text-center" style={{ borderColor: color }}>
                  {start}
                  {i === grades.length - 1 ? "°+" : "–" + grades[i + 1][0] + "°"}
                </span>
              ))}
            </div>
          )}
          {ibge && (
            <div className="flex flex-wrap items-center justify-between gap-1">
              {zoom < ibge.min && (
                <Button className="text-xs underline" onClick={() => map.current?.easeTo({ zoom: ibge.min + 1 })}>
                  {br.closer} · z{ibge.min}+
                </Button>
              )}
              {active === "flood" && (
                <Button
                  className="text-xs underline"
                  onClick={() => map.current?.easeTo({ center: [-44.874, -3.046], zoom: 11 })}
                >
                  {br.example}
                </Button>
              )}
              {(!vector || fallback) && (
                <a className="underline" href={ibge.legend} target="_blank" rel="noreferrer">
                  {t.legend} ↗
                </a>
              )}
            </div>
          )}
        </>
      ) : (
        <p>{t.reliefNote}</p>
      )}
      {raster && zoom > limit && (
        <label className="flex items-start gap-2 my-2 text-[11px] leading-4">
          <input className="mt-0.5" type="checkbox" checked={fade} onChange={() => setFade(!fade)} />
          {translate(locale, [
            "Reduzir opacidade além da escala de referência",
            "Fade beyond reference scale",
            "Reducir opacidad fuera de escala",
          ])}{" "}
          · {effective}%
        </label>
      )}
      <label className="block font-medium">
        {relief ? t.strength : t.opacity} · {opacity}%
        <input
          type="range"
          min="0"
          max="100"
          value={opacity}
          className="block h-8 w-full accent-primary"
          onChange={(e) => setOpacity(Number(e.target.value))}
        />
      </label>
      {failed && (
        <p role="alert">
          {t.failed}{" "}
          <Button
            className="underline"
            onClick={() => {
              setFailed(false);
              setFallback(false);
              setRetry((n) => n + 1);
            }}
          >
            {t.retry}
          </Button>
        </p>
      )}
    </div>
  );
}
