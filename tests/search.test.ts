import { expect, test } from "vitest";
import { coordinates, parseResults } from "../src/features/search/places";

test("decimal coordinates are latitude first, with Brazilian decimal commas supported", () => {
  for (const value of ["-22.95, -43.19", "-22,95; -43,19", "-22.95 -43.19"]) {
    expect(coordinates(value)).toMatchObject({center:[-43.19,-22.95], zoom:19});
  }
  expect(coordinates("01310-200")).toBeNull();
  expect(coordinates("-91, 180")).toBe("invalid");
});

test("a numbered address zooms in and a broader street fits its bounds", () => {
  const match = { place_type:["address"], place_name:"Paulista", center:[-46,-23] };
  const results = parseResults([
    {...match,bbox:[-46,-23,-46,-23]},
    {...match,place_type:["street"],bbox:[-47,-24,-45,-22]},
    {...match,center:[-46,99]},
  ]);
  expect(results).toHaveLength(2);
  expect(results[0].bounds).toBeUndefined();
  expect(results[1].bounds).toEqual([-47,-24,-45,-22]);
});

test("foreign coordinates and cross-border geocoding results are rejected",()=>{
  expect(coordinates("-25.2637, -57.5759")).toBe("invalid");
  expect(coordinates("-34.60, -58.38")).toBe("invalid");
  expect(coordinates("-3.854, -32.424")).toMatchObject({zoom:19});
  expect(parseResults([{text:"Asunción",center:[-57.5759,-25.2637]}])).toEqual([]);
});
