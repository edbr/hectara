import { expect, test } from "vitest";
import { initial, measure, midpoint, reduce, restore, type Vertex } from "../src/features/measurement/model";
import { geometry } from "../src/features/measurement/layers";

const a: Vertex = {id:"a",coordinate:[0,0]};
const b: Vertex = {id:"b",coordinate:[1,0]};
const c: Vertex = {id:"c",coordinate:[1,2]};
const one = reduce(initial,{type:"add",vertex:a});
const two = reduce(one,{type:"add",vertex:b});
const three = reduce(two,{type:"add",vertex:c});

test("only two or more vertices emit a line and segment results",()=>{
  for(const state of [initial,one]){
    expect(measure(state.vertices)).toEqual({totalMeters:0,segmentsMeters:[]});
    expect(geometry(state.vertices,[]).features.some(f=>f.geometry.type==="LineString")).toBe(false);
  }
  expect(measure(two.vertices).totalMeters).toBeCloseTo(111195.08,1);
  const {segmentsMeters,totalMeters}=measure(three.vertices);
  expect(segmentsMeters).toHaveLength(2);
  expect(totalMeters).toBe(segmentsMeters[0]+segmentsMeters[1]);
  expect(geometry(three.vertices,["a","b"]).features).toHaveLength(6);
  expect(midpoint([179,0],[-179,0])?.[0]).toBeCloseTo(180);
});

test("invalid coordinates and consecutive duplicates never enter state",()=>{
  for(const coordinate of [[0,0],[181,0],[0,-91],[NaN,0],[0,Infinity]] as const){
    expect(reduce(one,{type:"add",vertex:{id:"b",coordinate:[...coordinate]}})).toBe(one);
  }
  expect(restore({vertices:[null]})).toBe(initial);
  expect(reduce(two,{type:"move",id:"b",coordinate:[0,0]})).toBe(two);
});

test("one undo per drag, cancel, finish, edit and clear",()=>{
  const moving=reduce(three,{type:"move",id:"b",coordinate:[2,1]});
  expect(reduce(moving,{type:"cancel"})).toEqual(three);
  const last=reduce(moving,{type:"move",id:"b",coordinate:[3,1]});
  const dropped=reduce(last,{type:"drop"});
  expect(reduce(dropped,{type:"undo"})).toMatchObject({...three,future:[{vertices:dropped.vertices,holes:[]}]});
  expect(reduce(three,{type:"undo"})).toMatchObject({...two,future:[{vertices:three.vertices,holes:[]}]});
  const done=reduce(two,{type:"finish"});
  expect(reduce(done,{type:"add",vertex:c})).toBe(done);
  expect(reduce(done,{type:"edit"})).toEqual(two);
  expect(reduce(done,{type:"clear"})).toBe(initial);
});

test("area side labels include the closing edge and remain separate from distance labels",()=>{
  const data=geometry(three.vertices,["ab","bc","ca"],true);
  const sides=data.features.filter(f=>f.properties?.kind==="side");
  expect(sides.map(f=>f.properties?.text)).toEqual(["ab","bc","ca"]);
  expect(sides[2].geometry).toEqual({type:"Point",coordinates:midpoint(c.coordinate,a.coordinate)});
});
