import { useEffect, useRef, useState, type Dispatch, type RefObject } from "react";
import { createPortal } from "react-dom";
import { Brush, Eraser, Spline } from "lucide-react";
import type { Map as MapLibreMap } from "maplibre-gl";
import type { Locale } from "@/i18n/locales";
import { translate, type Text } from "@/features/measurement/jobs";
import type { Action, Coordinate, State } from "@/features/measurement/model";
import { netArea } from "@/features/measurement/gravel";
import { traceRoads } from "@/features/measurement/road-block";
import { paint } from "@/features/measurement/paint";
import { sampleImage, similarRegion } from "@/features/measurement/similarity";
import { inBrazil } from "@/config/brazil";
import { Button } from "./ui/button";

type Props = {
  host: HTMLElement | null;
  map: RefObject<MapLibreMap | null>;
  mode: "roads" | "similar" | "area";
  imagery: boolean;
  area: number;
  locale: Locale;
  state: State;
  dispatch: Dispatch<Action>;
};
const notices = {
  loading: ["Traçando limites…", "Tracing outline…", "Trazando límites…"],
  zoom: ["Aproxime o mapa e toque novamente.", "Zoom in and tap again.", "Acerca el mapa y toca de nuevo."],
  photo: ["Ative a vista de satélite.", "Switch to satellite view.", "Activa la vista satelital."],
  outside: ["Escolha uma área no Brasil.", "Choose an area in Brazil.", "Elige una zona de Brasil."],
  roads: [
    "Nenhum contorno fechado. Afaste um pouco o mapa ou toque em outro ponto.",
    "No closed road loop. Zoom out slightly or tap elsewhere.",
    "No hay un circuito cerrado. Aleja el mapa o toca otro punto.",
  ],
  similar: [
    "Sem limite definido. Ajuste a tolerância, afaste o mapa ou toque em outro ponto.",
    "No clear edge. Adjust tolerance, zoom out or tap elsewhere.",
    "Sin límite claro. Ajusta la tolerancia, aleja el mapa o toca otro punto.",
  ],
  brush: [
    "Mantenha uma única área conectada. Tente um traço menor.",
    "Keep one connected area. Try a smaller stroke.",
    "Mantén una sola zona conectada. Prueba un trazo menor.",
  ],
  unavailable: [
    "Dados indisponíveis. Tente novamente.",
    "Data unavailable. Try again.",
    "Datos no disponibles. Inténtalo otra vez.",
  ],
  invalid: [
    "Contorno muito complexo ou inválido. Tente uma área menor.",
    "Invalid or complex outline. Try a smaller area.",
    "Contorno complejo o inválido. Prueba un área menor.",
  ],
} as const;
type Notice = keyof typeof notices;
type Mode = "select" | "paint" | "erase";

function commit(rings: Coordinate[][], dispatch: Dispatch<Action>) {
  if (
    !rings.length ||
    rings.flat().length > 1500 ||
    rings.some((r) => r.length < 3 || r.some((p) => !inBrazil(p)))
  )
    return false;
  const [vertices, ...holes] = rings.map((r) => r.map((coordinate) => ({ coordinate, id: crypto.randomUUID() })));
  if (!netArea(vertices, holes)) return false;
  dispatch({ type: "outline", shape: { vertices, holes } });
  return true;
}

export function EditButtons({
  host,
  locale,
  active,
  canPaint = false,
  onChange,
}: {
  host: HTMLElement | null;
  locale: Locale;
  active: Mode | null;
  canPaint?: boolean;
  onChange?: (id: Mode) => void;
}) {
  const tr = (t: Text) => translate(locale, t);
  const controls = [
    ["select", Spline, ["Editar pontos", "Edit points", "Editar puntos"]],
    ["paint", Brush, ["Pincel", "Brush", "Pincel"]],
    ["erase", Eraser, ["Borracha", "Erase", "Borrador"]],
  ] as const;
  return (
    <>
      {host &&
        createPortal(
          <>
            {controls.map(([id, Icon, label]) => (
              <Button
                key={id}
                aria-label={tr(label)}
                title={tr(label)}
                className="flex-col gap-0.5 rounded-xl px-0.5 py-1 text-[10px] leading-3 md:text-[11px] aria-pressed:bg-primary aria-pressed:text-white disabled:opacity-40"
                aria-pressed={active === id}
                disabled={!onChange || (id !== "select" && !canPaint)}
                onClick={() => onChange?.(id)}
              >
                <Icon size={19} />
                {id==="select" ? <><span className="md:hidden">{tr(["Pontos","Points","Puntos"])}</span><span className="hidden md:inline">{tr(label)}</span></> : tr(label)}
              </Button>
            ))}
          </>,
          host,
        )}
    </>
  );
}

