import { test, expect } from "@playwright/test";
import { localTile, mockStyles, tiles } from "./tiles";

test.use({viewport:{width:390,height:844},hasTouch:true});
test.beforeEach(async ({page}) => {
  await mockStyles(page);
  await page.route(tiles,localTile);
  await page.goto("/pt-br/app/");
  await expect(page.getByRole("button",{name:"Ver lote"})).toBeEnabled();
});

test("local coordinate entry and touch selection preserve the path", async ({page}) => {
  await page.locator("canvas").tap({position:{x:195,y:210}});
  await expect(page.locator("strong")).toHaveText("0 m");
  const input = page.getByRole("combobox");
  await input.fill("-22,95; -43,19");
  await page.getByRole("option").tap();
  await expect(page.locator(".search-pin")).toBeVisible();
  await expect(page.getByRole("button",{name:"Visão geral"})).toBeVisible();
  await page.getByRole("button",{name:"Limpar busca"}).click();
  await expect(page.locator(".search-pin")).toHaveCount(0);
  await expect(page.locator("strong")).toHaveText("0 m");
});

test("partial addresses, keyboard selection and no matches", async ({page}) => {
  let country = "";
  await page.route("https://api.maptiler.com/geocoding/**", route => {
    const url = new URL(route.request().url());
    country = url.searchParams.get("country") ?? "";
    return route.fulfill({headers:{"access-control-allow-origin":"*"},json:{
      features:url.pathname.includes("Paul") ? [
        {place_name:"Avenida Paulista, São Paulo",place_type:["street"],center:[-46.65,-23.56]},
        {place_name:"Avenida Paulista 1578, São Paulo",place_type:["address"],center:[-46.656,-23.5615]},
      ] : [],
    }});
  });
  const input = page.getByRole("combobox");
  await input.fill("Av Paul");
  await expect(page.getByRole("option").or(page.getByText(/Busca por nome indisponível/)).first()).toBeVisible();
  test.skip(await page.getByText(/Busca por nome indisponível/).isVisible(), "No MapTiler key configured");
  await expect(page.getByRole("option")).toHaveCount(2);
  expect(country).toBe("br");
  await input.fill("Av Paul ");
  await expect(page.getByRole("option")).toHaveCount(2);
  await input.press("ArrowDown");
  await input.press("ArrowDown");
  await input.press("Enter");
  await expect(input).toHaveValue("Avenida Paulista 1578, São Paulo");
  await expect(page.getByRole("button",{name:"Visão geral"})).toBeVisible();
  await expect(page.locator("strong")).toHaveText("—");
  await input.fill("xyzxyz");
  await expect(page.getByText(/Nenhum resultado/)).toBeVisible();
});

test("the first address takes precedence over a previous view and opens without drawing",async ({page})=>{
  await page.evaluate(()=>sessionStorage.setItem("hectara.view",JSON.stringify({center:[-53,-14],zoom:8})));
  await page.goto("/");
  await page.getByRole("combobox").fill("-23.5615, -46.656");
  await page.getByRole("option").tap();
  await expect(page).toHaveURL("/pt-br/app/");
  await expect(page.locator(".search-pin")).toBeVisible();
  await expect(page.getByRole("combobox")).toHaveValue("-23.5615, -46.656");
  await expect(page.getByRole("button",{name:"Visão geral"})).toBeEnabled();
  await expect(page.locator("strong")).toHaveText("—");
  const view = await page.evaluate(()=>JSON.parse(sessionStorage.getItem("hectara.view")!));
  expect(view.zoom).toBe(19);
  expect(view.center[0]).toBeCloseTo(-46.656,5);
});
