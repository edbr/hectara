import { describe, expect, it } from "vitest";
import type { Polygon, FeatureCollection } from "geojson";
import { parcelAt, featureColor, clipLine, clipped, waterDistance } from "../src/features/boundaries/vectors";
import { grid, transect } from "../src/features/boundaries/analysis";
import { insideRio, tileUrl } from "../src/features/boundaries/detail";

const parcel: Polygon = {
  type: "Polygon",
  coordinates: [
    [
      [0, 0],
      [4, 0],
      [4, 4],
      [0, 4],
      [0, 0],
    ],
    [
      [1, 1],
      [3, 1],
      [3, 3],
      [1, 3],
      [1, 1],
    ],
  ],
};
describe("parcel detail", () => {
  it("excludes holes from sampling and clipped streams", () => {
    expect(grid(parcel, 4)).toHaveLength(12);
    const line = [
      [-2, 2],
      [6, 2],
    ];
    expect(clipLine(line, parcel)).toEqual([
      [
        [0, 2],
        [1, 2],
      ],
      [
        [3, 2],
        [4, 2],
      ],
    ]);
    const water: FeatureCollection = {
      type: "FeatureCollection",
      features: [{ type: "Feature", properties: {}, geometry: { type: "LineString", coordinates: line } }],
    };
    expect(waterDistance(parcel, water)).toBe(0);
    expect(waterDistance(parcel, { ...water, features: [] })).toBe(Infinity);
    expect(
      clipped(
        { type: "FeatureCollection", features: [{ type: "Feature", properties: {}, geometry: parcel }] },
        parcel,
      ).features[0].geometry.type,
    ).toBe("MultiPolygon");
  });
  it("spaces profile points by cumulative distance", () => {
    const profile = transect([
      [0, 0],
      [1, 0],
      [1, 3],
    ]);
    expect(profile.points[6][1]).toBeCloseTo(1);
    expect(profile.points[12][1]).toBeCloseTo(3);
  });
  it("selects municipal coverage and projects raster requests", () => {
    expect(insideRio([-43.25, -22.95])).toBe(true);
    expect(insideRio([-60, -3])).toBe(false);
    expect(tileUrl("{z}/{x}/{y}", 15, 1, 2)).toBe("15/1/2");
    expect(tileUrl("{bbox-epsg-3857}", 1, 1, 0)).toMatch(/^0,0,20037508/);
  });
});

it("matches municipal class breaks inclusively and rejects unmapped classes",()=>{
  const renderer={field:"ISMFI_corr",classBreakInfos:[
    {classMaxValue:20,symbol:{color:[0,97,0,255]}},
    {classMaxValue:40,symbol:{color:[122,171,0,255]}}
  ]};
  expect(featureColor(renderer,{ismfi_corr:20})).toBe("rgb(0,97,0)");
  expect(featureColor(renderer,{ismfi_corr:20.01})).toBe("rgb(122,171,0)");
  expect(()=>featureColor(renderer,{ismfi_corr:null})).toThrow();
  expect(()=>featureColor(renderer,{ismfi_corr:41})).toThrow();
  expect(featureColor({field1:"legenda",uniqueValueInfos:[{value:"Forest",symbol:{color:[1,2,3]}}]},
    {legenda:"Forest "})).toBe("rgb(1,2,3)");
});
it("selects a single full polygon and excludes holes, edges and ambiguous parcels",()=>{
  const data:FeatureCollection={type:"FeatureCollection",features:[{type:"Feature",properties:{},geometry:parcel}]};
  expect(parcelAt(data,[.5,.5])).toEqual(parcel);
  expect(parcelAt(data,[2,2])).toBeUndefined();
  expect(parcelAt(data,[0,0])).toBeUndefined();
  data.features.push(data.features[0]);
  expect(parcelAt(data,[.5,.5])).toBeUndefined();
});

it("recognizes vector building footprints without treating parcel outlines as buildings",async()=>{
  const {buildingSource}=await import("../src/features/roads");
  const source={type:"vector" as const,tiles:["https://example.org/{z}/{x}/{y}"]};
  const layer={id:"structures",type:"fill" as const,source:"streets"};
  const style={version:8 as const,sources:{streets:source}};
  expect(buildingSource({...style,layers:[{...layer,"source-layer":"building"}]})).toEqual({id:"streets",name:"building",source});
  expect(buildingSource({...style,layers:[{...layer,"source-layer":"parcel"}]})).toBeUndefined();
});
