import type { Map as MapLibreMap } from "maplibre-gl";

export const archiveLayers = {
  states: { min: 0, max: 6, until: 10, color: "#eaad52", credit: "IBGE 2024" },
  municipalities: { min: 6, max: 10, until: 17, color: "#fff5ce", credit: "IBGE 2024" },
  car: { min: 10, max: 12, until: 24, color: "#f4a1ff", credit: "SFB · SICAR 07/2026" },
  saopaulo: { min: 14, max: 16, until: 24, color: "#caff56", credit: "GeoSampa · SP" },
} as const;
export type Archive = keyof typeof archiveLayers;
export type Overlay = Archive | "sigef" | "rio";
export const colors = { sigef: "#56e6ff", rio: "#caff56" };

export function archiveURL(key: Archive, origin: string) {
  const base = process.env.NEXT_PUBLIC_TILES_BASE_URL?.trim().replace(/\/+$/, "");
  const override = key === "car" ? process.env.NEXT_PUBLIC_CAR_PMTILES_URL :
    key === "saopaulo" ? process.env.NEXT_PUBLIC_SAOPAULO_PMTILES_URL : undefined;
  return new URL(override?.trim() || (base || "/tiles") + "/" + key + ".pmtiles", origin).href;
}

export function installArchive(map: MapLibreMap, key: Archive) {
  const source = "boundary-" + key;
  const spec = archiveLayers[key];
  const url = archiveURL(key, location.origin);
  const urban = key === "saopaulo";
  map.addSource(source, {
    type: "vector", tiles: ["pmtiles://" + url + "/{z}/{x}/{y}"],
    minzoom: spec.min, maxzoom: spec.max, attribution: spec.credit,
    bounds: urban ? [-46.85,-24.02,-46.35,-23.33] : [-74.1,-34,-28.7,5.5],
  });
  const shared = {source, "source-layer":key, minzoom:spec.min, maxzoom:spec.until};
  const before = "hectara-outline";
  const ids = [source + "-halo", source + "-edge"];
  const width = key === "municipalities" ? 1.25 : 2;
  for (const [index,id] of ids.entries()) {
    map.addLayer({
      ...shared, id, type:"line",
      paint: {
        "line-color": index ? spec.color : "#173b3a",
        "line-width": index ? width : width + 2,
        "line-opacity": index ? 0.95 : 0.78,
        ...(key === "car" ? {"line-dasharray":[3,2]} : {}),
      },
    }, before);
  }
  if (urban) {
    const id = source + "-labels";
    ids.push(id);
    map.addLayer({
      ...shared, id, type:"symbol", minzoom:17,
      layout: { "text-field":["get","lot"], "text-size":12 },
      paint: { "text-color":"#173b3a", "text-halo-color":"#fff", "text-halo-width":2 },
    }, before);
  }
  const target = map.getSource(source);
  return () => {
    if (!map.style || map.getSource(source) !== target) return;
    for (const id of ids) map.removeLayer(id);
    map.removeSource(source);
  };
}

export function cityCoverage(map: MapLibreMap, cities: ("rio" | "saopaulo")[]) {
  const source = "boundary-cities";
  const places = {
    rio: { name:"Rio de Janeiro", center:[-43.18,-22.91] },
    saopaulo: { name:"São Paulo", center:[-46.63,-23.55] },
  };
  map.addSource(source, {type:"geojson", data:{
    type:"FeatureCollection",
    features:cities.map(city => ({
      type:"Feature", properties:{name:places[city].name},
      geometry:{type:"Point", coordinates:places[city].center},
    })),
  }});
  map.addLayer({ id:source, source, type:"circle", maxzoom:14,
    paint:{"circle-radius":6, "circle-color":"#caff56", "circle-stroke-color":"#173b3a","circle-stroke-width":2},
  },"hectara-outline");
  map.addLayer({ id:source+"-text", source, type:"symbol", minzoom:6, maxzoom:14,
    layout:{"text-field":["get","name"],"text-offset":[0,1.4],"text-size":12},
    paint:{"text-halo-color":"#fff","text-halo-width":2,"text-color":"#173b3a"},
  },"hectara-outline");
  const target = map.getSource(source);
  return () => {
    if (!map.style || map.getSource(source) !== target) return;
    map.removeLayer(source+"-text");
    map.removeLayer(source);
    map.removeSource(source);
  };
}
