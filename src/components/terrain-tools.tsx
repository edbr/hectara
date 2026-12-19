import { Info, Leaf, Waves, Mountain, TrendingUp } from "lucide-react";
import { useEffect, useState, type RefObject } from "react";
import type { Map as MapLibreMap } from "maplibre-gl";
import type { Locale } from "@/i18n/locales";
import { translate } from "@/features/measurement/jobs";
import { terrain, terrainCredit } from "@/features/boundaries/national";
import { elevation, vegetation, water } from "@/features/boundaries/analysis";
import { Button } from "./ui/button";

async function setup() {
  const [gl, { default: contour }] = await Promise.all([import("maplibre-gl"), import("maplibre-contour")]);
  const dem = new contour.DemSource({ url: terrain + "{z}/{x}/{y}.png", encoding: "terrarium", maxzoom: 13 });
  dem.setupMaplibre(gl);
  return dem.contourProtocolUrl({
    thresholds: { 10: [100, 500], 12: [50, 250], 14: [20, 100], 15: [10, 50] },
    contourLayer: "contours",
    elevationKey: "ele",
    levelKey: "level",
  });
}
let contours: Promise<string> | undefined;
type Props = { map: RefObject<MapLibreMap | null>; locale: Locale; ready: boolean; zoom: number };
export function TerrainTools({ map, locale, ready, zoom }: Props) {
  const [lines, setLines] = useState(false);
  const [three, setThree] = useState(false);
  const [error, setError] = useState(false);
  useEffect(() => {
    const m = map.current;
    if (!m || !ready || !three) return;
    const id = "boundary-dem";
    const pitch = m.getPitch();
    m.addSource(id, {
      type: "raster-dem",
      encoding: "terrarium",
      maxzoom: 13,
      tileSize: 256,
      tiles: [terrain + "{z}/{x}/{y}.png"],
      attribution: terrainCredit,
    });
    m.setTerrain({ source: id, exaggeration: 1 });
    m.easeTo({ pitch: 50 });
    return () => {
      if (m.style && m.getSource(id)) {
        m.setTerrain(null);
        m.removeSource(id);
        m.easeTo({ pitch });
      }
    };
  }, [map, ready, three]);
  useEffect(() => {
    const m = map.current;
    if (!m || !ready || !lines) return;
    let live = true;
    const id = "boundary-contours";
    const listener = m.on("error", (e) => {
      if ("sourceId" in e && e.sourceId === id) setError(true);
    });
    (contours ??= setup())
      .then((url) => {
        if (!live) return;
        const before = m
          .getStyle()
          .layers.find((l) => l.id === "hectara-area" || l.id.startsWith("parcel-"))?.id;
        m.addSource(id, {
          type: "vector",
          tiles: [url],
          minzoom: 10,
          maxzoom: 15,
          attribution: terrainCredit,
        });
        m.addLayer(
          {
            id,
            type: "line",
            source: id,
            "source-layer": "contours",
            paint: { "line-color": "#71481c", "line-width": ["case", ["==", ["get", "level"], 1], 2, 1] },
          },
          before,
        );
        if (m.getStyle().glyphs)
          m.addLayer(
            {
              id: id + "-label",
              type: "symbol",
              source: id,
              "source-layer": "contours",
              filter: ["==", "level", 1],
              layout: { "symbol-placement": "line", "text-field": "{ele} m", "text-size": 11 },
              paint: { "text-halo-color": "white", "text-halo-width": 1 },
            },
            before,
          );
      })
      .catch(() => {
        contours = undefined;
        if (live) setError(true);
      });
    return () => {
      live = false;
      listener.unsubscribe();
      if (m.style && m.getLayer(id + "-label")) m.removeLayer(id + "-label");
      if (m.style && m.getLayer(id)) m.removeLayer(id);
      if (m.style && m.getSource(id)) m.removeSource(id);
    };
  }, [map, ready, lines]);
  return (
    <>
      <div className="mt-2 flex gap-2">
        <Button
          disabled={!ready}
          className="flex-1 border aria-pressed:bg-primary aria-pressed:text-white"
          aria-pressed={lines}
          onClick={() => {
            setError(false);
            setLines(!lines);
          }}
        >
          {translate(locale, ["Curvas de nível", "Contours", "Curvas de nivel"])}
        </Button>
        <Button
          disabled={!ready}
          className="border aria-pressed:bg-primary aria-pressed:text-white"
          aria-pressed={three}
          onClick={() => setThree(!three)}
        >
          3D
        </Button>
      </div>
      {(lines || three) && (
        <p className="mt-1">
          Mapzen · {translate(locale, ["relevo aproximado", "approximate terrain", "relieve aproximado"])}
          {lines &&
            (zoom < 10
              ? " · z10+"
              : " · Δ " + (zoom >= 15 ? 10 : zoom >= 14 ? 20 : zoom >= 12 ? 50 : 100) + " m")}
        </p>
      )}
      {lines && error && (
        <p role="alert">
          {translate(locale, ["Curvas indisponíveis", "Contours unavailable", "Curvas no disponibles"])}
        </p>
      )}
    </>
  );
}

