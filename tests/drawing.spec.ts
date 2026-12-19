import { expect, test } from "@playwright/test";
import { localTile, mockStyles, tiles } from "./tiles";

test.beforeEach(async ({ page }) => {
  await mockStyles(page);
  await page.route(tiles, localTile);
  // Keep the entire drawing fixture on land at neighborhood scale.
  await page.addInitScript(()=>sessionStorage.setItem("hectara.view",JSON.stringify({center:[-47.9,-15.8],zoom:14})));
  await page.goto("/en/app/");
  await expect(page.getByText("OpenStreetMap contributors")).toBeVisible();
  await expect(page.getByText("Loading map…")).toHaveCount(0);
});

test("draw, move, undo, change styles and units, finish and resume", async ({page}) => {
  const canvas = page.locator("canvas");
  const total = page.locator("strong");
  const segments = page.locator("aside li");
  const button = (name: string) => page.getByRole("button", {name, exact:true});
  const a = {x:180,y:270}, b = {x:390,y:210}, c = {x:590,y:310};
  await canvas.dblclick({position:a});
  await expect(total).toHaveText("0 m");
  await expect(button("Finish")).toBeDisabled();
  await canvas.click({position:b});
  await canvas.click({position:c});
  await expect(segments).toHaveCount(2);
  const original = await total.innerText();
  const distances = await segments.allTextContents();
  await canvas.dragTo(canvas, {sourcePosition:b, targetPosition:{x:400,y:420}});
  await expect(total).not.toHaveText(original);
  await expect(segments).toHaveCount(2);
  for (const [i, label] of distances.entries()) await expect(segments.nth(i)).not.toHaveText(label);
  await button("Undo").click();
  await expect(total).toHaveText(original);
  await canvas.click({position:b});
  await expect(segments).toHaveCount(2);
  await button("m").click();
  await expect(total).toHaveText(/\d m$/);
  await button("Automatic").click();
  await expect(total).toHaveText(original);
  if (await button("Satellite").isEnabled()) {
    await button("Satellite").click();
    await expect(button("Street map")).toBeEnabled();
    await expect(total).toHaveText(original);
  }
  await button("Finish").click();
  await canvas.click({position:{x:700,y:320}});
  await expect(segments).toHaveCount(2);
  await button("Edit").click();
  await canvas.click({position:{x:700,y:320}});
  await expect(segments).toHaveCount(3);
  await button("Clear").click();
  await expect(segments).toHaveCount(0);
  await expect(button("Undo")).toBeDisabled();
  await canvas.dragTo(canvas, {sourcePosition:b, targetPosition:c});
  await expect(button("Clear")).toBeDisabled();
});

test.describe("touch", () => {
  test.use({hasTouch:true, viewport:{width:390,height:844}});
  test("taps, vertex drag and pinch", async ({page}) => {
    const canvas = page.locator("canvas");
    await canvas.tap({position:{x:105,y:200}});
    await canvas.tap({position:{x:288,y:230}});
    const segments = page.locator("aside li");
    await expect(segments).toHaveCount(1);
    const total = page.locator("strong");
    const original = await total.innerText();
    const client = await page.context().newCDPSession(page);
    const y = (await canvas.boundingBox())!.y;
    const send = (type: "touchStart" | "touchMove" | "touchEnd", xs: number[]) =>
      client.send("Input.dispatchTouchEvent", {type,touchPoints:xs.map((x,id)=>({x,y:y+200,id}))});
    await send("touchStart",[105]);
    await send("touchMove",[150]);
    await send("touchMove",[180]);
    await send("touchEnd",[]);
    await expect(total).not.toHaveText(original);
    const moved = await total.innerText();
    await send("touchStart",[120,260]);
    await send("touchMove",[80,300]);
    await send("touchMove",[50,330]);
    await send("touchEnd",[]);
    await expect(segments).toHaveCount(1);
    await expect(total).toHaveText(moved);
    expect(await page.evaluate(()=>window.scrollY)).toBe(0);
  });
});

test("gravel estimates update without changing the distance path", async ({page}) => {
  const canvas = page.locator("canvas");
  for (const position of [{x:180,y:270},{x:390,y:210},{x:590,y:310}]) await canvas.click({position});
  const original = await page.locator("strong").innerText();
  const gravel = page.getByRole("button",{name:"Gravel"});
  await gravel.click();
  const volume = page.locator("aside output");
  await expect(volume).toContainText("m³");
  const first = await volume.innerText();
  await page.getByLabel("Depth (cm)").fill("7,5");
  await expect(volume).not.toHaveText(first);
  await page.getByLabel("Extra (%)").fill("-1");
  await expect(volume).toHaveText("—");
  await gravel.click();
  await expect(page.locator("strong")).toHaveText(original);
});

