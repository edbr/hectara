import { test, expect } from "@playwright/test";

for (const width of [390, 1440])
  test("interactive property and budget at " + width, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    await page.route("**/api/billing/*/status", (route) => route.fulfill({ status: 401 }));
    await page.goto("/");
    await page.waitForTimeout(1300);
    await page.screenshot({ path: test.info().outputPath("landing-" + width + ".png") });
    const grip = page.getByRole("button", { name: "Mover ponto 1" });
    const area = page.locator(".demoReadout b").first();
    const initial = await area.innerText();
    await grip.press("ArrowRight");
    await expect(area).not.toHaveText(initial);
    await page.getByRole("button", { name: "Distância", exact: true }).click();
    await expect(page.locator(".demoReadout")).toContainText("Trechos");
    await page.getByRole("button", { name: "Restaurar exemplo" }).click();
    await expect(area).toHaveText(initial);
    await page.getByRole("button", { name: "Usar na calculadora" }).click();
    const field = page.getByLabel("Área útil (m²)");
    expect(parseFloat(await field.inputValue())).toBeCloseTo(parseFloat(initial.replace(",", ".")), 1);
    await field.fill("500");
    await expect(page.locator("#estimate output").last()).toContainText("9.000,00");
    await page.getByLabel("Preço (R$/m³)").fill("120");
    await expect(page.locator("#estimate output").last()).toContainText("6.000,00");
    await page.locator("summary").first().click();
    await expect(page.locator("details[open]")).toHaveCount(1);
  });
