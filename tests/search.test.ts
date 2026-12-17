import { expect, test } from "vitest";
import { coordinates, parseResults } from "../src/features/search/places";

test("decimal coordinates are latitude first, with Brazilian decimal commas supported", () => {
  for (const value of ["-22.95, -43.17", "-22,95; -43,17", "-22.95 -43.17"]) {
    expect(coordinates(value)).toMatchObject({center:[-43.17,-22.95], zoom:19});
  }
  expect(coordinates("01310-200")).toBeNull();
  expect(coordinates("-91, 180")).toBe("invalid");
});

test("a numbered address zooms in and a broader street fits its bounds", () => {
  const match = { place_type:["address"], place_name:"Paulista", center:[-46,-23] };
  const results = parseResults([
    {...match,bbox:[-46,-23,-46,-23]},
    {...match,bbox:[-47,-24,-45,-22]},
    {...match,center:[-46,99]},
  ]);
  expect(results).toHaveLength(2);
  expect(results[0].bounds).toBeUndefined();
  expect(results[1].bounds).toEqual([-47,-24,-45,-22]);
});
