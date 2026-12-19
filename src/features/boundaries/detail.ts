import { booleanPointInPolygon } from "@turf/boolean-point-in-polygon";
import type { Polygon, MultiPolygon, Position } from "geojson";
import city from "./rio-city.json";
import legend from "./mapbiomas.json";
import { slopeTile } from "./national";

export const insideRio = (p: Position) => booleanPointInPolygon(p, city.features[0].geometry as MultiPolygon);
export const citation =
  "https://brasil.mapbiomas.org/iniciativas-e-produtos/cobertura-e-uso-da-terra/cobertura-10m/cobertura/";
export const native = new Set([3, 4, 5, 6, 7, 49, 12, 77, 11, 84, 50]);
// The viewer issues temporary Earth Engine tile URLs. Never persist one in a build.
const endpoint = (group: string) =>
  "https://prd.plataforma.mapbiomas.org/api/v1/brazil/maps/map?subthemeKey=coverage_coverage_10m&legendKey=coverage-10m-u5dful&year=2025" +
  legend
    .filter(([id]) => !group || native.has(Number(id)) === (group === "native"))
    .map(([id]) => "&pixelValue=" + id)
    .join("") +
  "&propertyCode=&view3D=false&territoryCategoryId=213";
const cache = new Map<string, { expiry: number; template: Promise<string> }>();
export function mapbiomas(group: "native" | "other" | "" = "") {
  const hit = cache.get(group);
  if (hit && Date.now() < hit.expiry) return hit.template;
  const template = fetch(endpoint(group), {
    headers: { "tenant-id": "mapbiomas" },
    signal: AbortSignal.timeout(12000),
  })
    .then(async (response) => {
      const { url } = await response.json();
      if (
        !response.ok ||
        typeof url !== "string" ||
        !url.startsWith("https://earthengine.googleapis.com/v1/projects/mapbiomas/maps/") ||
        !url.includes("/tiles/{z}/{x}/{y}")
      )
        throw Error("MapBiomas");
      return url;
    })
    .catch((error) => {
      cache.delete(group);
      throw error;
    });
  cache.set(group, { expiry: Date.now() + 600000, template });
  return template;
}

export function project([lng, lat]: Position, z: number) {
  return [
    ((lng + 180) / 360) * 2 ** z,
    (1 - Math.asinh(Math.tan((lat * Math.PI) / 180)) / Math.PI) * 2 ** (z - 1),
  ];
}
export function tileUrl(url: string, z: number, x: number, y: number) {
  const half = 20037508.342789244,
    step = (2 * half) / 2 ** z;
  return url
    .replace("{z}", String(z))
    .replace("{x}", String(x))
    .replace("{y}", String(y))
    .replace(
      "{bbox-epsg-3857}",
      [x * step - half, half - (y + 1) * step, (x + 1) * step - half, half - y * step].join(","),
    );
}
export async function raster(url: string, signal: AbortSignal) {
  const response = await fetch(url, { signal });
  if (!response.ok) throw Error("Tile unavailable");
  return response.blob();
}
export async function canvasTile(blob: Blob) {
  const image = await createImageBitmap(blob, { colorSpaceConversion: "none" });
  const canvas = document.createElement("canvas");
  canvas.width = image.width;
  canvas.height = image.height;
  const ctx = canvas.getContext("2d", { willReadFrequently: true })!;
  ctx.drawImage(image, 0, 0);
  image.close();
  return ctx;
}

export const masks = new Map<
  string,
  {
    url: string;
    polygon: Polygon;
    max: number;
    smooth: boolean;
    tiles: Map<string, Promise<Blob>>;
    controller: AbortController;
  }
>();
export async function maskedTile({ url }: { url: string }, controller: AbortController) {
  const [key, level, column, row] = url.slice("landmask://".length).split("/");
  const mask = masks.get(key);
  if (!mask) throw Error("Layer removed");
  const z = Number(level),
    x = Number(column),
    y = Number(row);
  // Fetch the native parent once, then cut the mask at the display zoom.
  const scale = 2 ** Math.max(0, z - mask.max);
  const target = tileUrl(mask.url, Math.min(mask.max, z), Math.floor(x / scale), Math.floor(y / scale));
  let loading = mask.tiles.get(target);
  if (!loading) {
    loading = target.startsWith("slope://")
      ? slopeTile({ url: target }, mask.controller).then((tile) => new Blob([tile.data]))
      : raster(target, mask.controller.signal);
    mask.tiles.set(target, loading);
    loading.catch(() => mask.tiles.delete(target));
    if (mask.tiles.size > 32) mask.tiles.delete(mask.tiles.keys().next().value!);
  }
  const blob = await loading;
  controller.signal.throwIfAborted();
  const image = await createImageBitmap(blob, { colorSpaceConversion: "none" });
  const size = image.width;
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext("2d")!;
  ctx.imageSmoothingEnabled = mask.smooth;
  ctx.drawImage(
    image,
    ((x % scale) * size) / scale,
    ((y % scale) * size) / scale,
    size / scale,
    size / scale,
    0,
    0,
    size,
    size,
  );
  image.close();
  if (mask.polygon) {
    ctx.globalCompositeOperation = "destination-in";
    ctx.beginPath();
    for (const ring of mask.polygon.coordinates) {
      ring.forEach((point, i) => {
        const [a, b] = project(point, z);
        if (i) ctx.lineTo((a - x) * size, (b - y) * size);
        else ctx.moveTo((a - x) * size, (b - y) * size);
      });
      ctx.closePath();
    }
    ctx.fill("evenodd");
  }
  const encoded = await new Promise<Blob | null>((resolve) => ctx.canvas.toBlob(resolve));
  if (!encoded) throw Error("Mask failed");
  return { data: await encoded.arrayBuffer() };
}
