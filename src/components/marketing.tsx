import { selection } from "@/features/measurement/selection";
import Image from "next/image";
import { ArrowDownRight, Layers3, MapPinned, Calculator, ScanLine } from "lucide-react";
import { messages, type Locale } from "@/i18n/locales";
import { Preferences } from "./preferences";
import { Account } from "./account";
import { AddressStart } from "./address-start";
import { Plans } from "./plans";

const copy = {
  "pt-br":{
    map:"Abrir mapa", plans:"Ver planos", label:"Mapas e medições para o Brasil",
    title:"Meça seu terreno.", accent:"Planeje a obra.",
    intro:"Encontre o endereço, trace os limites e descubra quanto material comprar antes de pedir um orçamento.",
    example:"Exemplo de medição", area:"Área", perimeter:"Perímetro", image:"Ilustração aérea de uma propriedade rural com o terreno demarcado",
    heading:"Do primeiro traço à lista de materiais",
    features:[
      ["Meça no mapa ou a pé","Marque os cantos do terreno ou percorra o contorno com GPS. Desconte a casa e a piscina para calcular só a área que vai receber material."],
      ["Conheça o terreno","Compare imagens de satélite com mapas de declividade, vegetação e hidrografia. Consulte lotes onde houver cobertura cadastral."],
      ["Compre na medida","Para cobrir 100 m² com 5 cm de brita, você precisa de 5 m³. Ajuste a espessura e a capacidade do caminhão para estimar as viagens."],
    ],
    note:"As medições são aproximadas. A cobertura varia por região. Para confirmar limites, consulte o levantamento do imóvel.",
  },
  en:{
    map:"Open map",plans:"View plans",label:"Maps and measurements for Brazil",
    title:"Measure your land.",accent:"Plan your project.",
    intro:"Find an address, trace the boundary and estimate how much material to buy before you ask for a quote.",
    example:"Example measurement",area:"Area",perimeter:"Perimeter",image:"Illustrated aerial view of a rural property with a measured outline",
    heading:"From an outline to a materials list",
    features:[
      ["Measure on the map or on foot","Mark corners or walk the boundary with GPS. Cut out the house and pool to measure just the ground you need to cover."],
      ["Understand the terrain","Compare satellite imagery with slope, vegetation and waterway maps. Check parcel lines where local records are available."],
      ["Estimate what to order","Covering 100 m² with 5 cm of gravel takes 5 m³. Adjust depth and truck capacity to estimate deliveries."],
    ],
    note:"Measurements are approximate. Coverage varies by region. Check a property survey to confirm boundaries.",
  },
  es:{
    map:"Abrir mapa",plans:"Ver planes",label:"Mapas y mediciones para Brasil",
    title:"Mide tu terreno.",accent:"Planifica tu obra.",
    intro:"Busca una dirección, traza los límites y calcula cuánto material comprar antes de pedir un presupuesto.",
    example:"Ejemplo de medición",area:"Área",perimeter:"Perímetro",image:"Ilustración aérea de una propiedad rural con el terreno delimitado",
    heading:"Del trazado a la lista de materiales",
    features:[
      ["Mide en el mapa o a pie","Marca las esquinas o recorre el contorno con GPS. Excluye la casa y la piscina para medir solo la zona que vas a cubrir."],
      ["Conoce el terreno","Compara imágenes satelitales con mapas de pendiente, vegetación e hidrografía. Consulta parcelas donde haya datos catastrales."],
      ["Calcula cuánto comprar","Para cubrir 100 m² con 5 cm de grava necesitas 5 m³. Ajusta el espesor y la capacidad del camión para estimar los viajes."],
    ],
    note:"Las mediciones son aproximadas. La cobertura varía por región. Consulta el levantamiento del inmueble para confirmar los límites.",
  },
};
const points = [[45,116],[218,43],[261,138],[332,172],[266,267],[110,294]];
const icons = [MapPinned,Layers3,Calculator];

