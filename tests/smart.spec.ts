import { test, expect, type Page } from "@playwright/test";
import { showAutoSelection } from "../src/features/measurement/jobs";
import { mockStyles, tiles } from "./tiles";

// Place the tap at the center of a known raster tile at map zoom 14.
const center = [
  (12023.5 / 32768) * 360 - 180,
  (Math.atan(Math.sinh(Math.PI * (1 - (2 * 17840.5) / 32768))) * 180) / Math.PI,
];
test.beforeEach(async ({ page }) => {
  await mockStyles(page);
  await page.addInitScript(
    (c) => sessionStorage.setItem("hectara.view", JSON.stringify({ center: c, zoom: 14 })),
    center,
  );
  const tile = await page.evaluate(() => {
    const c = document.createElement("canvas");
    c.width = c.height = 256;
    const ctx = c.getContext("2d")!;
    ctx.fillStyle = "#1a3522";
    ctx.fillRect(0, 0, 256, 256);
    ctx.fillStyle = "#d5b17f";
    ctx.fillRect(38, 38, 180, 180);
    return c.toDataURL().split(",")[1];
  });
  await page.route(tiles, (r) =>
    r.fulfill({
      headers: { "access-control-allow-origin": "*" },
      contentType: "image/png",
      body: Buffer.from(tile, "base64"),
    }),
  );
  for (const host of ["prd.plataforma.mapbiomas.org", "geoservicos.ibge.gov.br", "s3.amazonaws.com"])
    await page.route("https://" + host + "/**", (r) => r.abort());
  await page.goto("/en/app/");
  await expect(page.getByRole("button", { name: "Property view" })).toBeEnabled();
});
const button = (page: Page, name: string) => page.getByRole("button", { name, exact: true });
async function choose(page: Page, name: string) {
  await button(page, "Tools").click();
  await page.getByRole("dialog").getByRole("button", { name, exact: true }).click();
}
if (!showAutoSelection) {
  for (const mode of ["roads", "similar"])
    test("hidden " + mode + " restores the outline in Area", async ({ page }) => {
      await choose(page, "Area");
      const canvas = page.locator("canvas");
      for (const position of [
        { x: 150, y: 240 },
        { x: 400, y: 240 },
        { x: 400, y: 420 },
      ])
        await canvas.click({ position });
      const result = page.locator("[data-selection-summary] dd").first();
      const area = await result.innerText();
      await page.evaluate((value) => sessionStorage.setItem("hectara.tool", value), mode);
      await page.reload();
      await expect(result).toHaveText(area);
      await expect(button(page, "Brush")).toBeVisible();
      await button(page, "Tools").click();
      const picker = page.getByRole("dialog");
      await expect(picker.getByRole("button", { name: "Area", exact: true })).toHaveAttribute(
        "aria-pressed",
        "true",
      );
      for (const label of ["Between roads", "Similar imagery"]) {
        await picker.getByRole("textbox").fill(label);
        await expect(picker.getByText("No matching tools.")).toBeVisible();
      }
    });
} else {
  test("road tap traces an enclosed area, supports erase, undo and repaint", async ({ page }) => {
    const [x, y] = center;
    const geometry = [
      [-1, -1],
      [1, -1],
      [1, 1],
      [-1, 1],
      [-1, -1],
    ].map(([a, b]) => ({ lon: x + a * 0.005, lat: y + b * 0.005 }));
    let found = true;
    await page.route("https://overpass-api.de/**", (r) =>
      r.fulfill({
        headers: { "access-control-allow-origin": "*" },
        json: { elements: found ? [{ nodes: [1, 2, 3, 4, 1], geometry }] : [] },
      }),
    );
    await choose(page, "Between roads");
    await page.locator("canvas").click();
    const result = page.locator("[data-selection-summary] dd").first();
    await expect(result).toBeVisible();
    const original = await result.innerText();
    found = false;
    await page.locator("canvas").click();
    await expect(page.getByText(/No closed road loop/)).toBeVisible();
    await expect(result).toHaveText(original);
    await button(page, "Erase").click();
    const brush = page.locator("[data-brush]");
    await brush.click();
    await expect(result).not.toHaveText(original);
    await button(page, "Undo").click();
    await expect(result).toHaveText(original);
    await button(page, "Redo").click();
    await expect(result).not.toHaveText(original);
    await button(page, "Brush").click();
    await brush.click();
    await expect(result).toHaveText(original);
    await button(page, "Edit points").click();
    await button(page, "Layers").click();
    await expect(page.locator("[data-analysis]")).toBeVisible();
  });
  test("similar imagery measures the connected field without including the background", async ({ page }) => {
    test.skip(await button(page, "Satellite").isDisabled(), "Satellite unavailable");
    await choose(page, "Similar imagery");
    await expect(button(page, "Street map")).toBeEnabled();
    await page.locator("canvas").click();
    await expect(page.locator("[data-selection-summary]")).toBeVisible({ timeout: 12000 });
    const count = await page.evaluate(
      () => JSON.parse(sessionStorage.getItem("hectara.measurement")!).vertices.length,
    );
    expect(count).toBeGreaterThanOrEqual(4);
    expect(count).toBeLessThan(12);
  });
}

