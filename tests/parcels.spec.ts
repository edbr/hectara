import { expect, test } from "@playwright/test";
import { localTile, mockStyles, tiles } from "./tiles";
import { rioLayer, rioPoints } from "../src/features/rio-parcels";

test("Rio parcel visibility, recovery and style changes leave measurements intact", async ({page}) => {
  await mockStyles(page);
  await page.route(tiles,localTile);
  let mode = "error";
  let requests = 0;
  await page.route(rioPoints+"/query**",route => route.fulfill({json:{
    type:"FeatureCollection",features:[],
  },headers:{"access-control-allow-origin":"*"}}));
  await page.route(rioLayer+"/query**",route => {
    requests++;
    if (mode === "error") return route.abort();
    return route.fulfill({headers:{"access-control-allow-origin":"*"},json:{
      type:"FeatureCollection", features:mode==="empty" ? [] : [{
        type:"Feature",properties:{lote:"32"},geometry:{type:"Polygon",coordinates:[[
          [-43.184,-22.956],[-43.183,-22.956],[-43.183,-22.955],[-43.184,-22.956],
        ]]},
      }],
    }});
  });
  await page.goto("/en/app/");
  const button = (name:string) => page.getByRole("button",{name,exact:true});
  await button("Layers").click();
  await button("Rio de Janeiro").click();
  await expect(button("View Rio example")).toBeVisible();
  expect(requests).toBe(0);
  await button("View Rio example").click();
  await expect(page.getByText("Parcel service unavailable.")).toBeVisible();
  mode="loaded";
  await button("Retry").click();
  const ready = page.getByText(/Green lines/);
  await expect(ready).toBeVisible();
  const canvas = page.locator("canvas");
  await canvas.click({position:{x:240,y:260}});
  await canvas.click({position:{x:410,y:285}});
  const total = await page.locator("strong").textContent();
  if (await button("Satellite").isEnabled()) {
    await button("Satellite").click();
    await expect(button("Street map")).toBeEnabled();
    await expect(ready).toBeVisible();
  }
  await button("Rio de Janeiro").click();
  await expect(ready).toHaveCount(0);
  mode="empty";
  await button("Rio de Janeiro").click();
  await expect(page.getByText("No parcels returned in this view.")).toBeVisible();
  await expect(page.locator("strong")).toHaveText(total!);
});

test("quick parcels distinguishes a nearby GeoPAL number from an outline", async ({page}) => {
  await mockStyles(page);
  await page.route(tiles,localTile);
  const headers = {"access-control-allow-origin":"*"};
  await page.route(rioLayer+"/query**", route => route.fulfill({headers,json:{
    type:"FeatureCollection",features:[],
  }}));
  await page.route(rioPoints+"/query**", route => route.fulfill({headers,json:{
    type:"FeatureCollection",features:[{
      type:"Feature",properties:{lote:"42",quadra:"B",num_projeto:123},
      geometry:{type:"Point",coordinates:[-43.18358,-22.95575]},
    }],
  }}));
  await page.goto("/en/app/");
  await page.getByRole("button",{name:"Parcels",exact:true}).click();
  await page.getByRole("button",{name:"View Rio example"}).click();
  await expect(page.getByText(/No outlines available/)).toBeVisible();
  await expect(page.getByText(/Lot 42 · Block B · PAL 123/)).toBeVisible();
  await expect(page.getByText(/from map center/)).toBeVisible();
});

test("selecting a complete Rio polygon starts analysis and uses classified vector flood cells",async({page})=>{
  await mockStyles(page);
  await page.route(tiles,localTile);
  await page.addInitScript(()=>sessionStorage.setItem("hectara.view",JSON.stringify({center:[-43.25,-22.95],zoom:18})));
  const headers={"access-control-allow-origin":"*"};
  const shape={type:"FeatureCollection",features:[{type:"Feature",properties:{ismfi_corr:55},
    geometry:{type:"Polygon",coordinates:[[[-43.251,-22.951],[-43.249,-22.951],[-43.249,-22.949],[-43.251,-22.949],[-43.251,-22.951]]]}}]};
  let flood=false;
  await page.route("https://prd.plataforma.mapbiomas.org/**",r=>r.abort());
  await page.route("https://pgeo3.rio.rj.gov.br/**",route=>{
    const url=route.request().url();
    if(url.includes("identify"))return route.fulfill({headers,json:{results:[{attributes:{"Classify.Pixel Value":"35"}}]}});
    if(url.includes("ISMFI") && url.includes("?f=json"))return route.fulfill({headers,json:{drawingInfo:{renderer:{
      field:"ISMFI_corr",classBreakInfos:[{classMaxValue:60,symbol:{color:[255,255,0,255]}}]}}}});
    if(url.includes("ISMFI") && url.includes("/1/query"))flood=true;
    return route.fulfill({headers,json:url.includes("IMOVEIS_TERRITORIAIS")||url.includes("ISMFI")?shape:{type:"FeatureCollection",features:[]}});
  });
  await page.goto("/en/app/");
  const button=(name:string)=>page.getByRole("button",{name,exact:true});
  await button("Layers").click();
  await button("Rio de Janeiro").click();
  await button("Select center parcel · Rio").click();
  await expect(page.locator("[data-analysis]").getByText("35 m",{exact:true})).toHaveCount(2);
  await button("Flooding").click();
  await expect.poll(()=>flood).toBe(true);
  await expect(page.getByText("Vector",{exact:true})).toBeVisible();
  await button("Deselect parcel · RIO").click();
  await expect(page.locator("[data-analysis]")).toHaveCount(0);
});