type Selection = { parcel: GeoJSON.Polygon | null; path: GeoJSON.Position[] };
type Stats = {
  height?: Awaited<ReturnType<typeof elevation>>;
  green?: number;
  river?: Awaited<ReturnType<typeof water>>;
};
export function ParcelStats({ selection, locale }: { selection: Selection; locale: Locale }) {
  const [request, setRequest] = useState<{ selection: Selection }>();
  const [report, setReport] = useState<{ selection: Selection; stats: Stats }>();
  const manual = request?.selection === selection;
  const current = !!selection.parcel || manual;
  const result = report?.selection === selection ? report.stats : undefined;
  useEffect(() => {
    if (!current) return;
    const controller = new AbortController();
    const timer = setTimeout(
      async () => {
        const signal = AbortSignal.any([controller.signal, AbortSignal.timeout(25000)]);
        const { parcel, path } = selection;
        const [height, green, river] = await Promise.all([
          elevation(path, parcel, signal).catch(() => undefined),
          parcel ? vegetation(parcel, signal).catch(() => undefined) : undefined,
          parcel ? water(parcel, signal).catch(() => undefined) : undefined,
        ]);
        if (!controller.signal.aborted) setReport({ selection, stats: { height, green, river } });
      },
      manual ? 0 : 850,
    );
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [selection, current, manual, request]);
  const h = result?.height;
  const river = result?.river;
  const points =
    h?.profile.map((v, i) => [
      4 + (232 * i) / (h.profile.length - 1),
      h.max === h.min ? 34 : 60 - (52 * (v - h.min)) / (h.max - h.min),
    ]) ?? [];
  const format = new Intl.NumberFormat(locale, { maximumFractionDigits: 0 });
  const meters = (n: number) => format.format(n) + " m";
  const source = h?.local ? "Rio · LiDAR 2019 · 5 m" : "Mapzen · zoom 13";
  return (
    <div className="mt-3 space-y-2 leading-5 tabular-nums">
      <Button
        className="w-full bg-primary text-white"
        disabled={current && !result}
        onClick={() => {
          setReport(undefined);
          setRequest({ selection });
        }}
      >
        {current && !result
          ? translate(locale, ["Analisando…", "Analyzing…", "Analizando…"])
          : result
            ? translate(locale, ["Atualizar análise", "Refresh analysis", "Actualizar análisis"])
            : translate(locale, ["Analisar medição", "Analyze measurement", "Analizar medición"])}
      </Button>
      {current && result && (
        <section
          data-analysis
          aria-live="polite"
          className="overflow-hidden rounded-2xl border border-[#ccddd5] bg-white text-[#193e34]"
        >
          <div className="bg-[#eef6ef] px-3 py-3">
            <h3 className="flex items-center gap-2 font-semibold">
              <Mountain size={16} aria-hidden />
              {translate(locale, ["Perfil de elevação", "Elevation profile", "Perfil de elevación"])}
            </h3>
            {h ? (
              <>
                <svg viewBox="0 0 240 68" className="mt-2 w-full" aria-hidden="true">
                  {[8, 34, 60].map((y) => (
                    <path key={y} d={"M4 " + y + " h232"} stroke="#b8cec0" strokeDasharray="3 4" />
                  ))}
                  <polygon points={"4,68 " + points.join(" ") + " 236,68"} fill="#85bf93" opacity=".32" />
                  <polyline
                    points={points.join(" ")}
                    fill="none"
                    stroke="#23634e"
                    strokeWidth="2.3"
                    strokeLinejoin="round"
                  />
                  {[points[0], points[points.length - 1]].map(([x, y]) => (
                    <circle key={x} cx={x} cy={y} r="3" fill="#23634e" stroke="white" strokeWidth="1.5" />
                  ))}
                </svg>
                <div className="flex justify-between text-[11px] text-[#49685a]">
                  <span>0 m</span>
                  <span>{meters(h.length)}</span>
                </div>
                <dl className="mt-2 grid grid-cols-3 divide-x divide-[#c4d9cc] text-center">
                  {[
                    [translate(locale, ["Mínima", "Minimum", "Mínima"]), meters(h.min)],
                    [translate(locale, ["Máxima", "Maximum", "Máxima"]), meters(h.max)],
                    [translate(locale, ["Desnível", "Range", "Desnivel"]), meters(h.max - h.min)],
                  ].map(([label, value]) => (
                    <div key={label}>
                      <dt className="text-[11px] text-[#49685a]">{label}</dt>
                      <dd className="text-sm font-bold">{value}</dd>
                    </div>
                  ))}
                </dl>
              </>
            ) : (
              <p className="mt-1">
                {translate(locale, [
                  "Elevação indisponível",
                  "Elevation unavailable",
                  "Elevación no disponible",
                ])}
              </p>
            )}
          </div>
          <dl className="divide-y divide-[#e1ebe5] px-3">
            {h && (
              <Metric
                icon={TrendingUp}
                color="bg-[#fff0e1] text-[#994810]"
                label={translate(locale, [
                  "Inclinação média do trajeto",
                  "Mean path grade",
                  "Pendiente media del recorrido",
                ])}
                value={h.grade == null ? "—" : h.grade + "%"}
                source={source}
              />
            )}
            {selection.parcel && (
              <>
                <Metric
                  icon={Leaf}
                  color="bg-[#e5f4e6] text-[#287348]"
                  label={translate(locale, ["Vegetação nativa", "Native vegetation", "Vegetación nativa"])}
                  value={result.green === undefined ? "—" : result.green + "%"}
                  source="MapBiomas 2025 · 10 m"
                />
                <Metric
                  icon={Waves}
                  color="bg-[#e0f0f6] text-[#216482]"
                  label={translate(locale, ["Drenagem mapeada", "Mapped drainage", "Drenaje cartografiado"])}
                  value={river?.meters == null ? "—" : meters(river.meters)}
                  source={
                    translate(locale, ["Até 1 km", "Within 1 km", "Hasta 1 km"]) +
                    (river ? " · " + (river.local ? "Rio · IPP" : "IBGE 1:250.000") : "")
                  }
                />
              </>
            )}
          </dl>
          <p className="flex gap-2 border-t border-[#e1ebe5] bg-[#f7faf8] px-3 py-2 text-[11px] leading-4 text-[#52685d]">
            <Info size={14} className="mt-0.5 shrink-0" aria-hidden />
            {translate(locale, [
              "Estimativas por amostragem. O traço (—) indica dados ou escala insuficientes.",
              "Sampled estimates. A dash (—) means insufficient data or scale.",
              "Estimaciones por muestreo. El guion (—) indica datos o escala insuficientes.",
            ])}
          </p>
        </section>
      )}
    </div>
  );
}

function Metric({
  icon: Icon,
  color,
  label,
  value,
  source,
}: {
  icon: typeof Leaf;
  color: string;
  label: string;
  value: string;
  source: string;
}) {
  return (
    <div className="flex items-center gap-2 py-3">
      <dt className="flex min-w-0 flex-1 items-center gap-2">
        <span className={"shrink-0 rounded-lg p-1.5 " + color}>
          <Icon size={15} aria-hidden />
        </span>
        <span className="font-medium leading-4">
          {label}
          <span className="mt-0.5 block text-[11px] font-normal text-[#52685d]">{source}</span>
        </span>
      </dt>
      <dd className="whitespace-nowrap text-base font-bold">{value}</dd>
    </div>
  );
}
