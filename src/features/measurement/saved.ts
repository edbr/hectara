import { netArea } from "./gravel";
import { measure, validCoordinate, type Coordinate } from "./model";

export type SavedArea = { id: string; name: string; rings: Coordinate[][]; updated: number };
export function areaShape(rings: Coordinate[][]) {
  const [vertices, ...holes] = rings.map((ring, i) =>
    ring.map((coordinate, j) => ({ id: i + "-" + j, coordinate })),
  );
  return { vertices, holes };
}
export function metrics(rings: Coordinate[][]) {
  const { vertices, holes } = areaShape(rings);
  return { area: netArea(vertices, holes), perimeter: measure(vertices, true).totalMeters };
}
export function validRings(rings: unknown): rings is Coordinate[][] {
  if (!Array.isArray(rings) || !rings.length || rings.length > 100 || rings.flat().length > 1500) return false;
  return rings.every((r) => Array.isArray(r) && r.length >= 3 && r.every(validCoordinate));
}
