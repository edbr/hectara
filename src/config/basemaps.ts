import type { StyleSpecification } from "maplibre-gl";

export const satellite = process.env.NEXT_PUBLIC_SATELLITE_STYLE_URL?.trim();

export function streetStyle(host: string): StyleSpecification | string | undefined {
  const url = process.env.NEXT_PUBLIC_MAP_STYLE_URL?.trim();
  if (url) return url;
  if (!["localhost", "127.0.0.1", "[::1]"].includes(host)) return;
  return {
    version: 8,
    sources: {
      osm: {
        type: "raster",
        tiles: ["https://tile.openstreetmap.org/{z}/{x}/{y}.png"],
        tileSize: 256,
        maxzoom: 19,
        attribution: '© <a href="https://www.openstreetmap.org/copyright">OpenStreetMap contributors</a>',
      },
    },
    layers: [{ id: "streets", type: "raster", source: "osm" }],
  };
}
