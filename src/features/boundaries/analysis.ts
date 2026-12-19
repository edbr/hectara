import { distance } from "@turf/distance";
import { booleanPointInPolygon } from "@turf/boolean-point-in-polygon";
import type { Position, Polygon } from "geojson";
import { canvasTile, insideRio, mapbiomas, project, raster, tileUrl } from "./detail";
import { extent, rioRoot, vectors, waterDistance } from "./vectors";
import { terrain } from "./national";

const meters = (a: Position, b: Position) => distance(a, b, { units: "meters" });
export function grid(parcel: Polygon, n: number) {
  const [w, s, e, b] = extent(parcel.coordinates[0]);
  const points: Position[] = [];
  for (let i = 0; i < n; i++)
    for (let j = 0; j < n; j++) {
      const p = [w + ((e - w) * (i + 0.5)) / n, s + ((b - s) * (j + 0.5)) / n];
      if (booleanPointInPolygon(p, parcel)) points.push(p);
    }
  return points;
}
export function transect(path: Position[]) {
  const d = [0];
  for (let i = 1; i < path.length; i++) d.push(d[i - 1] + meters(path[i - 1], path[i]));
  const length = d[d.length - 1];
  const points = Array.from({ length: 13 }, (_, i) => {
    const at = (length * i) / 12;
    let k = 1;
    while (k < d.length - 1 && d[k] < at) k++;
    const ratio = (at - d[k - 1]) / (d[k] - d[k - 1] || 1);
    return path[k - 1].map((v, j) => v + (path[k][j] - v) * ratio);
  });
  return { length, points };
}
async function samples(points: Position[], url: string, z: number, signal: AbortSignal) {
  const tiles = new Map<string, Promise<ImageData>>();
  return Promise.all(
    points.map(async (p) => {
      const [x, y] = project(p, z),
        col = Math.floor(x),
        row = Math.floor(y);
      const key = tileUrl(url, z, col, row);
      if (!tiles.has(key)) {
        if (tiles.size >= 12) throw Error("Extent");
        tiles.set(
          key,
          raster(key, signal)
            .then(canvasTile)
            .then((ctx) => {
              if (ctx.canvas.width !== 256 || ctx.canvas.height !== 256) throw Error("Unexpected tile size");
              return ctx.getImageData(0, 0, 256, 256);
            }),
        );
      }
      const { data } = await tiles.get(key)!;
      const i = 4 * (Math.floor((x - col) * 256) + Math.floor((y - row) * 256) * 256);
      return data.slice(i, i + 4);
    }),
  );
}
export async function vegetation(parcel: Polygon, signal: AbortSignal) {
  const points = grid(parcel, 20);
  const [w, s, e, n] = extent(parcel.coordinates[0]);
  if ((meters([w, s], [e, s]) * meters([w, s], [w, n]) * points.length) / 400 < 900) return;
  const [green, other] = await Promise.all(
    (["native", "other"] as const).map(async (group) => samples(points, await mapbiomas(group), 15, signal)),
  );
  let yes = 0,
    total = 0;
  green.forEach((pixel, i) => {
    if (pixel[3] === other[i][3]) return;
    if (pixel[3] === 255) yes++;
    total++;
  });
  if (total >= Math.max(9, points.length * 0.9)) return Math.round((100 * yes) / total);
}
export async function water(parcel: Polygon, signal: AbortSignal) {
  const [w, s, e, n] = extent(parcel.coordinates[0]);
  if (e - w > 0.1 || n - s > 0.1) return;
  const local = parcel.coordinates[0].every(insideRio);
  const box = [w - 0.011, s - 0.01, e + 0.011, n + 0.01];
  const data = await vectors("water", box, local, signal);
  const d = waterDistance(parcel, data);
  return { local, meters: d <= 1000 ? Math.round(d) : null };
}
const lidar =
  rioRoot + "Cartografia/Modelo_Digital_de_Terreno__Lidar_2019__escala_1_10_000_/MapServer/identify";
async function heights(points: Position[], signal: AbortSignal) {
  if (points.every(insideRio)) {
    const values: number[] = [];
    const timeout = AbortSignal.any([signal, AbortSignal.timeout(12000)]);
    try {
      for (let i = 0; i < points.length; i += 3) {
        values.push(
          ...(await Promise.all(
            points.slice(i, i + 3).map(async ([x, y]) => {
              const box = [x - 0.01, y - 0.01, x + 0.01, y + 0.01];
              const response = await fetch(
                lidar +
                  "?geometry=" +
                  x +
                  "," +
                  y +
                  "&geometryType=esriGeometryPoint&sr=4326&layers=all&tolerance=1&mapExtent=" +
                  box.join(",") +
                  "&imageDisplay=800,800,96&returnGeometry=false&f=json",
                { signal: timeout },
              );
              const raw = (await response.json()).results?.[0]?.attributes?.["Classify.Pixel Value"];
              if (
                raw == null ||
                !String(raw).trim() ||
                !Number.isFinite(Number(raw)) ||
                Math.abs(Number(raw)) > 2000
              )
                throw Error("No LiDAR");
              return Number(raw);
            }),
          )),
        );
      }
      return { values, local: true };
    } catch {
      signal.throwIfAborted();
    }
  }
  const pixels = await samples(points, terrain + "{z}/{x}/{y}.png", 13, signal);
  const values = pixels.map(([r, g, b, a]) => {
    const h = r * 256 + g + b / 256 - 32768;
    if (!a || Math.abs(h) > 9000) throw Error("No DEM");
    return h;
  });
  return { values, local: false };
}
export async function elevation(path: Position[], parcel: Polygon | null, signal: AbortSignal) {
  const { points, length } = transect(path);
  const interior = parcel ? grid(parcel, 3) : [];
  const { values, local } = await heights([...points, ...interior], signal);
  if (length < (local ? 10 : 60)) return;
  const profile = values.slice(0, points.length);
  const min = Math.min(...values),
    max = Math.max(...values);
  const rise = profile.slice(1).reduce((sum, h, i) => sum + Math.abs(h - profile[i]), 0);
  const grade = length / 12 >= (local ? 5 : 30) ? Math.round((100 * rise) / length) : null;
  return { profile, min, max, grade, local, length };
}
