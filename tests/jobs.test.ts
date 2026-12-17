import { expect, test } from "vitest";
import { estimate, jobs } from "../src/features/measurement/jobs";
import { circleGeometry } from "../src/features/measurement/layers";

test("bulk and bag estimates use adjusted volume and round up loads",()=>{
  expect(estimate("fill",100,{depth:"10",extra:"10",density:"1,5",capacity:"5"}).map(r=>r[1])).toEqual([11,16.5,3]);
  expect(estimate("mulch",10,{bag:"40"}).map(r=>r[1])).toEqual([0.5,13]);
  expect(estimate("sand",100,{capacity:"0"})).toEqual([]);
  expect(estimate("sealcoat",100,{coats:"1.5"})).toEqual([]);
  expect(estimate("gravel",100,{extra:"-1"})).toEqual([]);
  for (const job of jobs) expect(estimate(job,0,{})).toEqual([]);
});

test("linear jobs include endpoints and area rates use metric units",()=>{
  expect(estimate("lights",10,{} )[0][1]).toBe(5);
  expect(estimate("pasture",30,{}).map(r=>r[1])).toEqual([11,120,2]);
  expect(estimate("fence",30,{}).map(r=>r[1])).toEqual([11,30,1]);
  expect(estimate("clearing",10000,{}).map(r=>r[1])).toEqual([2,1]);
  expect(estimate("mowing",50,{price:"2,50"})[0][1]).toBe(125);
  expect(estimate("hydroseed",600,{}).map(r=>r[1])).toEqual([15,2]);
  expect(estimate("sealcoat",100,{})[0][1]).toBe(50);
});

test("circle creates a closed boundary while preserving both handles",()=>{
  const data = circleGeometry([{id:"a",coordinate:[-43,-23]},{id:"b",coordinate:[-43,-22.999]}],111);
  expect(data.features.filter(f=>f.geometry.type==="Point")).toHaveLength(2);
  const polygon = data.features.find(f=>f.geometry.type==="Polygon")!.geometry;
  if (polygon.type==="Polygon") expect(polygon.coordinates[0][0]).toEqual(polygon.coordinates[0].at(-1));
});