export function SmartTools({ host, map, locale, mode, imagery, state, dispatch, area }: Props) {
  const tr = (t: Text) => translate(locale, t);
  const [message, showMessage] = useState<{ text?: Notice; state: State }>();
  const notice = message?.state === state ? message.text : undefined;
  const setNotice = (text?: Notice) => showMessage({ text, state });
  const [tool, setTool] = useState<Mode>("select");
  const [radius, setRadius] = useState(20);
  const [tolerance, setTolerance] = useState(24);
  const sample = useRef<Awaited<ReturnType<typeof sampleImage>> | null>(null);
  const [container, setContainer] = useState<HTMLElement>();
  const finished = state.status === "completed";
  const active = finished ? null : area ? tool : "select";
  const photo = mode === "similar";
  useEffect(() => {
    const m = map.current;
    if (!m) return;
    const frame = requestAnimationFrame(() => setContainer(m.getContainer()));
    return () => cancelAnimationFrame(frame);
  }, [map]);
  useEffect(() => {
    const m = map.current;
    if (!m || mode === "area" || active !== "select") return;
    const setNotice = (text?: Notice) => showMessage({ text, state });
    let current: AbortController | undefined;
    const sub = m.on("click", async (event) => {
      current?.abort();
      current = new AbortController();
      const { signal } = current;
      const p = event.lngLat.wrap().toArray();
      sample.current = null;
      if (!inBrazil(p)) return setNotice("outside");
      if (photo && !imagery) return setNotice("photo");
      if (m.getZoom() < (photo ? 11 : 10)) return setNotice("zoom");
      setNotice("loading");
      try {
        let rings: Coordinate[][] | null;
        if (photo) {
          const image = await sampleImage(m, p, AbortSignal.any([signal, AbortSignal.timeout(16000)]));
          if (signal.aborted) return;
          sample.current = image;
          rings = similarRegion(image, tolerance);
        } else rings = await traceRoads(p, m.getZoom(), signal);
        if (signal.aborted) return;
        setNotice(!rings ? mode : commit(rings, dispatch) ? undefined : "invalid");
      } catch {
        if (!signal.aborted) setNotice("unavailable");
      }
    });
    return () => {
      current?.abort();
      sub.unsubscribe();
    };
  }, [map, active, mode, photo, imagery, tolerance, dispatch, state]);
  const instruction =
    active && active !== "select"
      ? tr([
          "Arraste sobre o mapa. Use Editar pontos para voltar a navegar.",
          "Drag on the map. Choose Edit points to pan again.",
          "Arrastra en el mapa. Usa Editar puntos para navegar.",
        ])
      : finished
        ? tr([
            "Escolha uma ferramenta para editar a área.",
            "Choose a tool to edit the area.",
            "Elige una herramienta para editar el área.",
          ])
        : mode === "area"
          ? tr([
              "Arraste os vértices ou use o pincel.",
              "Drag corners or use the brush.",
              "Arrastra los vértices o usa el pincel.",
            ])
          : photo
            ? tr([
                "Toque no centro de uma área de cor semelhante.",
                "Tap inside a patch of similar color.",
                "Toca dentro de una zona de color similar.",
              ])
            : tr([
                "Toque dentro de uma área cercada por vias.",
                "Tap inside an area enclosed by roads.",
                "Toca dentro de una zona rodeada de vías.",
              ]);
  return (
    <>
      <EditButtons
        host={host}
        locale={locale}
        active={active}
        canPaint={area > 0}
        onChange={(id) => {
          setNotice(undefined);
          if (finished) dispatch({ type: "edit" });
          setTool(id);
          if (id !== "select") sample.current = null;
        }}
      />
      <div className="pointer-events-none absolute left-full top-0 ml-2 w-[min(14rem,calc(100vw-12rem))] rounded-xl border bg-white/95 px-3 py-2 text-xs leading-4 shadow-md backdrop-blur [&_a]:pointer-events-auto [&_label]:pointer-events-auto">
        {active && active !== "select" ? (
          <label className="block font-semibold">
            {tr(["Diâmetro", "Diameter", "Diámetro"])} · {radius * 2} px
            <input
              type="range"
              min={5}
              max={52}
              value={radius}
              onChange={(e) => setRadius(+e.target.value)}
              className="block h-8 w-full accent-primary"
            />
          </label>
        ) : (
          photo && (
            <label className="block font-semibold">
              {tr(["Tolerância de cor", "Color tolerance", "Tolerancia de color"])} · {tolerance}
              <input
                type="range"
                min={5}
                max={65}
                disabled={notice === "loading"}
                value={tolerance}
                className="block h-8 w-full accent-primary"
                onChange={(e) => setTolerance(+e.target.value)}
                onPointerUp={(e) => refine(+e.currentTarget.value)}
                onKeyUp={(e) => refine(+e.currentTarget.value)}
              />
            </label>
          )
        )}
        <p role="status" className="mt-1 font-medium">
          {notice ? tr(notices[notice]) : instruction}
        </p>
        {mode !== "area" && (
          <p className="text-muted-foreground">
            {tr([
              "Estimativa sem valor cadastral.",
              "Estimated boundary only.",
              "Límite aproximado sin valor catastral.",
            ])}{" "}
            {!photo && (
              <a
                href="https://www.openstreetmap.org/copyright"
                target="_blank"
                rel="noreferrer"
                className="underline"
              >
                © OpenStreetMap
              </a>
            )}
          </p>
        )}
      </div>
      {container &&
        active &&
        active !== "select" &&
        createPortal(
          <Stroke
            key={active}
            radius={radius}
            erase={active === "erase"}
            apply={(points) => {
              const m = map.current;
              if (!m) return;
              try {
                const rings = paint(state, points, radius, active === "erase", (p) =>
                  m.unproject(p).wrap().toArray(),
                );
                setNotice(rings && commit(rings, dispatch) ? undefined : "brush");
              } catch {
                setNotice("brush");
              }
            }}
          />,
          container,
        )}
    </>
  );
  function refine(value: number) {
    if (!sample.current || (!state.vertices.length && notice !== "similar")) return;
    const rings = similarRegion(sample.current, value);
    setNotice(!rings ? "similar" : commit(rings, dispatch) ? undefined : "invalid");
  }
}