test("cutouts preview and redo restore the net gravel volume", async ({page}) => {
  const button = (name:string) => page.getByRole("button",{name,exact:true});
  const canvas = page.locator("canvas");
  const tap = (x:number,y:number) => canvas.click({position:{x,y}});
  await button("Gravel").click();
  await tap(150,180); await tap(600,180); await tap(600,470); await tap(150,470);
  const output = page.locator("aside output");
  const full = await output.innerText();
  const summary = page.locator("[data-selection-summary] dd");
  await expect(summary).toHaveCount(2);
  const [area,perimeter] = await summary.allTextContents();
  await button("Cut out").click();
  await tap(270,250); await tap(400,250); await tap(400,360);
  await expect(button("Apply")).toBeEnabled();
  await button("Apply").click();
  await expect(output).not.toHaveText(full);
  const net = await output.innerText();
  await expect(summary.first()).not.toHaveText(area);
  await expect(summary.last()).toHaveText(perimeter);
  await button("Undo").click();
  await expect(output).toHaveText(full);
  await expect(summary.first()).toHaveText(area);
  await button("Redo").click();
  await expect(output).toHaveText(net);
  await page.reload();
  await expect(output).toHaveText(net);
});

test("Walk filters inaccurate fixes and stops the GPS watch", async ({page}) => {
  await page.evaluate(() => {
    Object.defineProperty(navigator,"geolocation",{value:{
      watchPosition(callback:PositionCallback) {
        for (const [longitude,accuracy] of [[-44,80],[-46.65,4],[-46.6501,4]]) {
          callback({coords:{latitude:-23,longitude,accuracy}} as GeolocationPosition);
        }
        return 7;
      },
      clearWatch(id:number) { document.body.dataset.stopped=String(id); },
    }});
  });
  await page.getByRole("button",{name:"Walk",exact:true}).click();
  await expect(page.locator("aside li")).toHaveCount(1);
  await page.getByRole("button",{name:"Stop",exact:true}).click();
  await expect(page.locator("body")).toHaveAttribute("data-stopped","7");
  await page.getByRole("button",{name:"Undo",exact:true}).click();
  await expect(page.locator("strong")).toHaveText("0 m");
});

test("mobile tools reuse an outline, preserve job inputs and isolate circle and marker drawings", async ({page})=>{
  await page.setViewportSize({width:390,height:844});
  const choose = async (name:string)=>{
    await page.getByRole("button",{name:"Tools",exact:true}).click();
    await page.getByRole("dialog").getByRole("button",{name,exact:true}).click();
  };
  const tap = (x:number,y:number)=>page.locator("canvas").click({position:{x,y}});
  const output = page.locator("aside output");
  await tap(100,200); await tap(230,230); await tap(180,320);
  await choose("Area");
  await expect(output).toHaveCount(0);
  const summary=page.locator("[data-selection-summary]");
  const original=await summary.locator("dd").first().innerText();
  await summary.getByRole("button",{name:"Finish"}).click();
  await summary.getByRole("button",{name:"Edit"}).click();
  await choose("Fill dirt");
  await page.getByLabel("Depth (cm)").fill("8");
  await expect(output).toContainText("m³");
  await expect(page.getByText("Truckloads",{exact:true})).toBeVisible();
  await choose("Circle");
  await tap(130,200); await tap(230,230);
  await expect(output).toContainText("m²");
  await choose("Marker");
  await tap(170,210);
  await expect(page.getByText(/1 · -?\d+\.\d{6},/)).toBeVisible();
  await choose("Fill dirt");
  await expect(page.getByLabel("Depth (cm)")).toHaveValue("8");
  await page.reload();
  await expect(page.getByLabel("Depth (cm)")).toHaveValue("8");
  await choose("Area");
  await expect(summary.locator("dd").first()).toHaveText(original);
});

for (const touch of [false,true]) test.describe(touch ? "touch closure" : "mouse closure",()=>{
  test.use({hasTouch:touch});
  test("point 1 closes the path and Edit reopens it",async ({page})=>{
    const canvas=page.locator("canvas");
    const select=(x:number,y:number)=>touch ? canvas.tap({position:{x,y}}) : canvas.click({position:{x,y}});
    const segments=page.locator("aside li");
    const total=page.locator("aside strong");
    await select(180,270);
    await select(400,210);
    await select(180,270);
    await select(480,390);
    await expect(segments).toHaveCount(2);
    const open=await total.innerText();
    await select(180,270);
    await expect(segments.last()).toContainText("3 → 1");
    await expect(total).not.toHaveText(open);
    await select(550,420);
    await expect(segments).toHaveCount(3);
    await page.reload();
    await expect(segments.last()).toContainText("3 → 1");
    await page.getByRole("button",{name:"Edit",exact:true}).click();
    await expect(total).toHaveText(open);
    await expect(segments).toHaveCount(2);
  });
});

