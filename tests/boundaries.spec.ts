import { test, expect } from "@playwright/test";
import { sigefEndpoint } from "../src/features/boundaries/sigef";
import { mockStyles, localTile, tiles } from "./tiles";

test.beforeEach(async ({page}) => {
  await mockStyles(page);
  await page.route(tiles, localTile);
});

test("administrative archives load with HTTP range requests, and layer settings survive navigation", async ({page}) => {
  const hits = new Set<string>();
  page.on("response", response => {
    if (response.status() === 206 && response.request().headers().range) hits.add(new URL(response.url()).pathname);
  });
  await page.goto("/en/app/");
  const button = (name:string) => page.getByRole("button",{name,exact:true});
  await button("Layers").click();
  await expect.poll(() => hits.has("/tiles/states.pmtiles")).toBe(true);
  await button("Municipalities").click();
  await expect(button("Municipalities")).toHaveAttribute("aria-pressed","true");
  await page.evaluate(() => sessionStorage.setItem("hectara.view",JSON.stringify({center:[-49,-19],zoom:8})));
  await page.reload();
  await button("Layers").click();
  await expect(button("Municipalities")).toHaveAttribute("aria-pressed","true");
  await expect.poll(() => hits.has("/tiles/municipalities.pmtiles")).toBe(true);
  await expect(page.getByText("Could not load the map.")).toHaveCount(0);
});

test("SIGEF only activates at rural zoom and warns when records are truncated", async ({page}) => {
  let calls = 0;
  await page.route(sigefEndpoint+"**", route => {
    calls++;
    return route.fulfill({headers:{"Access-Control-Allow-Origin":"*"},json:{
      type:"FeatureCollection",features:[],numberMatched:2000,
    }});
  });
  await page.goto("/en/app/");
  const button = (name:string) => page.getByRole("button",{name,exact:true});
  await button("Layers").click();
  await button("SIGEF").click();
  await expect(page.getByText("Zoom in to level 12.")).toBeVisible();
  expect(calls).toBe(0);
  await button("View rural example").click();
  await expect(page.getByText("Partial results. Zoom in further.")).toBeVisible();
  expect(calls).toBe(1);
  await button("SIGEF").click();
  await expect(button("SIGEF")).toHaveAttribute("aria-pressed","false");
});

test("unavailable archives do not disable the underlying map", async ({page}) => {
  await page.addInitScript(()=>{
    sessionStorage.setItem("hectara.view",JSON.stringify({center:[-49,-19],zoom:13}));
    localStorage.setItem("hectara.boundaries.v1",JSON.stringify(["states","car"]));
  });
  let carRequests=0;
  await page.route("**/car.pmtiles",route=>{carRequests++;return route.abort();});
  await page.route("**/states.pmtiles",route=>route.abort());
  await page.goto("/en/app/");
  const button = (name:string) => page.getByRole("button",{name,exact:true});
  await button("Layers").click();
  await expect(button("CAR")).toHaveCount(0);
  await expect(page.getByText("Archive unavailable.")).toBeVisible();
  expect(carRequests).toBe(0);
  await expect(button("Property view")).toBeEnabled();
  await page.locator("canvas").click({position:{x:220,y:310}});
  await expect(page.locator("strong")).toHaveText("0 m");
});

test("mobile terrain uses national sources even in Rio", async ({page}) => {
  await page.setViewportSize({width:390,height:844});
  await page.addInitScript(()=>sessionStorage.setItem("hectara.view",JSON.stringify({center:[-43.25,-22.95],zoom:14})));
  let drainage=false;
  await page.route("https://geoservicos.ibge.gov.br/**",route=>{
    if(route.request().url().includes("GetFeature")) drainage=true;
    return route.fulfill({headers:{"Access-Control-Allow-Origin":"*"},json:{type:"FeatureCollection",features:[]}});
  });
  await page.route("https://s3.amazonaws.com/elevation-tiles-prod/**",localTile);
  await page.goto("/en/app/");
  const button = (name:string) => page.getByRole("button",{name,exact:true});
  await button("Layers").click();
  await expect(button("Rio · IPP")).toHaveCount(0);
  await expect(button("Brazil")).toHaveCount(0);
  await expect(button("Rio de Janeiro")).toHaveCount(0);
  await expect(button("São Paulo")).toHaveCount(0);
  await button("Waterways").click();
  await expect.poll(()=>drainage).toBe(true);
  await page.getByRole("slider",{name:/Opacity/}).fill("35");
  await button("Relief").click();
  await expect(button("Waterways")).toHaveAttribute("aria-pressed","false");
  await button("Relief").click();
  await expect(page.getByRole("slider",{name:/Opacity/})).toHaveCount(0);
});

test("national overlays default to Brazil and request regional data outside Rio",async ({page})=>{
  await page.addInitScript(()=>sessionStorage.setItem("hectara.view",JSON.stringify({center:[-60,-3],zoom:10})));
  const seen = new Set<string>();
  await page.route("https://geoservicos.ibge.gov.br/**",route=>{
    const params = new URL(route.request().url()).searchParams;
    if (params.get("srs")==="EPSG:3857" && Number(params.get("bbox")?.split(",")[0]) < -6000000) {
      seen.add(params.get("layers")!);
    }
    return localTile(route);
  });
  let elevation = false;
  await page.route("https://s3.amazonaws.com/elevation-tiles-prod/**",route=>{
    elevation=true;
    return localTile(route);
  });
  await page.goto("/en/app/");
  const button = (name:string) => page.getByRole("button",{name,exact:true});
  await button("Layers").click();
  await expect(button("Brazil")).toHaveCount(0);
  for (const [label,pattern] of [["Flooding","inundacao"],["Waterways","drenagem"],["Protected","Conservacao"],
    ["Vegetation","vegetacao"],["Land use","2020_Brasil"]]) {
    await button(label).click();
    await expect.poll(()=>[...seen].some(key=>key.includes(pattern))).toBe(true);
  }
  await button("Slope").click();
  await expect.poll(()=>elevation).toBe(true);
  await expect(page.getByText("30°+")).toBeVisible();
  await expect(page.getByText("Could not load the map.")).toHaveCount(0);
});

