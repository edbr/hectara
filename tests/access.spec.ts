import {test,expect} from "@playwright/test";
import {mockAccount} from "./tiles";

test("guests reach login before the map loads", async ({page})=>{
  await mockAccount(page,false);
  const requests:string[]=[];
  page.on("request",r=>{if(r.url().includes("/tiles/")) requests.push(r.url())});
  await page.goto("/pt-br/app/");
  await expect(page).toHaveURL(/\/pt-br\/sign-in\//);
  await expect(page.locator(".maplibregl-map")).toHaveCount(0);
  expect(requests).toEqual([]);
  await page.getByRole("link",{name:"Voltar ao início"}).click();
  await expect(page.getByRole("link",{name:"Criar conta"})).toHaveAttribute("href","/pt-br/sign-up/");
});

test("signed-in users cannot open the map with a saved choice or forged success URL",async ({page})=>{
  await mockAccount(page,true);
  await page.route("**/api/billing/*/status",route=>route.fulfill({json:{paid:false}}));
  await page.addInitScript(()=>localStorage.setItem("hectara.plan.v1","annual"));
  await page.goto("/en/app/?success=true");
  await expect(page).toHaveURL(/billing=required#plans$/);
  await expect(page.locator(".maplibregl-map")).toHaveCount(0);
  await expect(page.getByText("Choose a plan to access the map.")).toBeVisible();
});
