export type Country = {
  iso: string;
  currency: string;
  center: readonly [longitude: number, latitude: number];
  zoom: number;
  distanceUnits: readonly ("m" | "km")[];
  defaultUnit: "auto" | "m" | "km";
  areaSquareMeters: Readonly<Record<string, number>>;
};

export const countries = {
  BR: {
    iso: "BR",
    currency: "BRL",
    center: [-53, -14],
    zoom: 4,
    distanceUnits: ["m", "km"],
    defaultUnit: "auto",
    // Reserved only. Verify regional definitions before enabling area mode.
    areaSquareMeters: {
      "m²": 1, ha: 10000, "km²": 1000000,
      "Alqueire paulista": 24200,
      "Alqueire mineiro": 48400,
      "Alqueire baiano": 96800,
      "Alqueire do norte": 27225,
    },
  },
} as const satisfies Record<string, Country>;

export const country = countries.BR;

// Allow space on both sides of the center for the search bar and credits.
// Brazil spans about 42° of longitude and 42° of Web Mercator latitude.
export function brazilZoom(width:number,height:number) {
  const available = Math.max(64,Math.min(width-44,height-138));
  return Math.max(0,Math.log2(available*360/(512*46)));
}
