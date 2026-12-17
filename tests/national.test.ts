import { test,expect } from "vitest";
import { shadeSlope } from "../src/features/boundaries/national";

test("slope grades use latitude-adjusted pixel spacing and one-sided edge differences",()=>{
  function pixels(rise:number) {
    const data = new Uint8ClampedArray(36);
    for (let i=0;i<9;i++) data.set([128,i%3*rise,0,255],4*i);
    return data;
  }
  const flat = pixels(0);
  shadeSlope(flat,3,13,4096);
  expect([...flat.slice(0,4)]).toEqual([68,141,101,255]);
  const ramp = pixels(100);
  shadeSlope(ramp,3,13,4096);
  expect([...ramp.slice(0,4)]).toEqual([...flat.slice(0,4)]);
  const polar = pixels(100);
  shadeSlope(polar,3,13,0);
  for (let i=0;i<9;i++) expect([...polar.slice(i*4,i*4+4)]).toEqual([174,53,56,255]);
});
