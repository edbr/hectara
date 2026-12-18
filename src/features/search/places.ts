import { inBrazil } from "../../config/brazil";
import { validCoordinate, type Coordinate } from "../measurement/model";
import type { Locale } from "../../i18n/locales";

export type Place = {
  name: string;
  center: Coordinate;
  bounds?: [number, number, number, number];
  zoom: number;
};

function publicKey() {
  const dedicated = process.env.NEXT_PUBLIC_MAPTILER_KEY?.trim();
  if (dedicated) return dedicated;
  for (const style of [process.env.NEXT_PUBLIC_MAP_STYLE_URL, process.env.NEXT_PUBLIC_SATELLITE_STYLE_URL]) {
    if (!style || !URL.canParse(style)) continue;
    const url = new URL(style);
    const key = url.searchParams.get("key");
    if (url.origin === "https://api.maptiler.com" && key) return key;
  }
}

export const searchKey = publicKey();

export function coordinates(text: string): Place | "invalid" | null {
  // Latitude first, including Brazilian decimal commas separated by a semicolon.
  const pair = text.trim().match(/^([+-]?\d+(?:\.\d+)?)\s*[,;\s]\s*([+-]?\d+(?:\.\d+)?)$/) ??
    text.trim().match(/^([+-]?\d+,\d+)\s*[;\s]\s*([+-]?\d+,\d+)$/);
  if (!pair) return null;
  const lat = Number(pair[1].replace(",", "."));
  const lon = Number(pair[2].replace(",", "."));
  const center: Coordinate = [lon, lat];
  return validCoordinate(center) && inBrazil(center) ? { name: lat + ", " + lon, center, zoom: 19 } : "invalid";
}

export function parseResults(features: unknown): Place[] {
  if (!Array.isArray(features)) throw new Error("Invalid response");
  const results: Place[] = [];
  for (const feature of features) {
    const center = feature?.center ?? feature?.geometry?.coordinates;
    const name = feature?.place_name ?? feature?.text;
    if (!validCoordinate(center) || !inBrazil(center) || typeof name !== "string" || !name.trim()) continue;
    const kind = feature.place_type?.[0];
    const exact = ["address", "poi", "building", "house"].includes(kind);
    const zoom = exact ? 19 : kind === "street" ? 16 : 14;
    const box = feature.bbox;
    const bounds = !exact && Array.isArray(box) && box.length === 4 &&
      validCoordinate(box.slice(0,2)) && validCoordinate(box.slice(2)) &&
      box[0] < box[2] && box[1] < box[3] ? box as Place["bounds"] : undefined;
    results.push({name, center, zoom, bounds});
  }
  return results;
}

export async function searchPlaces(query: string, locale: Locale, signal: AbortSignal, near?: Coordinate) {
  if (!searchKey) return [];
  const params = new URLSearchParams({
    key: searchKey, country: "br", language: locale.slice(0,2), limit: "7",
    autocomplete: "true", fuzzyMatch: "true",
  });
  if (near) params.set("proximity", near.join(","));
  const url = "https://api.maptiler.com/geocoding/" + encodeURIComponent(query) + ".json?" + params;
  const response = await fetch(url, { signal });
  if (!response.ok) throw new Error("Search unavailable");
  return parseResults((await response.json()).features);
}