test("editing a finished distance keeps the lime selection stroke", async ({page}) => {
  const canvas = page.locator("canvas");
  for (const x of [180, 520]) await canvas.click({position:{x,y:270}});
  for (const name of ["Finish","Edit"]) await page.getByRole("button",{name,exact:true}).click();
  const bounds = (await canvas.boundingBox())!;
  await expect.poll(async () => {
    const sample = await page.screenshot({clip:{x:bounds.x+230,y:bounds.y+265,width:30,height:10}});
    return page.evaluate(async png => {
      const img = new Image();
      img.src = "data:image/png;base64,"+png;
      await img.decode();
      const ctx = document.createElement("canvas").getContext("2d")!;
      ctx.drawImage(img,0,0);
      const pixels = ctx.getImageData(0,0,img.width,img.height).data;
      let lime = 0;
      for (let i=0;i<pixels.length;i+=4) {
        if (Math.abs(pixels[i]-210)<5 && pixels[i+1]>250 && Math.abs(pixels[i+2]-85)<5) lime++;
      }
      return lime;
    },sample.toString("base64"));
  }).toBeGreaterThan(20);
});

test("parcel analysis uses complementary vegetation masks, clips and profiles the outline",async ({page})=>{
  const png=async(alpha:number)=>Buffer.from(await page.evaluate(a=>{
    const canvas=document.createElement("canvas");
    canvas.width=canvas.height=256;
    const ctx=canvas.getContext("2d")!;
    ctx.fillStyle="rgba(128,20,0,"+a+")";
    ctx.fillRect(0,0,256,256);
    return canvas.toDataURL().split(",")[1];
  },alpha),"base64");
  const solid=await png(1),blank=await png(0);
  const headers={"access-control-allow-origin":"*","access-control-allow-headers":"tenant-id"};
  await page.route("https://prd.plataforma.mapbiomas.org/**",route=>{
    const native=new URL(route.request().url()).searchParams.getAll("pixelValue").includes("3");
    return route.fulfill({headers,json:{url:"https://earthengine.googleapis.com/v1/projects/mapbiomas/maps/"+(native?"green":"other")+"/tiles/{z}/{x}/{y}"}});
  });
  await page.route("https://earthengine.googleapis.com/**",route=>route.fulfill({headers,contentType:"image/png",body:route.request().url().includes("/green/")?solid:blank}));
  await page.route("https://s3.amazonaws.com/elevation-tiles-prod/**",route=>route.fulfill({headers,contentType:"image/png",body:solid}));
  await page.route("https://geoservicos.ibge.gov.br/**",route=>route.fulfill({headers,json:{type:"FeatureCollection",features:[]}}));
  const button=(name:string)=>page.getByRole("button",{name,exact:true});
  await button("Gravel").click();
  for(const position of [{x:150,y:180},{x:600,y:180},{x:600,y:470},{x:150,y:470}]) await page.locator("canvas").click({position});
  await button("Layers").click();
  await page.getByLabel("Clip thematic layers to parcel").check();
  await button("Vegetation").click();
  // A closed outline starts analysis automatically, even before opening Layers.
  const analysis=page.locator("[data-analysis]");
  await expect(analysis.getByText("Native vegetation")).toBeVisible();
  await expect(analysis.getByText("100%",{exact:true})).toBeVisible();
  await expect(analysis.locator("dd")).toHaveText(["20 m","20 m","0 m","0%","100%","—"]);
  await expect(analysis.locator("svg[viewBox='0 0 240 68'] polyline")).toHaveCount(1);
  await expect(page.getByText(/Detail unavailable/)).toHaveCount(0);
});

test("tools search matches accents and one-tap favorites persist",async({page})=>{
  await page.setViewportSize({width:390,height:844});
  await page.goto("/pt-br/app/");
  const picker=page.getByRole("dialog");
  const open=()=>page.getByRole("button",{name:"Ferramentas",exact:true}).click();
  await open();
  await picker.screenshot({path:test.info().outputPath("tools.png")});
  const search=picker.getByRole("textbox");
  await search.fill("iluminacao");
  await expect(picker.getByText("Iluminação",{exact:false}).first()).toBeVisible();
  await search.fill("areia");
  await picker.getByRole("button",{name:"Favoritos · Areia"}).click();
  await expect(picker.getByRole("button",{name:"Favoritos · Areia"})).toHaveAttribute("aria-pressed","true");
  await search.fill("xyzxyz");
  await picker.getByRole("button",{name:"Ver todas"}).click();
  await page.keyboard.press("Escape");
  await page.reload();
  await open();
  await expect(picker.getByRole("button",{name:"Areia",exact:true})).toBeVisible();
  await expect(picker.getByRole("button",{name:"Distância",exact:true})).toHaveAttribute("aria-pressed","true");
  await picker.getByRole("button",{name:"Fechar"}).click();
  await expect(picker).toBeHidden();
});
