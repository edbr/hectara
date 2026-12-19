import type { Map as MapLibreMap } from "maplibre-gl";
import type { Coordinate } from "./model";

type Sample = { data: Uint8ClampedArray; size: number; center: Coordinate; zoom: number };

// Capture the base imagery alone. Labels, selections and cadastral overlays
// should never interrupt a field or change its seed color.
export async function sampleImage(map: MapLibreMap, center: Coordinate, signal: AbortSignal): Promise<Sample> {
  const { Map } = await import("maplibre-gl");
  signal.throwIfAborted();
  const style = map.getStyle();
  const layers = style.layers.filter(
    (l) => l.type === "raster" && l.layout?.visibility !== "none" && !l.source.startsWith("boundary-"),
  );
  const layer = layers.find((l) => l.type === "raster" && style.sources[l.source]?.type === "raster");
  if (!layer || layer.type !== "raster") throw Error("No satellite imagery");
  const size = 768,
    zoom = Math.min(map.getZoom(), 20);
  const container = document.createElement("div");
  container.style.width = container.style.height = size + "px";
  const preview = new Map({
    container,
    center,
    zoom,
    pixelRatio: 1,
    interactive: false,
    attributionControl: false,
    canvasContextAttributes: { preserveDrawingBuffer: true },
    style: {
      version: 8,
      sources: { image: style.sources[layer.source] },
      layers: [{ id: "photo", source: "image", type: "raster", paint: { "raster-fade-duration": 0 } }],
    },
  });
  try {
    await new Promise<void>((resolve, reject) => {
      preview.once("idle", () => resolve());
      preview.once("error", () => reject(Error("Imagery unavailable")));
      signal.addEventListener("abort", () => reject(signal.reason), { once: true });
    });
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = size;
    const ctx = canvas.getContext("2d")!;
    ctx.drawImage(preview.getCanvas(), 0, 0, size, size);
    return { data: ctx.getImageData(0, 0, size, size).data, size, center, zoom };
  } finally {
    preview.remove();
  }
}

function simplify(ring: Coordinate[], tolerance: number) {
  const keep = new Set([0, ring.length - 1]);
  const stack = [[0, ring.length - 1]];
  while (stack.length) {
    const [a, b] = stack.pop()!;
    const [x, y] = ring[a],
      dx = ring[b][0] - x,
      dy = ring[b][1] - y;
    let far = tolerance,
      index = -1;
    for (let j = a + 1; j < b; j++) {
      const u = ring[j][0] - x,
        v = ring[j][1] - y;
      const t = Math.max(0, Math.min(1, (u * dx + v * dy) / (dx * dx + dy * dy || 1)));
      const d = Math.hypot(u - t * dx, v - t * dy);
      if (d > far) {
        far = d;
        index = j;
      }
    }
    if (index >= 0) {
      keep.add(index);
      stack.push([a, index], [index, b]);
    }
  }
  return ring.slice(0, -1).filter((_, i) => keep.has(i));
}

export function similarRegion({ size, data, center, zoom }: Sample, tolerance: number) {
  // Average small blocks to dampen JPEG noise, then grow from the tap.
  const n = size / 2;
  const rgb = new Float32Array(n * n * 3);
  const valid = new Uint8Array(n * n);
  for (let y = 0; y < n; y++)
    for (let x = 0; x < n; x++) {
      const p = y * n + x;
      const i = (y * size + x) * 8;
      if (data[i + 3] < 250) continue;
      valid[p] = 1;
      for (let c = 0; c < 3; c++)
        rgb[3 * p + c] = (data[i + c] + data[i + 4 + c] + data[i + size * 4 + c] + data[i + size * 4 + 4 + c]) / 4;
    }
  const seed = (n / 2) * n + n / 2;
  if (!valid[seed]) throw Error("Missing pixel");
  const mask = new Uint8Array(n * n);
  const queue = [seed];
  mask[seed] = 1;
  for (let k = 0; k < queue.length; k++) {
    const p = queue[k];
    if (p < n || p >= n * (n - 1) || p % n === 0 || p % n === n - 1) return null;
    for (const q of [p - 1, p + 1, p - n, p + n]) {
      if (!valid[q] || mask[q]) continue;
      const r = rgb[q * 3] - rgb[seed * 3],
        g = rgb[q * 3 + 1] - rgb[seed * 3 + 1],
        b = rgb[q * 3 + 2] - rgb[seed * 3 + 2];
      if ((r * r + 2 * g * g + b * b) / 4 <= tolerance * tolerance) {
        mask[q] = 1;
        queue.push(q);
      }
    }
  }
  if (queue.length < 16) return null;
  // March between pixels. Joining the two edges next to each occupied
  // corner keeps diagonally touching fields separate.
  const edges = new Map<number, number[]>();
  const width = 2 * n;
  for (let y = 0; y < n - 1; y++)
    for (let x = 0; x < n - 1; x++) {
      const i = y * n + x,
        a = mask[i],
        b = mask[i + 1],
        c = mask[i + n + 1],
        d = mask[i + n];
      if (a === b && b === c && c === d) continue;
      const base = (2 * y + 1) * width + 2 * x + 1;
      const top = base + 1,
        right = base + width + 2,
        bottom = base + 2 * width + 1,
        left = base + width;
      const sides = [a !== b ? top : 0, b !== c ? right : 0, c !== d ? bottom : 0, d !== a ? left : 0].filter(
        Boolean,
      );
      function join(p: number, q: number) {
        edges.set(p, [...(edges.get(p) ?? []), q]);
        edges.set(q, [...(edges.get(q) ?? []), p]);
      }
      if (sides.length === 2) join(sides[0], sides[1]);
      else if (a) {
        join(top, left);
        join(right, bottom);
      } else {
        join(top, right);
        join(left, bottom);
      }
    }
  const rings: { area: number; points: Coordinate[] }[] = [];
  for (const start of edges.keys()) {
    let prev = -1,
      p = start;
    const ring: Coordinate[] = [];
    do {
      ring.push([p % width, Math.floor(p / width)]);
      const pair = edges.get(p)!;
      edges.delete(p);
      const next = pair[0] === prev ? pair[1] : pair[0];
      prev = p;
      p = next;
    } while (p !== start);
    ring.push(ring[0]);
    const area = Math.abs(ring.slice(1).reduce((sum, [x, y], i) => sum + x * ring[i][1] - y * ring[i][0], 0)) / 2;
    if (area >= 40) rings.push({ area, points: simplify(ring, 1.6) });
  }
  const scale = 512 * 2 ** zoom;
  const lat = Math.asinh(Math.tan((center[1] * Math.PI) / 180));
  const result = rings
    .sort((a, b) => b.area - a.area)
    .filter((r) => r.points.length >= 3)
    .slice(0, 65)
    .map((r) =>
      r.points.map(([x, y]): Coordinate => [
        center[0] + ((x - size / 2) * 360) / scale,
        (Math.atan(Math.sinh(lat - ((y - size / 2) * 2 * Math.PI) / scale)) * 180) / Math.PI,
      ]),
    );
  return result.length ? result : null;
}
