import { expect, test } from "vitest";
import { gravelVolume, selectedArea } from "../src/features/measurement/gravel";
import type { Coordinate } from "../src/features/measurement/model";

const area = (...points: Coordinate[]) => selectedArea(points.map((coordinate,i) => ({coordinate,id:String(i)})));
test("area closes either winding and rejects crossed outlines", () => {
  const d = 10 / 6371008.8 * 180 / Math.PI;
  expect(area([0,0],[d,0],[d,d],[0,d])).toBeCloseTo(100);
  expect(area([0,0],[0,d],[d,d],[d,0],[0,0])).toBeCloseTo(100);
  expect(area([0,0],[d,d],[0,d],[d,0])).toBe(0);
  expect(area([0,0],[d,0])).toBe(0);
});
test("volume converts centimetres and applies the allowance once", () => {
  expect(gravelVolume(100,5,10)).toBeCloseTo(5.5);
  expect(gravelVolume(100,0,0)).toBeNull();
  expect(gravelVolume(100,5,-1)).toBeNull();
});

test("rejects exclusions outside the outline or overlapping earlier exclusions", async () => {
  const {netArea} = await import("../src/features/measurement/gravel");
  const square = (x:number,size:number) => [[x,x],[x+size,x],[x+size,x+size],[x,x+size]]
    .map((point,i)=>({id:String(i),coordinate:point as Coordinate}));
  const outer = square(0,1);
  const cut = square(.1,.2);
  expect(netArea(outer,[cut])).toBeCloseTo(selectedArea(outer)-selectedArea(cut));
  expect(netArea(outer,[cut,square(.2,.2)])).toBe(0);
  expect(netArea(outer,[square(.9,.2)])).toBe(0);
  expect(netArea(outer,[square(0,.1)])).toBe(0);
});
