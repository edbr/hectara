import type { Route } from "@playwright/test";

export const tiles = "https://tile.openstreetmap.org/**";
export function localTile(route: Route) {
  return route.fulfill({
    contentType: "image/png",
    headers: { "access-control-allow-origin": "*" },
    body: Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=", "base64"),
  });
}

// Exercise configured styles without sending tokens or requests to the provider.
export async function mockStyles(page: import("@playwright/test").Page) {
  await page.route("**/api/billing/*/status",route=>route.fulfill({json:{paid:true,account:"test"}}));
  await page.route("https://api.maptiler.com/**", route => route.fulfill({
    headers: { "access-control-allow-origin": "*" },
    json: {
      version: 8,
      sources: {
        roads: { type: "geojson", data: { type: "LineString", coordinates: [[-61,-14],[-45,-14]] } },
        osm: {
        type: "raster", tiles: ["https://tile.openstreetmap.org/{z}/{x}/{y}.png"], tileSize: 256,
        attribution: "OpenStreetMap contributors",
      } },
      layers: [
        { id: "test", type: "raster", source: "osm" },
        { id: "Road", type: "line", source: "roads", layout: { visibility: "none" },
          paint: { "line-color": "#ff0088", "line-width": 8 } },
      ],
    },
  }));
}
