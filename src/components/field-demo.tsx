import Image from "next/image";
import { useRef, type PointerEvent } from "react";
import { LandPlot, Route, Mountain, RotateCcw, MousePointer2 } from "lucide-react";
import { translate, type Text } from "@/features/measurement/jobs";
import { tags, type Locale } from "@/i18n/locales";

export const examplePoints = [
  [70, 117],
  [223, 58],
  [260, 143],
  [327, 175],
  [266, 261],
  [115, 289],
];
export function fieldMetrics(points: number[][]) {
  let area = 0,
    perimeter = 0;
  // The illustration spans 50 m across 400 SVG units.
  const lengths = points.map(([x, y], i) => {
    const [a, b] = points[(i + 1) % points.length];
    area += x * b - y * a;
    const length = Math.hypot(x - a, y - b) / 8;
    perimeter += length;
    return length;
  });
  return { area: Math.abs(area) / 128, perimeter, lengths };
}
export type DemoMode = "area" | "distance" | "terrain";
type Props = {
  locale: Locale;
  points: number[][];
  change: (p: number[][]) => void;
  mode: DemoMode;
  switchTo: (mode: DemoMode) => void;
  alt: string;
};
export function FieldDemo({ locale, points, change, mode, switchTo, alt }: Props) {
  const tr = (t: Text) => translate(locale, t);
  const svg = useRef<SVGSVGElement>(null);
  const dragging = useRef<number | null>(null);
  const { area, perimeter, lengths } = fieldMetrics(points);
  const fmt = (n: number) =>
    n.toLocaleString(tags[locale], { maximumFractionDigits: 1, minimumFractionDigits: 1 });
  const path = points.map((p) => p.join(",")).join(" ");
  const distance = mode === "distance",
    terrain = mode === "terrain";
  function move(i: number, x: number, y: number) {
    const [ox, oy] = examplePoints[i];
    const next = points.map((p, k) =>
      k === i ? [Math.max(ox - 31, Math.min(ox + 31, x)), Math.max(58, oy - 31, Math.min(298, oy + 31, y))] : p,
    );
    change(next);
  }
  function drag(e: PointerEvent) {
    const rect = svg.current?.getBoundingClientRect();
    if (dragging.current === null || !rect) return;
    move(
      dragging.current,
      ((e.clientX - rect.left) * 400) / rect.width,
      ((e.clientY - rect.top) * 400) / rect.height,
    );
  }
  const tabs = [
    ["area", LandPlot, ["Área", "Area", "Área"]],
    ["distance", Route, ["Distância", "Distance", "Distancia"]],
    ["terrain", Mountain, ["Relevo", "Terrain", "Relieve"]],
  ] as const;
  return (
    <div className="field" id="demo">
      <Image src="/fazenda.webp" alt={alt} fill priority unoptimized className="object-cover" />
      <div className="fieldShade" />
      <svg ref={svg} viewBox="0 0 400 400" className="fieldSvg" aria-hidden>
        {terrain && (
          <g className="isoline">
            {Array.from({ length: 35 }, (_, i) => (
              <path
                key={i}
                d={`M-20 ${i * 14 - 65} C115 ${i * 11 - 90} 99 ${i * 10 + 90} 202 ${i * 12 + 25} S320 ${i * 15 + 45} 440 ${i * 14 - 60}`}
                strokeWidth={i % 5 === 0 ? 1.45 : 0.65}
                fill="none"
                stroke="#fffadc"
              />
            ))}
          </g>
        )}
        <polyline
          key={mode}
          className="trace"
          pathLength={1}
          points={path + (distance ? "" : " " + points[0].join(","))}
          fill={distance ? "none" : "#c5ff492d"}
          stroke="#d2ff63"
          strokeWidth="2.1"
          strokeLinejoin="round"
        />
        {distance &&
          lengths.slice(0, -1).map((length, i) => {
            const [x, y] = points[i],
              [a, b] = points[i + 1];
            return (
              <g key={i} transform={`translate(${(x + a) / 2} ${(y + b) / 2})`}>
                <rect x="-20" y="-8" width="40" height="16" rx="5" fill="#0c1815" />
                <text textAnchor="middle" y="3" fill="white" fontSize="8">
                  {fmt(length)} m
                </text>
              </g>
            );
          })}
      </svg>
      {points.map(([x, y], i) => (
        <button
          key={i}
          className="grip"
          style={{ left: x / 4 + "%", top: y / 4 + "%" }}
          aria-label={tr(["Mover ponto", "Move point", "Mover punto"]) + " " + (i + 1)}
          onPointerDown={(e) => {
            dragging.current = i;
            e.currentTarget.setPointerCapture(e.pointerId);
          }}
          onPointerMove={(e) => {
            if (dragging.current === i) drag(e);
          }}
          onLostPointerCapture={() => {
            dragging.current = null;
          }}
          onKeyDown={(e) => {
            if (!["ArrowUp", "ArrowDown", "ArrowRight", "ArrowLeft"].includes(e.key)) return;
            e.preventDefault();
            move(
              i,
              x + (e.key === "ArrowLeft" ? -3 : e.key === "ArrowRight" ? 3 : 0),
              y + (e.key === "ArrowUp" ? -3 : e.key === "ArrowDown" ? 3 : 0),
            );
          }}
        />
      ))}
      <div className="demoTabs">
        {tabs.map(([key, Icon, label]) => (
          <button key={key} aria-pressed={mode === key} onClick={() => switchTo(key)}>
            <Icon size={15} />
            {tr(label)}
          </button>
        ))}
      </div>
      <button
        className="resetDemo"
        aria-label={tr(["Restaurar exemplo", "Reset example", "Restaurar ejemplo"])}
        onClick={() => {
          change(examplePoints);
          switchTo("area");
        }}
      >
        <RotateCcw size={17} />
      </button>
      {!distance && (
        <span className="parcelTag">
          {terrain ? tr(["Curvas ilustrativas", "Example contours", "Curvas ilustrativas"]) : fmt(area) + " m²"}
        </span>
      )}
      <div className="demoReadout">
        <div>
          <small>{distance ? tr(["Trajeto", "Route", "Ruta"]) : tr(["Área", "Area", "Área"])}</small>
          <b>
            {fmt(distance ? perimeter - lengths[5] : area)} {distance ? "m" : "m²"}
          </b>
        </div>
        <div>
          <small>
            {distance ? tr(["Trechos", "Segments", "Tramos"]) : tr(["Perímetro", "Perimeter", "Perímetro"])}
          </small>
          <b>{distance ? 5 : fmt(perimeter) + " m"}</b>
        </div>
        <span>
          <MousePointer2 size={15} />
          {tr(["Arraste os pontos", "Drag the points", "Arrastra los puntos"])}
        </span>
      </div>
    </div>
  );
}
