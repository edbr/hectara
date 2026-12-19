import { pointToLineDistance } from "@turf/point-to-line-distance";
import { booleanPointInPolygon } from "@turf/boolean-point-in-polygon";
import polygonClipping, { type Geom } from "polygon-clipping";
import type { FeatureCollection, Polygon, Position } from "geojson";
import { national } from "./national";

export type VectorKey = "water" | "protected" | "flood";
export function extent(points: Position[]) {
  const xs = points.map((p) => p[0]),
    ys = points.map((p) => p[1]);
  return [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)];
}
export async function vectors(key: VectorKey, box: number[], signal: AbortSignal) {
  const url =
    "https://geoservicos.ibge.gov.br/geoserver/ows?service=WFS&version=2.0.0&request=GetFeature&typeNames=" +
    national[key].layer +
    "&outputFormat=application/json&srsName=EPSG:4326&count=500&bbox=" +
    box.join(",") +
    ",EPSG:4326";
  const deadline = AbortSignal.any([signal, AbortSignal.timeout(12000)]);
  const response = await fetch(url, { signal: deadline });
  const result = await response.json();
  if (
    !response.ok ||
    result.type !== "FeatureCollection" ||
    result.features.length >= 500 ||
    result.numberMatched > result.features.length ||
    result.exceededTransferLimit ||
    result.properties?.exceededTransferLimit
  )
    throw Error("Incomplete data");
  for (const feature of result.features) {
    const kind = feature.geometry?.type;
    if (!(key === "water" ? ["LineString", "MultiLineString"] : ["Polygon", "MultiPolygon"]).includes(kind))
      throw Error("Unexpected geometry");
  }
  return result as FeatureCollection;
}
function crossing([x, y]: Position, [a, b]: Position, [u, v]: Position, [c, d]: Position) {
  const det = (a - x) * (d - v) - (b - y) * (c - u);
  if (!det) return;
  const t = ((u - x) * (d - v) - (v - y) * (c - u)) / det;
  const s = ((u - x) * (b - y) - (v - y) * (a - x)) / det;
  if (t >= 0 && t <= 1 && s >= 0 && s <= 1) return t;
}

export function clipLine(line: Position[], parcel: Polygon) {
  const parts: Position[][] = [];
  for (let i = 1; i < line.length; i++) {
    const p = line[i - 1],
      q = line[i],
      cuts = [0, 1];
    for (const ring of parcel.coordinates)
      for (let j = 1; j < ring.length; j++) {
        const t = crossing(p, q, ring[j - 1], ring[j]);
        if (t !== undefined) cuts.push(t);
      }
    cuts.sort((a, b) => a - b);
    const at = (t: number) => [p[0] + t * (q[0] - p[0]), p[1] + t * (q[1] - p[1])];
    for (let j = 1; j < cuts.length; j++) {
      const a = cuts[j - 1],
        b = cuts[j];
      if (b > a && booleanPointInPolygon(at((a + b) / 2), parcel)) parts.push([at(a), at(b)]);
    }
  }
  return parts;
}
export function clipped(collection: FeatureCollection, parcel: Polygon): FeatureCollection {
  const result: FeatureCollection = { type: "FeatureCollection", features: [] };
  for (const feature of collection.features) {
    const g = feature.geometry;
    if (g.type === "Polygon" || g.type === "MultiPolygon") {
      const coordinates = polygonClipping.intersection(g.coordinates as Geom, parcel.coordinates as Geom);
      if (coordinates.length)
        result.features.push({ ...feature, geometry: { type: "MultiPolygon", coordinates } });
    } else if (g.type === "LineString" || g.type === "MultiLineString") {
      const coordinates = (g.type === "LineString" ? [g.coordinates] : g.coordinates).flatMap((line) =>
        clipLine(line, parcel),
      );
      if (coordinates.length)
        result.features.push({ ...feature, geometry: { type: "MultiLineString", coordinates } });
    }
  }
  return result;
}
export function waterDistance(parcel: Polygon, collection: FeatureCollection) {
  let best = Infinity;
  let budget = 150000;
  const vertices = parcel.coordinates.reduce((sum, ring) => sum + ring.length, 0);
  for (const { geometry: g } of collection.features) {
    const lines = g.type === "LineString" ? [g.coordinates] : g.type === "MultiLineString" ? g.coordinates : [];
    for (const line of lines) {
      budget -= vertices * line.length;
      if (budget < 0) throw Error("Drainage too complex");
      if (clipLine(line, parcel).length) return 0;
      for (const ring of parcel.coordinates) {
        for (const p of ring)
          best = Math.min(
            best,
            pointToLineDistance(p, { type: "LineString", coordinates: line }, { units: "meters" }),
          );
        for (const p of line)
          best = Math.min(
            best,
            pointToLineDistance(p, { type: "LineString", coordinates: ring }, { units: "meters" }),
          );
      }
    }
  }
  return best;
}

// Only accept an unambiguous complete parcel from the original GeoJSON source.
// Rendered vector tiles can be clipped at tile seams.
export function parcelRecordAt(data: GeoJSON.GeoJSON, point: Position) {
  if (data.type !== "FeatureCollection") return;
  let match: { polygon: Polygon; code: string } | undefined;
  for (const { geometry: g, properties } of data.features) {
    if (g?.type !== "Polygon" && g?.type !== "MultiPolygon") continue;
    if (!booleanPointInPolygon(point, g, { ignoreBoundary: true })) continue;
    if (match || (g.type === "MultiPolygon" && g.coordinates.length !== 1)) return;
    match = {
      polygon: g.type === "Polygon" ? g : { type: "Polygon", coordinates: g.coordinates[0] },
      code: String(properties?.municipio_id ?? ""),
    };
  }
  return match;
}

export function parcelAt(data: GeoJSON.GeoJSON, point: Position) {
  return parcelRecordAt(data, point)?.polygon;
}
