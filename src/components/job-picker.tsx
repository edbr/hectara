import { useEffect, useRef, useState } from "react";
import {
  Brush, WandSparkles, Network,
  Check,
  CircleDashed,
  Search,
  Star,
  Fence,
  Grid3X3,
  LandPlot,
  Lightbulb,
  MapPin,
  Mountain,
  Route,
  Shapes,
  Shovel,
  Sprout,
  Tractor,
  Trees,
  Waves,
  X,
} from "lucide-react";
import {
  isArea,
  jobs,
  visibleMeasures,
  names,
  translate,
  type Job,
  type Text,
  type Tool,
} from "@/features/measurement/jobs";
import type { Locale } from "@/i18n/locales";
import { Button } from "./ui/button";

const icons = {
  roads: Network, similar: WandSparkles,
  area: LandPlot,
  distance: Route,
  marker: MapPin,
  circle: CircleDashed,
  gravel: Grid3X3,
  fill: Shovel,
  sand: Mountain,
  mulch: Sprout,
  sealcoat: Brush,
  lights: Lightbulb,
  pasture: Fence,
  fence: Fence,
  clearing: Tractor,
  hydroseed: Waves,
  mowing: Trees,
};
const summaries: Record<Job, Text> = {
  gravel: ["m³, toneladas e viagens", "m³, tonnes and truckloads", "m³, toneladas y viajes"],
  fill: ["Terra, toneladas e viagens", "Soil, tonnes and truckloads", "Tierra, toneladas y viajes"],
  sand: ["m³, toneladas e viagens", "m³, tonnes and truckloads", "m³, toneladas y viajes"],
  mulch: ["Volume e sacos", "Volume and bags", "Volumen y bolsas"],
  sealcoat: ["Litros por área", "Litres by coverage", "Litros por superficie"],
  lights: ["Luzes ao longo do trajeto", "Fixtures along a path", "Luces en el recorrido"],
  pasture: ["Postes e fios de arame", "Posts and wire strands", "Postes e hilos de alambre"],
  fence: ["Postes, arame e rolos", "Posts, wire and rolls", "Postes, alambre y rollos"],
  clearing: ["Hectares e horas", "Hectares and hours", "Hectáreas y horas"],
  hydroseed: ["Sementes e tanques", "Seed and tank loads", "Semillas y tanques"],
  mowing: ["Preço por visita", "Price per visit", "Precio por visita"],
};
export function JobPicker({
  locale,
  tool,
  select,
  busy,
}: {
  locale: Locale;
  tool: Tool;
  select: (value: Tool) => void;
  busy: boolean;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [pins, setPins] = useState<Job[]>(["gravel", "fill", "lights"]);
  const [query, setQuery] = useState("");
  const search = useRef<HTMLInputElement>(null);
  const list = useRef<HTMLDivElement>(null);
  const tr = (words: Text) => translate(locale, words);
  useEffect(() => {
    const frame = requestAnimationFrame(() => {
      try {
        const saved = JSON.parse(localStorage.getItem("hectara.pins") ?? "null");
        if (Array.isArray(saved)) setPins([...new Set(saved.filter((j): j is Job => jobs.includes(j)))]);
      } catch {
        /* Keep defaults. */
      }
    });
    return () => cancelAnimationFrame(frame);
  }, []);
  function pin(job: Job) {
    const next = pins.includes(job) ? pins.filter((j) => j !== job) : [...pins, job];
    setPins(next);
    try {
      localStorage.setItem("hectara.pins", JSON.stringify(next));
    } catch {
      /* In memory only. */
    }
  }
  function choose(value: Tool) {
    select(value);
    dialog.current?.close();
  }
  function filter(value: string) {
    setQuery(value);
    if (list.current) list.current.scrollTop = 0;
  }
  const normalize = (value: string) =>
    value
      .toLowerCase()
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "");
  const term = normalize(query.trim());
  const matches = (text: string) => normalize(text).includes(term);
  const measuring = visibleMeasures.filter((value) => matches(tr(names[value])));
  const services = jobs.filter((job) => matches(tr(names[job]) + " " + tr(summaries[job])));
  const title = tr(["Ferramentas", "Tools", "Herramientas"]);
  const placeholder = tr([
    "Buscar ferramenta ou serviço",
    "Search tools or services",
    "Buscar herramienta o servicio",
  ]);
  const favorites = tr(["Favoritos", "Favorites", "Favoritos"]);
  const heading = "mb-2 text-sm font-semibold tracking-tight";
  const selected =
    "aria-pressed:bg-primary aria-pressed:text-white aria-pressed:border-primary aria-pressed:hover:bg-primary";
  return (
    <>
      <Button
        disabled={busy}
        onClick={() => {
          filter("");
          dialog.current?.showModal();
        }}
        className="gap-1 rounded-xl border px-2 text-xs"
        aria-haspopup="dialog"
      >
        <Shapes size={16} />
        {title}
      </Button>
      <dialog
        ref={dialog}
        aria-label={title}
        className="fixed inset-x-0 bottom-0 top-auto mx-auto mb-0 h-[88dvh] max-h-[48rem] w-full max-w-lg overflow-hidden rounded-t-3xl bg-[#f5f8f6] p-0 text-foreground shadow-2xl backdrop:bg-[#102c26]/45 sm:inset-y-0 sm:my-auto sm:h-[85dvh] sm:rounded-3xl"
        onClick={(event) => {
          if (event.target !== event.currentTarget) return;
          const box = event.currentTarget.getBoundingClientRect();
          if (
            event.clientX < box.left ||
            event.clientX > box.right ||
            event.clientY < box.top ||
            event.clientY > box.bottom
          )
            event.currentTarget.close();
        }}
      >
        <div className="flex h-full flex-col">
          <header className="shrink-0 border-b bg-white px-4 pb-3 pt-3 sm:px-5">
            <div className="mb-2 flex items-center justify-between">
              <h2 className="text-xl font-semibold tracking-tight">{title}</h2>
              <Button
                className="rounded-full bg-[#edf2ef] focus-visible:outline-offset-0"
                aria-label={tr(["Fechar", "Close", "Cerrar"])}
                onClick={() => dialog.current?.close()}
              >
                <X size={20} />
              </Button>
            </div>
            <div className="flex items-center rounded-xl border border-[#a8bcb4] bg-[#f8faf9] pl-3 text-muted-foreground focus-within:ring-2 focus-within:ring-primary">
              <Search size={18} aria-hidden />
              <input
                ref={search}
                value={query}
                aria-label={placeholder}
                placeholder={placeholder}
                className="h-11 min-w-0 flex-1 bg-transparent px-2 text-base text-foreground outline-none placeholder:text-muted-foreground sm:text-sm"
                onChange={(e) => filter(e.target.value)}
              />
              {query && (
                <Button
                  aria-label={tr(["Limpar busca", "Clear search", "Borrar búsqueda"])}
                  onClick={() => {
                    filter("");
                    search.current?.focus();
                  }}
                >
                  <X size={16} />
                </Button>
              )}
            </div>
          </header>
          <div
            ref={list}
            className="min-h-0 flex-1 space-y-5 overflow-y-auto overscroll-contain px-4 pt-4 pb-[max(1.5rem,env(safe-area-inset-bottom))] sm:px-5"
          >
            {measuring.length > 0 && (
              <section>
                <h3 className={heading}>{tr(["Medir", "Measure", "Medir"])}</h3>
                <div className="grid grid-cols-4 gap-1.5 sm:gap-2">
                  {measuring.map((value) => {
                    const Icon = icons[value];
                    return (
                      <Button
                        key={value}
                        aria-pressed={tool === value}
                        onClick={() => choose(value)}
                        className={
                          "relative flex-col gap-2 rounded-xl border bg-white px-0.5 py-3 text-[11px] font-semibold hover:bg-[#e6efe9] min-[370px]:text-xs sm:text-sm " +
                          (value==="roads" || value==="similar" ? "col-span-2 flex-row " : "") + selected
                        }
                      >
                        {tool === value && (
                          <Check
                            className="absolute right-1.5 top-1.5 text-accent"
                            size={13}
                            strokeWidth={3}
                            aria-hidden
                          />
                        )}
                        <Icon size={22} aria-hidden />
                        {tr(names[value])}
                      </Button>
                    );
                  })}
                </div>
              </section>
            )}
            {!term && pins.length > 0 && (
              <section>
                <h3 className={heading}>{favorites}</h3>
                <div className="flex gap-2 overflow-x-auto pb-1 -mx-1 px-1 pt-1 -mt-1">
                  {pins.map((value) => {
                    const Icon = icons[value];
                    return (
                      <Button
                        key={value}
                        aria-pressed={tool === value}
                        onClick={() => choose(value)}
                        className={"shrink-0 gap-1.5 rounded-full border bg-white px-3 text-[13px] " + selected}
                      >
                        <Icon size={16} aria-hidden />
                        {tr(names[value])}
                      </Button>
                    );
                  })}
                </div>
              </section>
            )}
            {services.length > 0 && (
              <section>
                <h3 className={heading}>{tr(["Serviços", "Services", "Servicios"])}</h3>
                <div className="divide-y overflow-hidden rounded-2xl border bg-white">
                  {services.map((job) => {
                    const Icon = icons[job];
                    const pinned = pins.includes(job);
                    const area = isArea(job);
                    return (
                      <div key={job} className={"flex items-center pr-1 " + (tool === job ? "bg-[#e4f0e4]" : "")}>
                        <Button
                          aria-pressed={tool === job}
                          onClick={() => choose(job)}
                          className="min-w-0 flex-1 justify-start gap-2.5 rounded-none py-3 pl-3 pr-1 text-left hover:bg-primary/5 focus-visible:outline-offset-[-2px]"
                        >
                          <span
                            className={
                              "shrink-0 rounded-xl p-2 " +
                              (tool === job
                                ? "bg-primary text-accent"
                                : area
                                  ? "bg-[#e6f1df] text-[#315b41]"
                                  : "bg-[#e0eef0] text-[#2a6068]")
                            }
                          >
                            {tool === job ? <Check size={19} aria-hidden /> : <Icon size={19} aria-hidden />}
                          </span>
                          <span className="font-semibold">
                            {tr(names[job])}
                            <span className="mt-0.5 block text-xs font-normal leading-4 text-muted-foreground">
                              {tr(summaries[job])}
                            </span>
                          </span>
                        </Button>
                        <Button
                          aria-pressed={pinned}
                          aria-label={favorites + " · " + tr(names[job])}
                          onClick={() => pin(job)}
                          className="shrink-0 rounded-full text-[#637970] aria-pressed:text-[#996107]"
                        >
                          <Star size={19} fill={pinned ? "#ffd477" : "none"} aria-hidden />
                        </Button>
                      </div>
                    );
                  })}
                </div>
              </section>
            )}
            {!measuring.length && !services.length && (
              <div role="status" className="py-8 text-center text-sm">
                <p>
                  {tr(["Nenhuma ferramenta encontrada.", "No matching tools.", "No se encontraron herramientas."])}
                </p>
                <Button className="text-primary underline" onClick={() => filter("")}>
                  {tr(["Ver todas", "Show all", "Ver todas"])}
                </Button>
              </div>
            )}
          </div>
        </div>
      </dialog>
    </>
  );
}
