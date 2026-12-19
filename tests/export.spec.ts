import { expect, test } from "@playwright/test";
import { localTile, tiles, mockStyles } from "./tiles";
test.beforeEach(async ({ page }) => { await mockStyles(page); await page.route(tiles, localTile); });

for (const locale of ["pt-br", "en", "es"]) {
  test(`static navigation and refresh in ${locale}`, async ({ page }) => {
    await page.goto("/");
    await page.locator(`footer a[href="/${locale}/"]`).click();
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    await page.locator(`a[href="/${locale}/app/"]`).click();
    await expect(page).toHaveURL(`/${locale}/app/`);
    expect((await page.reload())?.ok()).toBe(true);
    await expect(page.getByRole("main")).toBeVisible();
  });
}

test("language follows the URL while units and session data survive navigation", async ({ page }) => {
  // Keep the entire drawing fixture on land at neighborhood scale.
  await page.addInitScript(()=>sessionStorage.setItem("hectara.view",JSON.stringify({center:[-47.9,-15.8],zoom:14})));
  await page.goto("/en/app/");
  await expect(page.getByRole("button", { name: "Automatic" })).toHaveAttribute("aria-pressed", "true");
  await page.getByRole("button", { name: "km" }).click();
  await expect(page.getByText("Loading map…")).toHaveCount(0);
  await page.locator("canvas").click({ position: { x: 250, y: 270 } });
  await expect(page.getByRole("status")).toContainText("0 km");
  await page.locator("canvas").click({position:{x:470,y:320}});
  await expect(page.locator("aside li")).toHaveCount(1);
  const saved = await page.evaluate(() => JSON.parse(sessionStorage.getItem("hectara.measurement") ?? "null"));
  expect(saved).toBeTruthy();
  await page.getByRole("button", { name: "EN",exact:true }).click();
  await page.getByRole("link", { name: "Español" }).click();
  await expect(page).toHaveURL("/es/app/");
  await expect(page.locator("html")).toHaveAttribute("lang", "es");
  await expect(page.getByRole("heading")).toHaveText("Medir distancia");
  await expect(page.getByRole("button", { name: "km" })).toHaveAttribute("aria-pressed", "true");
  await expect(page.locator("aside li")).toHaveCount(1);
  expect(await page.evaluate(() => JSON.parse(sessionStorage.getItem("hectara.measurement") ?? "null"))).toEqual(saved);
  await page.goto("/pt-br/app/");
  await expect(page.locator("html")).toHaveAttribute("lang", "pt-BR");
  await expect.poll(() => page.evaluate(() => localStorage.getItem("hectara.locale"))).toBe("pt-br");
  await expect(page.getByRole("button", { name: "km" })).toHaveAttribute("aria-pressed", "true");
});

for (const width of [390, 768, 1440]) {
  test(`responsive measurement shell at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 844 });
    await page.goto("/pt-br/app/");
    const search = await page.getByRole("combobox").boundingBox();
    const lot = await page.getByRole("button", { name: "Ver lote" }).boundingBox();
    const satellite = await page.getByRole("button", { name: "Satélite" }).boundingBox();
    if (!search || !lot || !satellite) throw new Error("Missing toolbar");
    expect(search.x + search.width).toBeLessThan(lot.x);
    expect(lot.x + lot.width).toBeLessThan(satellite.x);
    expect(Math.abs(search.y - lot.y)).toBeLessThanOrEqual(1);
    expect(lot.y).toBe(satellite.y);
    const panel = await page.locator("aside").boundingBox();
    const map = await page.locator("section:has(.maplibregl-canvas)").boundingBox();
    if (!panel || !map) throw new Error("Missing workspace");
    const canvas = page.locator(".maplibregl-canvas");
    await expect(canvas).toBeVisible();
    const bounds = await canvas.boundingBox();
    if (!bounds) throw new Error("Missing canvas");
    for (const key of ["x", "y", "width", "height"] as const) {
      expect(Math.abs(bounds[key] - map[key])).toBeLessThan(1);
    }
    await expect(page.getByText("OpenStreetMap contributors")).toBeInViewport();
    if (width < 768) expect(panel.y).toBe(map.y + map.height);
    else {
      expect(panel.width).toBe(320);
      expect(panel.x).toBe(map.x + map.width);
    }
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(width);
    for (const target of await page.locator("a:visible:not(.maplibregl-map a), button:visible").all()) {
      const box = await target.boundingBox();
      expect(box?.width).toBeGreaterThanOrEqual(44);
      expect(box?.height).toBeGreaterThanOrEqual(44);
    }
    const help = page.getByRole("button", { name: "Como medir" });
    await help.focus();
    await page.keyboard.press("Enter");
    await expect(page.getByRole("dialog")).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(help).toBeFocused();
    await expect(page.getByRole("status")).toContainText("Nenhum ponto");
  });
}
