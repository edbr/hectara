export type UnitPreference = "auto" | "m" | "km";

export function formatDistance(meters: number, locale: string, preference: UnitPreference = "auto") {
  if (!Number.isFinite(meters) || meters < 0) throw new RangeError("Invalid distance");
  const unit = preference === "auto" ? (meters < 1000 ? "m" : "km") : preference;
  const value = unit === "km" ? meters / 1000 : meters;
  const number = new Intl.NumberFormat(locale, { maximumFractionDigits: unit === "km" && value < 10 ? 5 : 2 });
  return `${number.format(value)} ${unit}`;
}