function Stroke({
  radius,
  erase,
  apply,
}: {
  radius: number;
  erase: boolean;
  apply: (points: Coordinate[]) => void;
}) {
  const [points, setPoints] = useState<Coordinate[]>([]);
  const [hover, setHover] = useState<Coordinate>();
  const color = erase ? "#ed653c" : "#caff56";
  function point(e: React.PointerEvent<SVGSVGElement>): Coordinate {
    const rect = e.currentTarget.getBoundingClientRect();
    return [e.clientX - rect.left, e.clientY - rect.top];
  }
  return (
    <svg
      data-brush
      className="absolute inset-0 h-full w-full touch-none cursor-crosshair"
      onPointerDown={(e) => {
        if (!e.isPrimary || e.button !== 0) return;
        e.currentTarget.setPointerCapture(e.pointerId);
        setPoints([point(e)]);
        setHover(point(e));
      }}
      onPointerMove={(e) => {
        if (!e.isPrimary) return;
        const p = point(e);
        setHover(p);
        const last = points.at(-1);
        if (last && points.length < 256 && Math.hypot(p[0] - last[0], p[1] - last[1]) >= Math.max(2, radius / 4))
          setPoints([...points, p]);
      }}
      onPointerLeave={() => setHover(undefined)}
      onPointerCancel={() => {
        setPoints([]);
        setHover(undefined);
      }}
      onPointerUp={(e) => {
        if (!e.isPrimary || !points.length) return;
        if (e.currentTarget.hasPointerCapture(e.pointerId)) e.currentTarget.releasePointerCapture(e.pointerId);
        apply([...points, point(e)]);
        setPoints([]);
        setHover(undefined);
      }}
    >
      <polyline
        points={points.join(" ")}
        fill="none"
        stroke={color}
        strokeOpacity={0.55}
        strokeWidth={radius * 2}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      {hover && (
        <circle
          cx={hover[0]}
          cy={hover[1]}
          r={radius}
          fill={color}
          fillOpacity={0.4}
          stroke="white"
          strokeWidth={2}
        />
      )}
    </svg>
  );
}
