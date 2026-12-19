import { expect, test } from "@playwright/test";
import { localTile, mockStyles, tiles } from "./tiles";

test.beforeEach(async ({ page }) => {
  await mockStyles(page);
  await page.route(tiles, localTile);
  // Keep the entire drawing fixture on land at neighborhood scale.
  await page.addInitScript(() =>
    sessionStorage.setItem("hectara.view", JSON.stringify({ center: [-47.9, -15.8], zoom: 14 })),
  );
  await page.goto("/en/app/");
  await expect(page.getByText("OpenStreetMap contributors")).toBeVisible();
  await expect(page.getByText("Loading map…")).toHaveCount(0);
});

test("save and reopen a cutout, rename and delete", async ({ page }) => {
  let record: { name: string; rings: number[][][] } | undefined;
  await page.route("**/api/billing/en/areas", (route) => {
    if (route.request().method() === "GET")
      return route.fulfill({ json: record ? [{ ...record, id: "test", updated: Date.now() }] : [] });
    const body = route.request().postDataJSON();
    if (body.action === "create") record = body;
    if (body.action === "rename" && record) record.name = body.name;
    if (body.action === "delete") record = undefined;
    return route.fulfill({ json: { id: "test" } });
  });
  page.on("dialog", (d) => d.accept());
  const button = (name: string) => page.getByRole("button", { name, exact: true });
  const modal = page.getByRole("dialog");
  const tap = (x: number, y: number) => page.locator("canvas").click({ position: { x, y } });
  await button("Gravel").click();
  await tap(150, 180);
  await tap(600, 180);
  await tap(600, 470);
  await tap(150, 470);
  await button("Cut out").click();
  await tap(270, 250);
  await tap(400, 250);
  await tap(400, 360);
  await button("Apply").click();
  const summary = page.locator("[data-selection-summary] dd");
  const values = await summary.allTextContents();
  await button("Save area").click();
  await modal.getByLabel("Area name").fill("West");
  await modal.getByRole("button", { name: "Save area" }).click();
  await button("Rename West").click();
  expect(record?.rings).toHaveLength(2);
  await modal.getByLabel("Area name").fill("North");
  await modal.getByRole("button", { name: "Rename", exact: true }).click();
  await expect(button("Rename North")).toBeVisible();
  await page.keyboard.press("Escape");
  await button("Clear").click();
  await button("My areas").click();
  await modal.getByText("North", { exact: true }).click();
  await expect(summary).toHaveText(values);
  await button("My areas").click();
  await button("Delete North").click();
  await expect(modal.locator("article")).toHaveCount(0);
  expect(record).toBeUndefined();
});
