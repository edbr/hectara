import { createPortal } from "react-dom";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ArrowUpRight, BookmarkPlus, FolderOpen, PenLine, Search, Trash2, X } from "lucide-react";
import { translate, type Text } from "@/features/measurement/jobs";
import { metrics, type SavedArea } from "@/features/measurement/saved";
import { tags, type Locale } from "@/i18n/locales";
import { Button } from "./ui/button";

function Outline({ rings }: { rings: SavedArea["rings"] }) {
  const x = rings[0].map((p) => p[0]),
    y = rings[0].map((p) => p[1]);
  const w = Math.min(...x),
    n = Math.max(...y);
  const ratio = Math.cos((n * Math.PI) / 180);
  const width = (Math.max(...x) - w) * ratio,
    height = n - Math.min(...y);
  const scale = Math.min(196 / width, 90 / height);
  return (
    <svg
      viewBox="0 0 240 120"
      aria-hidden
      className="w-full bg-[#122520]"
      style={{ backgroundImage: "radial-gradient(#41615a 1px, transparent 1px)", backgroundSize: "14px 14px" }}
    >
      <path
        d={rings
          .map(
            (r) =>
              "M" +
              r
                .map(([a, b]) =>
                  [120 + ((a - w) * ratio - width / 2) * scale, 60 + (n - b - height / 2) * scale].join(","),
                )
                .join("L") +
              "Z",
          )
          .join(" ")}
        fillRule="evenodd"
        fill="#ceff552f"
        stroke="#d0ff64"
        strokeWidth="1.8"
      />
    </svg>
  );
}
type Props = {
  locale: Locale;
  parcel: GeoJSON.Polygon | null;
  onOpen: (record: SavedArea) => void;
  busy: boolean;
};
export function AreaDashboard({ locale, parcel, onOpen, busy }: Props) {
  const tr = (words: Text) => translate(locale, words);
  const [nav,setNav] = useState<HTMLElement | null>(null);
  useEffect(()=>{
    const frame=requestAnimationFrame(()=>setNav(document.getElementById("areas-nav")));
    return ()=>cancelAnimationFrame(frame);
  },[]);
  const dialog = useRef<HTMLDialogElement>(null);
  const [records, setRecords] = useState<SavedArea[]>([]);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState(false);
  const [query, setQuery] = useState("");
  const [name, setName] = useState("");
  const [editing, setEditing] = useState<SavedArea>();
  const [reverse, setReverse] = useState(false);
  const title = tr(["Minhas áreas", "My areas", "Mis áreas"]);
  const save = tr(["Salvar área", "Save area", "Guardar área"]);
  const url = "/api/billing/" + locale + "/areas";
  const refresh = useCallback(
    async (body?: object) => {
      setPending(true);
      setError(false);
      try {
        if (body) {
          const res = await fetch(url, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(body),
          });
          if (!res.ok) throw Error();
          setName("");
          setEditing(undefined);
          setQuery("");
        }
        const res = await fetch(url, { cache: "no-store" });
        if (!res.ok) throw Error();
        const rows = await res.json();
        if (!Array.isArray(rows)) throw Error();
        setRecords(rows);
      } catch {
        setError(true);
      } finally {
        setPending(false);
      }
    },
    [url],
  );
  const open = useCallback(() => {
    setQuery("");
    setName("");
    setEditing(undefined);
    dialog.current?.showModal();
    void refresh();
  }, [refresh]);
  useEffect(() => {
    if (location.hash !== "#areas") return;
    const frame = requestAnimationFrame(() => {
      history.replaceState(null, "", location.pathname);
      open();
    });
    return () => cancelAnimationFrame(frame);
  }, [open]);
  const items = useMemo(() => records.map((r) => ({ ...r, ...metrics(r.rings) })), [records]);
  const filtered = items.filter((r) => r.name.toLowerCase().includes(query.toLowerCase().trim()));
  if (reverse) filtered.sort((a, b) => b.area - a.area);
  const number = (v: number) => v.toLocaleString(tags[locale], { maximumFractionDigits: 2 });
  const size = (v: number) => (v >= 10000 ? number(v / 10000) + " ha" : number(v) + " m²");
  const field = "min-h-11 min-w-0 rounded-xl border border-[#98afa5] bg-white px-3 text-base";
  return (
    <>
      {nav && createPortal(
        <Button disabled={busy} onClick={open} className="gap-1 rounded-xl border px-2 text-xs sm:px-3 sm:text-sm">
          <FolderOpen size={15} />
          {title}
        </Button>,nav)}
        {parcel && (
          <Button
            disabled={busy}
            onClick={open}
            className="my-2 w-full gap-1 rounded-xl bg-primary text-xs text-white hover:bg-foreground"
          >
            <BookmarkPlus size={15} />
            {save}
          </Button>
        )}
      <dialog
        ref={dialog}
        aria-label={title}
        className="m-auto h-[86dvh] w-[94vw] max-w-4xl overflow-y-auto rounded-3xl bg-[#f5f8f6] text-foreground shadow-2xl backdrop:bg-black/60"
      >
        <div className="sticky top-0 z-10 flex items-center justify-between border-b bg-white px-5 py-3">
          <h2 className="text-xl font-semibold tracking-tight">{title}</h2>
          <Button aria-label={tr(["Fechar", "Close", "Cerrar"])} onClick={() => dialog.current?.close()}>
            <X />
          </Button>
        </div>
        <div className="space-y-5 p-4 sm:p-7">
          {(parcel || editing) && (
            <form
              className="flex flex-wrap gap-2"
              onSubmit={(e) => {
                e.preventDefault();
                if (!name.trim() || pending) return;
                void refresh(
                  editing
                    ? { action: "rename", id: editing.id, name }
                    : { action: "create", name, rings: parcel!.coordinates.map((r) => r.slice(0, -1)) },
                );
              }}
            >
              <input
                required
                maxLength={80}
                aria-label={tr(["Nome da área", "Area name", "Nombre del área"])}
                placeholder={tr(["Ex. Pasto norte", "e.g. North pasture", "Ej. Pasto norte"])}
                className={field + " flex-1 basis-40"}
                value={name}
                onChange={(e) => setName(e.target.value)}
              />
              <Button
                disabled={pending || !name.trim()}
                className="rounded-xl bg-primary px-4 text-white hover:bg-foreground disabled:opacity-50"
              >
                {editing ? tr(["Renomear", "Rename", "Renombrar"]) : save}
              </Button>
              {editing && (
                <Button
                  type="button"
                  onClick={() => {
                    setEditing(undefined);
                    setName("");
                  }}
                >
                  {tr(["Cancelar", "Cancel", "Cancelar"])}
                </Button>
              )}
            </form>
          )}
          {error && (
            <p role="alert">
              {tr([
                "Não foi possível concluir. Verifique a conexão e o limite de 100 áreas.",
                "Could not complete this action. Check the connection and 100-area limit.",
                "No se pudo completar. Revisa la conexión y el límite de 100 áreas.",
              ])}{" "}
              <button className="underline" onClick={() => refresh()}>
                {tr(["Recarregar", "Reload", "Recargar"])}
              </button>
            </p>
          )}
          {pending && <p role="status">{tr(["Carregando…", "Loading…", "Cargando…"])}</p>}
          {!items.length && !pending && !error && (
            <div className="mx-auto max-w-sm py-16 text-center">
              <FolderOpen size={44} className="mx-auto mb-4 text-primary" />
              <h3 className="text-xl font-semibold">
                {tr(["Salve sua primeira área", "Save your first area", "Guarda tu primera área"])}
              </h3>
              <p className="mt-3 text-muted-foreground">
                {parcel
                  ? tr(["Dê um nome ao contorno acima.", "Name your outline above.", "Nombra el contorno arriba."])
                  : tr([
                      "Desenhe uma área no mapa e escolha Salvar área.",
                      "Draw an area on the map and choose Save area.",
                      "Dibuja un área en el mapa y elige Guardar área.",
                    ])}
              </p>
            </div>
          )}
          {!!items.length && (
            <>
              <div className="flex flex-wrap items-center gap-3">
                <span className="mr-auto text-sm font-semibold">
                  {items.length} · {size(items.reduce((sum, r) => sum + r.area, 0))}{" "}
                  {tr(["somados", "combined", "en total"])}
                </span>
                <label className="flex min-w-0 items-center gap-2">
                  <Search size={16} />
                  <input
                    className={field + " w-40"}
                    aria-label={tr(["Buscar áreas", "Search areas", "Buscar áreas"])}
                    placeholder={tr(["Buscar áreas", "Search areas", "Buscar áreas"])}
                    value={query}
                    onChange={(e) => setQuery(e.target.value)}
                  />
                </label>
                <button className="text-sm underline" onClick={() => setReverse(!reverse)}>
                  {reverse
                    ? tr(["Maior área", "Largest first", "Mayor área"])
                    : tr(["Recentes", "Recent first", "Recientes"])}
                </button>
              </div>
              {!filtered.length && (
                <p>{tr(["Nenhuma área encontrada.", "No matching areas.", "No hay resultados."])}</p>
              )}
              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                {filtered.map((row) => (
                  <article key={row.id} className="overflow-hidden rounded-2xl border bg-white">
                    <button
                      disabled={pending}
                      className="block w-full text-left hover:bg-secondary/30"
                      onClick={() => {
                        if (
                          parcel &&
                          !confirm(
                            tr([
                              "Substituir o desenho atual? Salve primeiro se quiser mantê-lo.",
                              "Replace the current drawing? Save it first to keep it.",
                              "¿Reemplazar el dibujo actual? Guárdalo antes para conservarlo.",
                            ]),
                          )
                        )
                          return;
                        onOpen(row);
                        dialog.current?.close();
                      }}
                    >
                      <Outline rings={row.rings} />
                      <span className="flex items-center justify-between break-all px-4 pt-3 font-semibold">
                        {row.name}
                        <ArrowUpRight className="shrink-0" size={17} />
                      </span>
                      <span className="block px-4 pb-3 text-sm">
                        {size(row.area)} · {number(row.perimeter)} m
                      </span>
                    </button>
                    <div className="flex items-center border-t px-2">
                      <time className="mr-auto pl-2 text-xs text-muted-foreground">
                        {new Date(row.updated).toLocaleDateString(tags[locale])}
                      </time>
                      <Button
                        disabled={pending}
                        aria-label={tr(["Renomear", "Rename", "Renombrar"]) + " " + row.name}
                        onClick={() => {
                          setEditing(row);
                          setName(row.name);
                          dialog.current?.scrollTo(0, 0);
                        }}
                      >
                        <PenLine size={16} />
                      </Button>
                      <Button
                        disabled={pending}
                        aria-label={tr(["Excluir", "Delete", "Eliminar"]) + " " + row.name}
                        onClick={() => {
                          if (confirm(tr(["Excluir esta área?", "Delete this area?", "¿Eliminar esta área?"])))
                            void refresh({ action: "delete", id: row.id });
                        }}
                      >
                        <Trash2 size={16} />
                      </Button>
                    </div>
                  </article>
                ))}
              </div>
            </>
          )}
        </div>
      </dialog>
    </>
  );
}