test("a continuous brush stroke extends a hand-drawn field and undoes in one step", async ({ page }) => {
  await choose(page, "Area");
  const canvas = page.locator("canvas");
  for (const [x, y] of [
    [150, 240],
    [400, 240],
    [400, 420],
    [150, 420],
  ])
    await canvas.click({ position: { x, y } });
  const result = page.locator("[data-selection-summary] dd").first();
  const initial = await result.innerText();
  await button(page, "Brush").click();
  const box = (await page.locator("[data-brush]").boundingBox())!;
  await page.mouse.move(box.x + 380, box.y + 300);
  await page.mouse.down();
  await page.mouse.move(box.x + 510, box.y + 325, { steps: 16 });
  await page.mouse.up();
  await expect(result).not.toHaveText(initial);
  await button(page, "Undo").click();
  await expect(result).toHaveText(initial);
});

test("finished gravel outlines can be edited with the eraser", async ({ page }) => {
  await button(page, "Gravel").click();
  const canvas = page.locator("canvas");
  for (const [x, y] of [[150, 240], [400, 240], [400, 420], [150, 420]]) {
    await canvas.click({ position: { x, y } });
  }
  await button(page, "Finish").click();
  const toolbar = page.getByRole("group", { name: "Map tools" });
  for (const name of ["Edit points", "Brush", "Erase"]) {
    await expect(toolbar.getByRole("button", { name, exact: true })).toBeVisible();
  }
  await expect(toolbar.getByText("Choose a tool to edit the area.")).toBeVisible();
  await expect(page.locator("aside").getByText("Choose a tool to edit the area.")).toHaveCount(0);
  const area = page.locator("[data-selection-summary] dd").first();
  const before = await area.innerText();
  await button(page, "Erase").click();
  await expect(toolbar.getByRole("slider", { name: /Diameter/ })).toBeVisible();
  await page.locator("[data-brush]").click({ position: { x: 280, y: 310 } });
  await expect(area).not.toHaveText(before);
  await button(page, "Edit points").click();
  await expect(page.locator("[data-brush]")).toHaveCount(0);
  await button(page, "Undo").click();
  await expect(area).toHaveText(before);
});

test("edit tools stay on the map before drawing and after clearing", async ({page})=>{
  const rail=page.getByRole("group",{name:"Map tools"});
  const edit=(name:string)=>rail.getByRole("button",{name,exact:true});
  await expect(edit("Edit points")).toBeVisible();
  await expect(edit("Brush")).toBeDisabled();
  await expect(edit("Erase")).toBeDisabled();
  await edit("Edit points").click();
  for(const [x,y] of [[150,240],[400,240],[400,420]])
    await page.locator("canvas").click({position:{x,y}});
  await expect(edit("Brush")).toBeEnabled();
  await expect(edit("Erase")).toBeEnabled();
  await edit("Clear").click();
  await expect(edit("Edit points")).toBeVisible();
  await expect(edit("Brush")).toBeDisabled();
  await expect(edit("Erase")).toBeDisabled();
});

test("mobile parcel selection switches directly to point editing",async({page})=>{
  await page.setViewportSize({width:390,height:844});
  const tools=page.getByRole("group",{name:"Selection and editing"});
  const parcel=tools.getByRole("button",{name:"Parcel",exact:true});
  const points=tools.getByRole("button",{name:"Edit points"});
  await parcel.click();
  await expect(parcel).toHaveAttribute("aria-pressed","true");
  await expect(points).toContainText("Points");
  await points.click();
  await expect(points).toHaveAttribute("aria-pressed","true");
  await expect(parcel).toHaveAttribute("aria-pressed","false");
  await expect(tools.getByRole("button",{name:"Brush"})).toBeDisabled();
});
