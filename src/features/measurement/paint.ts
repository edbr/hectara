import clipping from "polygon-clipping";
import type { Coordinate, State } from "./model";

// Round caps joined by tangent strips keep rapid strokes continuous.
export function paint(
  state: State,
  stroke: Coordinate[],
  radius: number,
  erase: boolean,
  project: (p: Coordinate) => Coordinate,
) {
  const outline = [state.vertices, ...state.holes].map((ring) => ring.map((v) => v.coordinate));
  // Snap submillimeter floating point noise before polygon operations.
  const point = (p: Coordinate): Coordinate => {
    const [lng, lat] = project(p);
    return [Math.round(lng * 1e9) / 1e9, Math.round(lat * 1e9) / 1e9];
  };
  const pieces: Coordinate[][][] = [];
  stroke.forEach(([x, y], i) => {
    if (i && x === stroke[i - 1][0] && y === stroke[i - 1][1]) return;
    const disk = Array.from({ length: 24 }, (_, j) => {
      const t = (Math.PI * j) / 12;
      return point([x + radius * Math.cos(t), y + radius * Math.sin(t)]);
    });
    pieces.push([disk]);
    if (!i) return;
    const [a, b] = stroke[i - 1];
    const angle = Math.atan2(y - b, x - a);
    // Slight overlap avoids tangent-only intersections at cap vertices.
    const dx = 0.99 * radius * Math.sin(angle),
      dy = 0.99 * radius * Math.cos(angle);
    pieces.push([
      [point([x - dx, y + dy]), point([x + dx, y - dy]), point([a + dx, b - dy]), point([a - dx, b + dy])],
    ]);
  });
  const result = erase ? clipping.difference(outline, ...pieces) : clipping.union(outline, ...pieces);
  if (result.length !== 1) return null;
  return result[0].map((r) => r.slice(0, -1));
}
