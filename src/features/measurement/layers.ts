import { selection } from "./selection";
import type { Map as MapLibreMap } from "maplibre-gl";
import { midpoint, type Vertex } from "./model";

export const sourceId = "hectara-measurement";

export function geometry(vertices: Vertex[], labels: string[], close = false, holes: Vertex[][] = [], selecting = close, closedLine = false): GeoJSON.FeatureCollection {
  const features: GeoJSON.Feature[] = vertices.map(({ id, coordinate }, i) => ({
    type: "Feature", id, properties: { kind: selecting ? "handle" : "vertex", text: String(i + 1) },
    geometry: { type: "Point", coordinates: coordinate },
  }));
  if (vertices.length > 1) {
    const coordinates = vertices.map(v => [...v.coordinate]);
    // Draw across the nearer edge of the world at the antimeridian.
    for (let i = 1; i < coordinates.length; i++) {
      coordinates[i][0] += 360 * Math.round((coordinates[i - 1][0] - coordinates[i][0]) / 360);
    }
    if (close && coordinates.length >= 3) {
      coordinates.push(coordinates[0]);
      const rings = holes.filter(h => h.length >= 3).map(h => [...h,h[0]].map(v => v.coordinate));
      features.push({type:"Feature", properties:{}, geometry:{type:"Polygon",coordinates:[coordinates,...rings]}});
      for (const ring of rings) features.push({type:"Feature",properties:{},geometry:{type:"LineString",coordinates:ring}});
    }
    if (closedLine && !close && coordinates.length>=3) coordinates.push(coordinates[0]);
    features.push({ type: "Feature", properties: {}, geometry: { type: "LineString", coordinates } });
    labels.forEach((text, i) => {
      const center = midpoint(vertices[i].coordinate, vertices[(i + 1) % vertices.length].coordinate);
      if (center) features.push({
        type: "Feature", properties: { kind: selecting ? "side" : "segment", text },
        geometry: { type: "Point", coordinates: center },
      });
    });
  }
  return { type: "FeatureCollection", features };
}

export function installLayers(map: MapLibreMap, data: GeoJSON.FeatureCollection) {
  const source = sourceId;
  map.addSource(source, { type: "geojson", data, maxzoom:22, tolerance:0 });
  map.addLayer({
    id: "hectara-area", type: "fill", source, filter: ["==", "$type", "Polygon"],
    paint: { "fill-color": selection.fill, "fill-opacity": ["interpolate",["linear"],["zoom"],16,selection.opacity,20,0.12] },
  });
  for (const [id, width, color, opacity] of [
    ["outline", 5, selection.handle, 0.4],
    ["line", 3, selection.stroke, 1],
  ] as const) {
    map.addLayer({
      id: "hectara-" + id, type: "line", source, filter: ["==", "$type", "LineString"],
      layout: { "line-join":"round", "line-cap":"round" },
      paint: {
        "line-color": color,
        "line-opacity": opacity,
        "line-width": width,
      },
    });
  }
  map.addLayer({
    id: "hectara-points", type: "circle", source, filter: ["==", "kind", "vertex"],
    paint: { "circle-color": selection.handle, "circle-radius": 12, "circle-stroke-color": "#fff", "circle-stroke-width": 2 },
  });
  map.addLayer({
    id:"hectara-handles",type:"circle",source,filter:["==","kind","handle"],
    paint:{"circle-color":selection.handle,"circle-radius":5.5,"circle-stroke-color":selection.rim,"circle-stroke-width":2.5},
  });
  for (const kind of ["segment", "side", "vertex"]) {
    const vertex = kind === "vertex";
    map.addLayer({
      id: "hectara-" + kind, type: "symbol", source, minzoom:kind==="side"?17:0, filter: ["==", "kind", kind],
      layout: {
        "text-field": ["get", "text"], "text-size": 13, "text-padding": 9,
        "text-allow-overlap": vertex, "text-offset": vertex ? [0, 0] : [0, -1.1],
      },
      paint: {
        "text-color": vertex ? "#fff" : "#18312b",
        "text-halo-color": "#fff", "text-halo-width": vertex ? 0 : 2,
      },
    });
  }
}

// Destination points on the same sphere used for distance measurements.
export function circleGeometry(vertices:Vertex[], radius:number) {
  const collection = geometry(vertices,[],false,[],true);
  if (vertices.length!==2 || !radius) return collection;
  const rad = Math.PI/180;
  const [lon,lat] = vertices[0].coordinate;
  const a = lat*rad, d = radius/6371008.8;
  const ring = Array.from({length:128},(_,i)=>{
    const bearing = i*Math.PI/64;
    const b = Math.asin(Math.sin(a)*Math.cos(d)+Math.cos(a)*Math.sin(d)*Math.cos(bearing));
    const delta = Math.atan2(Math.sin(bearing)*Math.sin(d)*Math.cos(a),Math.cos(d)-Math.sin(a)*Math.sin(b));
    return [lon+delta/rad,b/rad];
  });
  ring.push(ring[0]);
  collection.features.push({type:"Feature",properties:{},geometry:{type:"Polygon",coordinates:[ring]}},
    {type:"Feature",properties:{},geometry:{type:"LineString",coordinates:ring}});
  return collection;
}
