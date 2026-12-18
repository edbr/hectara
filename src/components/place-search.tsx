"use client";

import { Search, X, MapPin } from "lucide-react";
import { useEffect, useId, useRef, useState } from "react";
import type { Map as MapLibreMap } from "maplibre-gl";
import { messages, type Locale } from "@/i18n/locales";
import { coordinates, searchKey, searchPlaces, type Place } from "@/features/search/places";
import { Button } from "./ui/button";

type Props = {
  locale: Locale;
  initialName?:string;
  map?: React.RefObject<MapLibreMap | null>;
  onSelect: (place: Place | null) => void;
};

export function PlaceSearch({ locale, map, onSelect, initialName }: Props) {
  const t = messages[locale];
  const id = useId();
  const input = useRef<HTMLInputElement>(null);
  const [text, setText] = useState(initialName ?? "");
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(-1);
  const [results, setResults] = useState<Place[]>([]);
  const [message, setMessage] = useState("");
  const [retry, setRetry] = useState(0);
  const query = text.trim();

  useEffect(() => {
    if (!open) return;
    const query = text.trim();
    const controller = new AbortController();
    const timer = window.setTimeout(async () => {
      const local = coordinates(query);
      if (local === "invalid") return setMessage(t.invalidCoords);
      if (local) {
        setResults([local]);
        setMessage("");
        return;
      }
      if (/^[+-][0-9.,; +\-]*$/.test(query)) return setMessage(t.searchTip);
      if (!searchKey) return setMessage(t.coordsOnly);
      if (query.length < 3) return setMessage(t.searchTip);
      const instance = map?.current;
      const near = instance && instance.getZoom() >= 10 ? instance.getCenter().wrap().toArray() : undefined;
      const timeout = window.setTimeout(() => controller.abort("timeout"), 10000);
      try {
        const places = await searchPlaces(query, locale, controller.signal, near);
        if (!controller.signal.aborted) {
          setResults(places);
          setMessage(places.length ? "" : t.noPlaces);
        }
      } catch {
        if (!controller.signal.aborted || controller.signal.reason === "timeout") setMessage(t.searchFailed);
      } finally {
        window.clearTimeout(timeout);
      }
    }, query.length >= 3 && !coordinates(query) ? 400 : 0);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [text, open, retry, locale, map, t]);

  function update(value: string) {
    if (open && value === text) return;
    setText(value);
    setResults([]);
    setActive(-1);
    setMessage(value.trim().length >= 3 ? t.searching : t.searchTip);
    setOpen(true);
  }

  function choose(place: Place) {
    setText(place.name);
    setOpen(false);
    setActive(-1);
    input.current?.blur();
    onSelect(place);
  }

  function highlight(index: number) {
    setActive(index);
    document.getElementById(id + index)?.scrollIntoView({ block: "nearest" });
  }

  return (
    <div className="min-w-0 max-w-md flex-1 text-left"
      onBlur={e => { if (!e.currentTarget.contains(e.relatedTarget)) setOpen(false); }}>
      <div className="flex items-center rounded-xl border bg-white pl-3 shadow focus-within:ring-2 focus-within:ring-primary">
        <Search size={18} className="shrink-0 text-muted-foreground" aria-hidden />
        <input ref={input} role="combobox" aria-label={t.search} placeholder={t.search}
          aria-expanded={open} aria-controls={open ? id : undefined} aria-autocomplete="list"
          aria-activedescendant={open && active >= 0 ? id + active : undefined}
          autoComplete="off" enterKeyHint="search" maxLength={180}
          className="h-11 min-w-0 flex-1 rounded-xl px-2 outline-none placeholder:text-muted-foreground"
          value={text} onFocus={() => update(text)} onClick={() => { if (!open) update(text); }}
          onChange={e => { update(e.target.value); onSelect(null); }}
          onKeyDown={e => {
            if (e.nativeEvent.isComposing) return;
            if (e.key === "Escape") { setOpen(false); input.current?.blur(); }
            if (e.key === "Enter") {
              e.preventDefault();
              const place = results[Math.max(active, 0)];
              if (place) choose(place);
              else if (message === t.searchFailed) { setMessage(t.searching); setRetry(n => n + 1); }
            }
            if (results.length && (e.key === "ArrowDown" || e.key === "ArrowUp")) {
              e.preventDefault();
              highlight(e.key === "ArrowDown" ? (active + 1) % results.length : active <= 0 ? results.length - 1 : active - 1);
            }
          }} />
        {text && <Button aria-label={t.clearSearch} onClick={() => {
          input.current?.focus();
          update("");
          onSelect(null);
        }}><X size={18} /></Button>}
      </div>
      {open && <div className="absolute inset-x-0 top-full mt-1 max-w-md max-h-[min(32dvh,20rem)] overflow-y-auto overscroll-contain rounded-xl border bg-white shadow-lg">
        {message && <p aria-live="polite" className="p-3 text-sm text-muted-foreground">{message}</p>}
        <ul id={id} role="listbox" aria-label={t.search}>
          {results.map((place,i) => (
            <li key={i} role="option" aria-selected={active === i} id={id + i}
              onMouseDown={e => e.preventDefault()} onClick={() => choose(place)}
              className="flex min-h-11 cursor-pointer items-center gap-2 border-b px-3 py-2 text-sm hover:bg-muted aria-selected:bg-secondary">
              <MapPin size={16} aria-hidden className="shrink-0" />
              <span>{place.name}</span>
            </li>
          ))}
        </ul>
        {searchKey && !coordinates(query) && <p className="px-3 py-1 text-xs text-muted-foreground">© MapTiler · OpenStreetMap</p>}
      </div>}
    </div>
  );
}