export function Marketing({locale}:{locale:Locale}) {
  const t = copy[locale];
  const decimal = locale==="en" ? "." : ",";
  const map = `/${locale}/app/`;
  return <div className="bg-[#f8faf5] text-[#163c34]">
    <header className="border-b border-[#d8e1d9]">
      <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-2 px-4 py-4 sm:px-8 lg:px-12">
        <a href={map} className="flex items-center gap-2 text-xl font-bold tracking-tight sm:text-2xl">
          <Image src="/icon.svg" width={40} height={40} alt="" unoptimized/>Hectara
        </a>
        <nav className="ml-auto hidden items-center gap-6 pr-6 text-sm font-medium md:flex">
          <a href={map}>{t.map}</a><a href="#plans">{t.plans}</a>
        </nav>
        <Account locale={locale}/>
      </div>
    </header>
    <main>
      <section className="mx-auto grid max-w-7xl items-center gap-9 px-5 py-10 sm:px-8 md:grid-cols-2 md:py-16 lg:gap-14 lg:px-12 lg:py-20">
        <div>
          <p className="mb-5 flex items-center gap-2 text-xs font-semibold uppercase tracking-[.12em]"><span className="size-2 rounded-full bg-route"/>{t.label}</p>
          <h1 className="text-[clamp(2.4rem,4.65vw,4.1rem)] font-semibold leading-[1.05] tracking-[-.055em]">
            {t.title} <span className="block text-[#467562]">{t.accent}</span>
          </h1>
          <p className="mb-7 mt-5 max-w-md text-lg leading-7 text-muted-foreground">{t.intro}</p>
          <AddressStart locale={locale} plansLabel={t.plans}/>
        </div>
        <figure className="relative isolate mx-auto aspect-square w-full max-w-xl overflow-hidden rounded-[1.75rem] bg-secondary">
          <Image src="/fazenda.webp" alt={t.image} fill priority unoptimized className="object-cover"/>
          <svg aria-hidden viewBox="0 0 400 400" className="absolute inset-0">
            <polygon points={points.map(p=>p.join(",")).join(" ")} fill={selection.fill} fillOpacity={selection.opacity} stroke={selection.stroke} strokeWidth="2.5"/>
            {points.map(([x,y])=><circle key={x} cx={x} cy={y} r="4.4" fill={selection.handle} stroke={selection.rim} strokeWidth="2"/>)}
          </svg>
          <figcaption className="absolute inset-x-4 bottom-4 flex items-center justify-between gap-2 rounded-2xl bg-[#12382fed] p-4 text-white sm:inset-x-6 sm:bottom-6">
            <div><span className="block text-xs text-secondary">{t.area}</span><b className="text-xl text-accent">1{decimal}28 ha</b></div>
            <div><span className="block text-xs text-secondary">{t.perimeter}</span><b className="text-xl">456 m</b></div>
            <div className="flex max-w-24 items-center gap-2 text-[11px] leading-tight"><ScanLine className="shrink-0" size={20}/>{t.example}</div>
          </figcaption>
        </figure>
      </section>
      <section className="border-t bg-white">
        <div className="mx-auto max-w-7xl px-5 py-14 sm:px-8 lg:px-12 lg:py-20">
          <h2 className="max-w-2xl text-3xl font-semibold tracking-tight md:text-4xl">{t.heading}</h2>
          <div className="mt-9 grid gap-8 md:grid-cols-3">
            {t.features.map(([title,body],i)=>{
              const Icon = icons[i];
              return <article key={title}>
                <span className="inline-flex rounded-xl bg-[#e7f2df] p-3"><Icon size={24}/></span>
                <h3 className="mb-2 mt-4 text-xl font-semibold">{title}</h3>
                <p className="leading-7 text-muted-foreground">{body}</p>
              </article>;
            })}
          </div>
          <a href="#plans" className="mt-8 inline-flex items-center gap-2 border-b-2 border-route py-2 font-semibold">{t.plans}<ArrowDownRight size={18}/></a>
        </div>
      </section>
      <Plans locale={locale}/>
    </main>
    <footer className="mx-auto flex max-w-7xl flex-col items-center justify-between gap-4 px-5 py-8 md:flex-row md:px-12">
      <p className="max-w-md text-sm text-muted-foreground">{t.note}</p>
      <Preferences locale={locale} language={messages[locale].language} error={messages[locale].storage}/>
    </footer>
  </div>;
}
