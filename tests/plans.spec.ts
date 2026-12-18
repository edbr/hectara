import { test,expect } from "@playwright/test";

for (const width of [390,1440]) {
  test("plan selection, review and Stripe handoff at "+width,async ({page})=>{
    await page.setViewportSize({width,height:844});
    await page.route("**/api/billing/*/status",route=>route.fulfill({json:{paid:false}}));
    await page.route("**/api/billing/pt-br/*",route=>route.request().method()==="POST" ?
      route.fulfill({status:303,headers:{location:"/pt-br/?billing=cancel&plan="+route.request().url().split("/").pop()+"#plans"}}) : route.fallback());
    await page.goto("/");
    await page.getByRole("link",{name:"Ver planos"}).first().click();
    await expect(page).toHaveURL(/#plans$/);
    const annual=page.getByRole("radio",{name:"Anual"});
    const weekly=page.getByRole("radio",{name:"Semanal",exact:true});
    const monthly=page.getByRole("radio",{name:"Mensal",exact:true});
    await expect(annual).toBeChecked();
    const review=page.getByRole("button",{name:"Revisar plano"});
    await review.click();
    const dialog=page.getByRole("dialog");
    await expect(dialog).toContainText("599,90");
    await expect(dialog).toContainText("238,90");
    await dialog.getByRole("button",{name:"Alterar plano"}).click();
    await expect(dialog).toBeHidden();
    for (const [radio,price,period] of [
      [weekly,"29,90","semana"],[monthly,"69,90","mês"],[annual,"599,90","ano"],
    ] as const) {
      await radio.check();
      await review.click();
      await expect(dialog).toContainText(price);
      await expect(dialog).toContainText("Um pagamento por "+period);
      await expect(dialog).toContainText("renovação automática");
      const cycle=await radio.inputValue();
      await dialog.getByRole("button",{name:"Continuar para o Stripe"}).click();
      await expect(page).toHaveURL(new RegExp("billing=cancel&plan="+cycle+"#plans$"));
      await expect(page.getByText(/Pagamento cancelado/)).toBeVisible();
      await expect(radio).toBeChecked();
    }
    expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBe(width);
  });
}
