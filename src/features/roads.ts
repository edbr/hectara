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
