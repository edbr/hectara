import { test,expect } from "@playwright/test";

for (const width of [390,1440]) {
  test("plan selection, review and Stripe handoff at "+width,async ({page})=>{
    await page.setViewportSize({width,height:844});
    await page.route("**/api/billing/*/status",route=>route.fulfill({json:{paid:false}}));
    await page.route("**/api/billing/pt-br/*",route=>route.request().method()==="POST" ?
      route.fulfill({status:303,headers:{location:"/pt-br/plans/?billing=cancel&plan="+route.request().url().split("/").pop()}}) : route.fallback());
    await page.goto("/");
    await page.getByRole("link",{name:"Ver planos"}).first().click();
    await expect(page).toHaveURL("/pt-br/plans/");
    const annual=page.getByRole("radio",{name:"Anual"});
    const weekly=page.getByRole("radio",{name:"Semanal",exact:true});
    const monthly=page.getByRole("radio",{name:"Mensal",exact:true});
    await expect(annual).toBeChecked();
    const review=page.getByRole("button",{name:"Continuar com o plano"});
    await review.click();
    const dialog=page.getByRole("dialog");
    await expect(dialog).toHaveAccessibleName("Revisar plano");
    await expect(dialog).toContainText("599,90");
    await expect(dialog).toContainText("238,90");
    await dialog.getByRole("button",{name:"Alterar plano"}).click();
    await expect(dialog).toBeHidden();
    for (const [radio,price,period] of [
      [weekly,"39,90","semana"],[monthly,"69,90","mês"],[annual,"599,90","ano"],
    ] as const) {
      await radio.check();
      await review.click();
      await expect(dialog).toContainText(price);
      await expect(dialog).toContainText("Um pagamento por "+period);
      await expect(dialog).toContainText("renovação automática");
      const cycle=await radio.inputValue();
      await dialog.getByRole("button",{name:"Continuar para o Stripe"}).click();
      await expect(page).toHaveURL(new RegExp("billing=cancel&plan="+cycle+"$"));
      await expect(page.getByText(/Pagamento cancelado/)).toBeVisible();
      await expect(radio).toBeChecked();
    }
    expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBe(width);
  });
}

test("homepage previews area and length estimates before navigating to pricing",async({page})=>{
  await page.setViewportSize({width:390,height:844});
  await page.goto("/");
  await expect(page.locator("header a[href*='/app/']")).toHaveCount(0);
  await expect(page.getByRole("radio")).toHaveCount(0);
  await expect(page.locator('a[href="/pt-br/plans/"]')).toHaveCount(3);
  const demo=page.locator('section[aria-labelledby="estimate-title"]');
  await expect(demo.getByRole("button")).toHaveCount(11);
  await expect(demo.locator("output").first()).toHaveText("5 m³");
  await demo.getByLabel("Área útil (m²)").fill("200");
  await expect(demo.locator("output").first()).toHaveText("10 m³");
  await demo.getByRole("button",{name:"Cerca",exact:true}).click();
  await expect(demo.getByLabel("Comprimento (m)")).toHaveValue("40");
  await demo.getByRole("button",{name:"Areia"}).click();
  await expect(demo.getByLabel("Área útil (m²)")).toHaveValue("200");
  expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBe(390);
  await demo.getByRole("link",{name:"Ver planos"}).click();
  await expect(page).toHaveURL("/pt-br/plans/");
  await expect(page.getByRole("heading",{level:1})).toHaveText("Escolha seu plano");
});
