"use client";

import { useEffect, useRef, useState } from "react";
import { Check, ChevronDown } from "lucide-react";
import { locales, names, tags, type Locale } from "@/i18n/locales";
import { Button } from "./ui/button";

export function MapLanguage({locale,label}:{locale:Locale;label:string}) {
  const [open,setOpen] = useState(false);
  const nav = useRef<HTMLElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  useEffect(()=>{
    if (!open) return;
    function outside(event:PointerEvent) {
      if (!nav.current?.contains(event.target as Node)) setOpen(false);
    }
    document.addEventListener("pointerdown",outside);
    return ()=>document.removeEventListener("pointerdown",outside);
  },[open]);
  return <nav ref={nav} aria-label={label} className="relative z-30"
    onBlur={event=>{if(!event.currentTarget.contains(event.relatedTarget)) setOpen(false);}}
    onKeyDown={event=>{if(event.key==="Escape"){setOpen(false);trigger.current?.focus();}}}>
    <Button ref={trigger} aria-expanded={open} aria-controls="map-languages" className="gap-1 rounded-xl border px-2"
      onClick={()=>setOpen(!open)}>
      {locale.slice(0,2).toUpperCase()}<ChevronDown size={15}/>
    </Button>
    <div id="map-languages" hidden={!open} className="absolute right-0 top-full mt-2 min-w-40 rounded-xl border bg-white p-1 shadow-lg">
      {locales.map(key=><a key={key} lang={tags[key]} aria-current={key===locale?"page":undefined}
        className="flex min-h-11 items-center justify-between rounded-lg px-3 text-sm hover:bg-muted aria-current:bg-secondary"
        href={`/${key}/app/`}>{names[key]}{key===locale && <Check size={16}/>}</a>)}
    </div>
  </nav>;
}
