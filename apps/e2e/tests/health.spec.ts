import { expect, test } from "@playwright/test";

test("la web muestra el estado ok de la API", async ({ page }) => {
  await page.goto("/");

  await expect(page.locator("h1")).toBeVisible();
  await expect(page.getByText("Estado de la API: ok")).toBeVisible();
});
