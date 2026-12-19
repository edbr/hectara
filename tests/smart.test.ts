import { expect, test } from "vitest";
import { initial, reduce, type Coordinate } from "../src/features/measurement/model";
import { roadBlock } from "../src/features/measurement/road-block";
import { paint } from "../src/features/measurement/paint";
import { similarRegion } from "../src/features/measurement/similarity";
import { netArea } from "../src/features/measurement/gravel";

const points: Coordinate[] = [
  [0, 0],
  [5, 0],
  [10, 0],
  [10, 10],
  [5, 10],
  [0, 10],
  [4, 3],
];
function way(nodes: number[]) {
  return { nodes, geometry: nodes.map((i) => ({ lon: points[i][0], lat: points[i][1] })) };
}
const box = [-1, -1, 11, 11];
test("traces one road face, ignores a dead end and never closes across the query edge", () => {
  const ways = [way([0, 1, 2, 3]), way([3, 4, 5, 0]), way([1, 4]), way([1, 6])];
  expect(roadBlock(ways, [2, 5], box)).toEqual([points[0], points[1], points[4], points[5]]);
  expect(roadBlock(ways, [7, 5], box)).toHaveLength(4);
  expect(roadBlock(ways, [5, 4], box)).toBeUndefined();
  expect(roadBlock(ways, [2, 5], [1, -1, 11, 11])).toBeUndefined();
  expect(roadBlock(ways.slice(0, 1), [2, 5], box)).toBeUndefined();
});
test("brush adds, erases, restores holes and rejects disconnected pieces", () => {
  const vertices = [0, 2, 3, 5].map((i) => ({ id: String(i), coordinate: points[i] }));
  const state = { ...initial, vertices };
  const area = netArea(vertices, []);
  const add = paint(
    state,
    [
      [9, 4],
      [12, 4],
    ],
    1,
    false,
    (p) => p,
  )!;
  expect(
    netArea(
      add[0].map((coordinate, i) => ({ coordinate, id: String(i) })),
      [],
    ),
  ).toBeGreaterThan(area);
  const cut = paint(state, [[5, 5]], 1, true, (p) => p)!;
  expect(cut).toHaveLength(2);
  const shape = { vertices, holes: [cut[1].map((coordinate, i) => ({ coordinate, id: String(i) }))] };
  const erased = reduce(state, { type: "outline", shape });
  expect(netArea(erased.vertices, erased.holes)).toBeLessThan(area);
  expect(paint(erased, [[5, 5]], 2, false, (p) => p)).toHaveLength(1);
  expect(paint(state, [[15, 5]], 1, false, (p) => p)).toBeNull();
  expect(
    paint(
      state,
      [
        [5, -1],
        [5, 11],
      ],
      2,
      true,
      (p) => p,
    ),
  ).toBeNull();
  expect(reduce(erased, { type: "undo" }).holes).toHaveLength(0);
});
test("image growth follows connected colors, keeps internal islands and rejects cropped regions", () => {
  const size = 128;
  const data = new Uint8ClampedArray(size * size * 4);
  for (let y = 0; y < size; y++)
    for (let x = 0; x < size; x++) {
      const field = x > 22 && x < 106 && y > 22 && y < 106;
      const trees = x > 30 && x < 50 && y > 32 && y < 52;
      const other = x < 12;
      const value = other || (field && !trees) ? 160 : 45;
      data.set([value, value, value, 255], 4 * (y * size + x));
    }
  const sample = { data, size, center: [-47, -15] as Coordinate, zoom: 16 };
  const rings = similarRegion(sample, 20)!;
  expect(rings).toHaveLength(2);
  expect(rings[0].every(([x]) => x > -47.00048)).toBe(true);
  expect(similarRegion(sample, 120)).toBeNull();
});
