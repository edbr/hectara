import type { Map as MapLibreMap, LayerSpecification } from "maplibre-gl";

export function roadLayerIds(layers: LayerSpecification[]) {
  return layers.filter(layer => {
    if (layer.type !== "line" && layer.type !== "symbol") return false;
    const sourceLayer = layer["source-layer"] ?? "";
    if (/rail|ferry|transit|runway|aerialway/i.test(layer.id)) return false;
    return /^(road|road_label|road_exit|transportation|transportation_name)$/.test(sourceLayer) ||
      /^(road|road labels|path|path minor|tunnel)$/i.test(layer.id);
  }).map(layer => layer.id);
}

// Only manage extra labels that the imagery style hides by default.
export function hybridLayerIds(layers: LayerSpecification[]) {
  const ids = new Set(roadLayerIds(layers));
  for (const layer of layers) {
    if (layer.type === "symbol" && layer.layout?.visibility === "none" &&
        /^(place|poi|water_name|housenumber)$/.test(layer["source-layer"] ?? "")) {
      ids.add(layer.id);
    }
  }
  return [...ids];
}

export function showRoads(map: MapLibreMap, ids: string[], visible: boolean) {
  for (const id of ids) {
    map.setLayoutProperty(id, "visibility", visible ? "visible" : "none");
  }
}

// Reuse the configured street style's footprint data when the imagery style
// only provides roads. Keep these contextual outlines separate from parcels.
export function buildingSource(style: import("maplibre-gl").StyleSpecification) {
  for (const layer of style.layers) {
    if (layer.type !== "fill" && layer.type !== "fill-extrusion") continue;
    const name = layer["source-layer"];
    const source = style.sources[layer.source];
    if (name && /^buildings?$/i.test(name) && source?.type === "vector") {
      return { name, source, id: layer.source };
    }
  }
}

export function installFootprints(map: MapLibreMap, streets: ReturnType<typeof buildingSource>, imagery: boolean) {
  const current = buildingSource(map.getStyle());
  const buildings = current ?? streets;
  if (!buildings) return [];
  const source = current?.id ?? "boundary-buildings";
  if (!current) map.addSource(source, buildings.source);
  const ids = [];
  for (const halo of [true, false]) {
    const id = "boundary-footprints-" + (halo ? "halo" : "edge");
    map.addLayer({
      id, type: "line", source, "source-layer": buildings.name, minzoom: 17,
      layout: { "line-join": "round", visibility: imagery ? "none" : "visible" },
      paint: {
        "line-color": halo ? "#132e29" : "#fff9dc",
        "line-width": ["interpolate",["linear"],["zoom"],17,halo?1.4:0.65,20,halo?3:1.35],
        "line-opacity": imagery ? (halo?0.55:0.88) : (halo?0.55:0.45),
      },
    });
    ids.push(id);
  }
  return ids;
}
