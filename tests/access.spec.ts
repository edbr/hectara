import {test,expect} from "@playwright/test";


test("guests reach login before the map loads", async ({page})=>{
  await page.route("**/api/billing/*/status",route=>route.fulfill({status:401}));
  const requests:string[]=[];
  page.on("request",r=>{if(r.url().includes("/tiles/")) requests.push(r.url())});
  await page.goto("/pt-br/app/");
  await expect(page).toHaveURL(/\/pt-br\/sign-in\//);
  await expect(page.locator(".maplibregl-map")).toHaveCount(0);
  expect(requests).toEqual([]);
  await page.getByRole("link",{name:"Voltar ao início"}).click();
  await expect(page.getByRole("link",{name:"Entrar",exact:true})).toHaveAttribute("href","/pt-br/sign-in/");
});

test("signed-in users cannot open the map with a saved choice or forged success URL",async ({page})=>{

  await page.route("**/api/billing/*/status",route=>route.fulfill({json:{paid:false}}));
  await page.addInitScript(()=>localStorage.setItem("hectara.plan.v1","annual"));
  await page.goto("/en/app/?success=true");
  await expect(page).toHaveURL(/billing=required$/);
  await expect(page.locator(".maplibregl-map")).toHaveCount(0);
  await expect(page.getByText("Choose a plan to access the map.")).toBeVisible();
});

test("email link requires confirmation and keeps the token out of the URL",async ({page})=>{
  await page.goto("/en/sign-in/#token=example");
  await expect(page.getByRole("button",{name:"Sign in"})).toBeVisible();
  await expect(page).toHaveURL(/\/en\/sign-in\/$/);
  await page.route("**/api/billing/en/verify",route=>route.fulfill({status:303,headers:{location:"/en/sign-in/?state=expired"}}));
  await page.getByRole("button",{name:"Sign in"}).click();
  await expect(page.getByText(/Invalid or expired/)).toBeVisible();
  await page.route("**/api/billing/en/login",route=>route.fulfill({status:202}));
  await page.getByLabel("Email address").fill("buyer@example.org");
  await page.getByRole("button",{name:"Send sign-in link"}).click();
  await expect(page.getByText(/Check your email/)).toBeVisible();
});

test("verified owner can open the map without plan selection",async({page})=>{
  const {mockStyles,tiles,localTile}=await import("./tiles");
  await mockStyles(page);
  await page.route(tiles,localTile);
  await page.route("**/api/billing/*/status",route=>route.fulfill({json:{owner:true,paid:false,account:"owner",canManage:false}}));
  await page.goto("/pt-br/plans/");
  await expect(page.getByRole("radio")).toHaveCount(0);
  await expect(page.getByText("Gerenciar assinatura")).toHaveCount(0);
  await page.getByRole("link",{name:"Abrir o mapa"}).click();
  await expect(page.locator(".maplibregl-map")).toBeVisible();
});
