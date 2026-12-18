import { expect, test } from "@playwright/test";
import { localTile, tiles, mockStyles } from "./tiles";
test.beforeEach(async ({page}) => mockStyles(page));

test("street navigation, credits and opt-in location", async ({ page }) => {
  const urls: string[] = [];
  await page.route(tiles, (route) => {
    urls.push(route.request().url());
    return localTile(route);
  });
  await page.addInitScript(() => {
    Object.defineProperty(navigator, "geolocation", { value: {
      getCurrentPosition(_: unknown, reject: (error: { code: number }) => void) {
        document.body.dataset.requested = "yes";
        reject({ code: 1 });
      },
    } });
  });
  await page.goto("/en/app/");
  await expect(page.getByText("OpenStreetMap contributors")).toBeVisible();
  await expect(page.getByText("Loading map…")).toHaveCount(0);
  await expect(page.getByText("Could not load the map.")).toHaveCount(0);
  const scale = page.locator(".maplibregl-ctrl-scale");
  await expect(scale).toContainText("km");
  const initial = await scale.textContent();
  await page.getByRole("button", { name: "Zoom in" }).click();
  await expect(scale).not.toHaveText(initial!);
  await expect.poll(() => urls.some(url => url.includes("/5/"))).toBe(true);
  await expect(page.locator("body")).not.toHaveAttribute("data-requested");
  await page.getByRole("button", { name: "My location" }).click();
  await expect(page.getByText("Location permission denied.")).toBeVisible();
});

test("tile errors offer a recoverable retry", async ({ page }) => {
  await page.route(tiles, route => route.abort());
  await page.goto("/en/app/");
  await expect(page.getByText("Could not load the map.")).toBeVisible();
  await page.route(tiles, localTile);
  await page.getByRole("button", { name: "Retry" }).click();
  await expect(page.getByText("Loading map…")).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Retry" })).toHaveCount(0);
  await expect(page.locator("canvas")).toHaveCount(1);
});

test("property zoom preserves center and measurement and supports close GPS view", async ({page, context}) => {
  await page.setViewportSize({width:390,height:844});
  await page.route(tiles, localTile);
  await context.setGeolocation({ longitude: -43.2, latitude: -22.9, accuracy: 5 });
  await context.grantPermissions(["geolocation"]);
  await page.goto("/en/app/");
  const view = () => page.evaluate(() => JSON.parse(sessionStorage.getItem("hectara.view") ?? "{}"));
  const button = (name:string) => page.getByRole("button", {name, exact:true});
  await button("Property view").click();
  await expect.poll(async () => (await view()).zoom).toBe(19);
  const {center} = await view();
  expect(center[0]).toBeCloseTo(-53, 6);
  expect(center[1]).toBeCloseTo(-14, 6);
  const canvas = page.locator("canvas");
  await canvas.click({position:{x:120,y:200}});
  await canvas.click({position:{x:220,y:200}});
  const total = page.locator("strong");
  await expect(total).toHaveText(/^14[.,]\d+ m$/);
  const measured = await total.innerText();
  await button("Overview").click();
  await expect.poll(async () => (await view()).zoom).toBeLessThan(3);
  await button("My location").click();
  await expect.poll(async () => (await view()).zoom).toBe(19);
  expect((await view()).center[0]).toBeCloseTo(-43.2, 6);
  for (let level = 20; level <= 23; level++) {
    await button("Zoom in").click();
    await expect.poll(async () => (await view()).zoom).toBe(level);
  }
  await expect(button("Zoom in")).toBeDisabled();
  await expect(total).toHaveText(measured);
});

test("satellite roads change the canvas and persist across basemap switches", async ({page}) => {
  await page.setViewportSize({width:390,height:844});
  await page.route(tiles,localTile);
  await page.goto("/en/app/");
  const button = (name:string) => page.getByRole("button",{name, exact:true});
  await expect(button("Property view")).toBeEnabled();
  test.skip(await button("Satellite").isDisabled(), "Satellite style unavailable");
  await expect(button("Roads")).toHaveCount(0);
  await button("Satellite").click();
  const roads = button("Roads");
  await expect(roads).toBeEnabled();
  await expect(roads).toHaveAttribute("aria-pressed","false");
  const canvas = page.locator("canvas");
  const box = (await canvas.boundingBox())!;
  const middle = () => page.screenshot({clip:{
    x: box.x + box.width / 2 - 30, y: box.y + box.height / 2 - 15, width:60, height:30,
  }});
  const before = await middle();
  await roads.click();
  await expect(roads).toHaveAttribute("aria-pressed","true");
  await expect.poll(async () => (await middle()).equals(before)).toBe(false);
  await button("Street map").click();
  await expect(roads).toHaveCount(0);
  await button("Satellite").click();
  await expect(roads).toBeEnabled();
  await expect(roads).toHaveAttribute("aria-pressed","true");
  await roads.click();
  await expect.poll(async () => (await middle()).equals(before)).toBe(true);
});

test("hybrid opens imagery with roads and preserves the gravel selection", async ({page}) => {
  await page.setViewportSize({width:390,height:844});
  await page.route(tiles,localTile);
  // Keep the entire drawing fixture on land at neighborhood scale.
  await page.addInitScript(()=>sessionStorage.setItem("hectara.view",JSON.stringify({center:[-47.9,-15.8],zoom:14})));
  await page.goto("/en/app/");
  const button = (name:string) => page.getByRole("button",{name,exact:true});
  await expect(button("Property view")).toBeEnabled();
  test.skip(await button("Satellite").isDisabled(), "Satellite style unavailable");
  await button("Gravel").click();
  for (const position of [{x:100,y:200},{x:230,y:230},{x:180,y:320}]) {
    await page.locator("canvas").click({position});
  }
  const volume = page.locator("aside output");
  await expect(volume).toContainText("m³");
  const original = await volume.innerText();
  await button("Hybrid").click();
  await expect(button("Roads")).toHaveAttribute("aria-pressed","true");
  await expect(volume).toHaveText(original);
  await button("Street map").click();
  await button("Satellite").click();
  await expect(button("Roads")).toHaveAttribute("aria-pressed","false");
});

test("Brazil restriction rejects foreign GPS, saved views and taps on the mask",async ({page,context})=>{
  await page.setViewportSize({width:390,height:844});
  await page.route(tiles,localTile);
  await context.setGeolocation({longitude:-57.5759,latitude:-25.2637});
  await context.grantPermissions(["geolocation"]);
  await page.addInitScript(()=>sessionStorage.setItem("hectara.view",JSON.stringify({center:[-57.5759,-25.2637],zoom:19})));
  await page.goto("/en/app/");
  const button = (name:string)=>page.getByRole("button",{name,exact:true});
  await expect(button("Property view")).toBeEnabled();
  await page.locator("canvas").click({position:{x:80,y:340}});
  await expect(page.locator("strong")).toHaveText("—");
  await button("My location").click();
  await expect(page.getByText("Outside Brazil.")).toBeVisible();
  await button("Property view").click();
  await expect.poll(()=>page.evaluate(()=>JSON.parse(sessionStorage.getItem("hectara.view")!).center[0])).toBeCloseTo(-53,4);
});
