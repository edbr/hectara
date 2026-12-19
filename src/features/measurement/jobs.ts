import { gravelVolume } from "./gravel";
import type { Locale } from "@/i18n/locales";

export const measures = ["area","distance","marker","circle","roads","similar"] as const;
export const showAutoSelection = false;
export const visibleMeasures = measures.filter(tool => showAutoSelection || (tool !== "roads" && tool !== "similar"));
export const jobs = ["gravel","fill","sand","mulch","sealcoat","lights","pasture","fence","clearing","hydroseed","mowing"] as const;
export type Job = typeof jobs[number];
export type Tool = Job | typeof measures[number];
export type Text = readonly [string,string,string];
export const translate = (locale:Locale, words:Text) => words[locale==="pt-br" ? 0 : locale==="en" ? 1 : 2];
export const names = {
  roads:["Entre vias","Between roads","Entre vías"], similar:["Por semelhança","Similar imagery","Por similitud"],
  distance:["Distância","Distance","Distancia"], area:["Área","Area","Área"],
  marker:["Marcador","Marker","Marcador"], circle:["Círculo","Circle","Círculo"],
  gravel:["Brita","Gravel","Grava"], fill:["Aterro","Fill dirt","Relleno"], sand:["Areia","Sand","Arena"],
  mulch:["Cobertura e terra vegetal","Mulch & topsoil","Mantillo y tierra vegetal"],
  sealcoat:["Selante asfáltico","Sealcoat","Sellador asfáltico"], lights:["Iluminação","Lights","Luces"],
  pasture:["Cerca de pasto","Pasture fence","Cerca de pasto"], fence:["Cerca","Fence line","Cercado"],
  clearing:["Roçada e limpeza","Brush clearing","Desbroce"], hydroseed:["Hidrossemeadura","Hydroseed","Hidrosiembra"],
  mowing:["Corte de grama","Mowing","Corte de césped"],
} as const;
export const isArea = (tool:Tool) => !["distance","marker","circle","lights","pasture","fence"].includes(tool);

const defaults = {
  depth:["Espessura (cm)","Depth (cm)","Espesor (cm)",5],
  extra:["Extra (%)","Extra (%)","Extra (%)",0],
  density:["Densidade (t/m³)","Density (t/m³)","Densidad (t/m³)",1.6],
  capacity:["Caçamba (m³)","Truck (m³)","Camión (m³)",10],
  bag:["Saco (L)","Bag (L)","Bolsa (L)",40],
  coats:["Demãos","Coats","Capas",2],
  coverage:["Por demão (m²/L)","Per coat (m²/L)","Por capa (m²/L)",4],
  spacing:["Espaçamento (m)","Spacing (m)","Separación (m)",3],
  strands:["Fios","Strands","Hilos",4],
  roll:["Rolo (m)","Roll (m)","Rollo (m)",100],
  speed:["Ritmo (ha/h)","Rate (ha/h)","Ritmo (ha/h)",0.5],
  seed:["Semente (g/m²)","Seed (g/m²)","Semilla (g/m²)",25],
  tank:["Tanque (m²)","Tank coverage (m²)","Tanque (m²)",500],
  price:["Preço (R$/m²)","Price (R$/m²)","Precio (R$/m²)",0.5],
} as const;
type Field = keyof typeof defaults;
const bulk = ["depth","extra","density","capacity"] as const;
export const inputs:Record<Job,readonly Field[]> = {
  gravel:bulk,fill:bulk,sand:bulk,mulch:["depth","extra","bag"],sealcoat:["coverage","coats"],
  lights:["spacing"],pasture:["spacing","strands","roll"],fence:["spacing","roll"],
  clearing:["speed"],hydroseed:["seed","tank"],mowing:["price"],
};
export function fieldLabel(key:Field,locale:Locale) {
  const [pt,en,es] = defaults[key];
  return translate(locale,[pt,en,es]);
}
export type Settings = Partial<Record<Field,string>>;
export function fieldValue(job:Job,key:Field,settings:Settings) {
  return settings[key] ?? String(key==="density" && job==="fill" ? 1.4 : defaults[key][3]);
}
type Result = [Text,number,string];
export function estimate(job:Job,size:number,settings:Settings):Result[] {
  if (!(size>0)) return [];
  const values = {} as Record<Field,number>;
  for (const key of inputs[job]) {
    const raw = fieldValue(job,key,settings).trim().replace(",",".");
    const n = Number(raw);
    if (!/^\d+(\.\d+)?$/.test(raw) || !Number.isFinite(n) || (key!=="extra" && n<=0) ||
        (["coats","strands"].includes(key) && !Number.isInteger(n))) return [];
    values[key] = n;
  }
  const {depth,extra,density,capacity,bag,coverage,coats,spacing,strands,roll,speed,seed,tank,price} = values;
  function calculate():Result[] {
    switch (job) {
      case "gravel": case "fill": case "sand": case "mulch": {
        const volume = gravelVolume(size,depth,extra);
        if (volume===null) return [];
        const primary:Result = [["Volume","Volume","Volumen"],volume,"m³"];
        if (job==="mulch") return [primary,[["Sacos","Bags","Bolsas"],Math.ceil(volume*1000/bag),""]];
        return [primary,[["Massa","Mass","Masa"],volume*density,"t"],
          [["Viagens","Truckloads","Viajes"],Math.ceil(volume/capacity),""]];
      }
      case "sealcoat": return [[names.sealcoat,size*coats/coverage,"L"]];
      case "lights": return [[names.lights,Math.ceil(size/spacing)+1,""]];
      case "fence": case "pasture": {
        const wire = size*(strands ?? 1);
        return [[["Postes","Posts","Postes"],Math.ceil(size/spacing)+1,""],
          [["Arame","Wire","Alambre"],wire,"m"],[["Rolos","Rolls","Rollos"],Math.ceil(wire/roll),""]];
      }
      case "clearing": return [[["Tempo","Time","Tiempo"],size/10000/speed,"h"],[names.area,size/10000,"ha"]];
      case "hydroseed": return [[["Semente","Seed","Semilla"],size*seed/1000,"kg"],
        [["Tanques","Tank loads","Tanques"],Math.ceil(size/tank),""]];
      case "mowing": return [[["Por visita","Per visit","Por visita"],size*price,"BRL"]];
    }
  }
  const results = calculate();
  return results.every(([,n])=>Number.isFinite(n)) ? results : [];
}
