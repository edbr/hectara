import index from "./atlas-2025.json";

// SIMET keys are IBGE municipality codes. Market codes include the UF because
// some INCRA markets span more than one state. Rates are stored in centavos.
const cities: Record<string, string[]> = index.cities;
const markets = index.markets as Record<string, (string | number)[]>;
export function benchmark(code: string) {
  if (!/^\d{7}$/.test(code) || !cities[code]) return null;
  const [city, market] = cities[code];
  const [name, vti, vtn] = markets[market];
  return { city, uf: market.slice(0, 2), market, name: String(name), vti: Number(vti), vtn: Number(vtn) };
}

export function indicativeValue(areaM2: number, centavosPerHa: number) {
  if (!Number.isFinite(areaM2) || areaM2 <= 0 || !Number.isSafeInteger(centavosPerHa) || centavosPerHa <= 0)
    return null;
  return Math.round((areaM2 / 10000) * centavosPerHa) / 100;
}

const normalize = (s: string) =>
  s
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "");
const entries = Object.keys(cities)
  .map((code) => {
    const [name, key] = cities[code];
    const label = name + " · " + key.slice(0, 2);
    return { code, label, search: normalize(name + " " + key.slice(0, 2)) };
  })
  .sort((a, b) => a.label.localeCompare(b.label, "pt-BR"));
export function findCities(query: string) {
  const q = normalize(query.trim());
  return q.length < 2
    ? []
    : entries.filter((row) => row.search.startsWith(q) || row.code.startsWith(q)).slice(0, 8);
}
