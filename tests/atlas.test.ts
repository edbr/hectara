import {expect,test} from "vitest";
import {benchmark,findCities,indicativeValue} from "../src/features/boundaries/atlas";
import index from "../src/features/boundaries/atlas-2025.json";

test("all municipal assignments resolve to published Atlas rates",()=>{
  const codes=Object.keys(index.cities);
  expect(codes).toHaveLength(5571);
  expect(new Set(codes.map(key=>benchmark(key)?.uf)).size).toBe(27);
  expect(codes.every(key=>{
    const rate=benchmark(key);
    return rate && rate.vti>0 && rate.vtn>0;
  })).toBe(true);
  expect(benchmark("0000000")).toBeNull();
  expect(findCities("5300108")[0].label).toContain("Brasília");
  expect(benchmark("4203808")).toMatchObject({market:"SC-1016",vti:5680807,vtn:5566816});
});

test("area in square meters uses hectares and rounds only the final centavos",()=>{
  expect(indicativeValue(12500,4475545)).toBe(55944.31);
  expect(indicativeValue(10000,3441450)).toBe(34414.50);
  expect(indicativeValue(0,3441450)).toBeNull();
});