test("close zoom compares MapBiomas and vector drainage with context tools",async ({page})=>{
  await page.addInitScript(()=>sessionStorage.setItem("hectara.view",JSON.stringify({center:[-60,-3],zoom:15})));
  let imagery=false, streams=false;
  const errors:string[]=[];
  page.on("pageerror",e=>errors.push(e.message));
  await page.route("https://prd.plataforma.mapbiomas.org/**",route=>route.fulfill({
    headers:{"access-control-allow-origin":"*","access-control-allow-headers":"tenant-id"},
    json:{url:"https://earthengine.googleapis.com/v1/projects/mapbiomas/maps/test/tiles/{z}/{x}/{y}"}
  }));
  await page.route("https://earthengine.googleapis.com/**",route=>{imagery=true;return localTile(route);});
  await page.route("https://geoservicos.ibge.gov.br/**",route=>{
    streams=route.request().url().includes("service=WFS");
    return route.fulfill({headers:{"access-control-allow-origin":"*"},json:{type:"FeatureCollection",features:[]}});
  });
  await page.route("https://s3.amazonaws.com/elevation-tiles-prod/**",localTile);
  await page.goto("/en/app/");
  const button=(name:string)=>page.getByRole("button",{name,exact:true});
  await button("Layers").click();
  await button("Vegetation").click();
  await expect.poll(()=>imagery).toBe(true);
  await page.getByLabel("Compare layers").check();
  await button("Waterways").click();
  await expect.poll(()=>streams).toBe(true);
  await expect(page.getByRole("slider",{name:/Opacity/})).toHaveCount(2);
  await button("Contours").click();
  await button("3D").click();
  await expect(page.getByText(/Δ 10 m/)).toBeVisible();
  await button("3D").click();
  await button("Contours").click();
  expect(errors).toEqual([]);
});

test("tap inside SIGEF selects the full source polygon with its cutout", async ({page})=>{
  const outer=[[-48,-15.9],[-47.8,-15.9],[-47.8,-15.7],[-48,-15.7],[-48,-15.9]];
  const hole=[[-47.98,-15.88],[-47.98,-15.87],[-47.97,-15.87],[-47.98,-15.88]];
  await page.route(sigefEndpoint+"**", route=>route.fulfill({headers:{"Access-Control-Allow-Origin":"*"},json:{
    type:"FeatureCollection",features:[{type:"Feature",properties:{status:"CERTIFICADA",municipio_id:5300108},
      geometry:{type:"MultiPolygon",coordinates:[[outer,hole]]}}],
  }}));
  await page.addInitScript(()=>sessionStorage.setItem("hectara.view",JSON.stringify({center:[-47.9,-15.8],zoom:9})));
  await page.goto("/en/app/");
  const button=(name:string)=>page.getByRole("button",{name,exact:true});
  const toolbar=page.getByRole("group",{name:"Map tools"});
  const group=toolbar.getByRole("group",{name:"Selection and editing"});
  const parcel=group.getByRole("button",{name:"Parcel",exact:true});
  await expect(parcel).toHaveAttribute("title",/SIGEF/);
  await expect(group.getByRole("button")).toHaveCount(4);
  await parcel.click();
  await expect(parcel).toHaveAttribute("aria-pressed","true");
  await expect(button("Layers")).toHaveAttribute("aria-expanded","false");
  await expect(page.getByRole("status").filter({hasText:"SIGEF parcels in view."})).toBeVisible();
  await page.locator("canvas").click();
  await expect(button("Save area")).toBeVisible();
  await expect(toolbar.getByRole("button",{name:"Brush"})).toBeVisible();
  const valuation=page.locator("[data-valuation]");
  await expect(valuation).toContainText("DF-2808");
  await expect(valuation).toContainText("44,755.45");
  for (const host of ["prd.plataforma.mapbiomas.org","geoservicos.ibge.gov.br","s3.amazonaws.com"])
    await page.route("https://"+host+"/**",route=>route.abort());
  await expect(page.locator("[data-valuation] + div > [data-analysis]:first-child")).toBeVisible();
  await expect(button("Layers")).toHaveAttribute("aria-expanded","false");
  const estimated=await valuation.locator("output").innerText();
  await button("Land only").click();
  await expect(valuation.locator("output")).not.toHaveText(estimated);
  const state=await page.evaluate(()=>JSON.parse(sessionStorage.getItem("hectara.measurement")!));
  expect(state.vertices.map((v:{coordinate:number[]})=>v.coordinate)).toEqual(outer.slice(0,-1));
  expect(state.holes[0].map((v:{coordinate:number[]})=>v.coordinate)).toEqual(hole.slice(0,-1));
  await button("Undo").click();
  await expect(button("Save area")).toHaveCount(0);
  await expect(valuation).toHaveCount(0);
});

test("Atlas lookup works without drawing or requesting a parcel",async({page})=>{
  await page.goto("/pt-br/app/");
  await page.getByRole("button",{name:"Camadas",exact:true}).click();
  await page.getByText("INCRA · Atlas 2025",{exact:true}).click();
  await page.getByLabel("Município ou código IBGE").fill("goiania");
  await page.getByRole("button",{name:"Goiânia · GO",exact:true}).click();
  const card=page.locator("[data-valuation]");
  await expect(card).toContainText("59.197,05");
  await expect(card.locator("output")).toHaveCount(0);
});
