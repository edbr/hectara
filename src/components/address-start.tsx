"use client";

import { ArrowRight } from "lucide-react";
import { messages, type Locale } from "@/i18n/locales";
import { PlaceSearch } from "./place-search";

export function AddressStart({locale,plansLabel}: {locale:Locale;plansLabel:string}) {
  const t = messages[locale];
  const href = "/"+locale+"/app/";
  return <div className="w-full max-w-md text-left">
    <p className="mb-2 text-sm font-medium">{t.findProperty}</p>
    <div className="relative z-10 rounded-xl ring-2 ring-primary">
      <PlaceSearch locale={locale} onSelect={place=>{
        if (!place) return;
        try {
          sessionStorage.setItem("hectara.destination",JSON.stringify(place));
          window.location.assign(new URL(href,window.location.origin));
        } catch {
          window.location.assign(new URL(href+"#"+place.center[1]+","+place.center[0],window.location.origin));
        }
      }}/>
    </div>
    <div className="mt-5 flex flex-wrap items-center gap-x-4 gap-y-2">
    <a href={`/${locale}/plans/`} className="inline-flex min-h-12 items-center gap-2 rounded-xl bg-accent px-4 font-semibold text-foreground hover:bg-secondary">{plansLabel}<ArrowRight size={17}/></a>
    <a href={href} onClick={()=>{
      try { sessionStorage.removeItem("hectara.view"); } catch { /* No stored view. */ }
    }} className="inline-flex min-h-11 items-center rounded-lg text-sm font-medium text-primary underline underline-offset-4 hover:bg-secondary">
      {t.browseBrazil}
    </a>
    </div>
  </div>;
}
