import { expect, test } from "@playwright/test";

import { stubRecaptchaScript } from "./support/stub-recaptcha.js";

const apiUrl = process.env.VITE_API_URL ?? "http://localhost:3000/api/v1";

test("la API responde ok y la web sirve el formulario de registro", async ({
  page,
  request,
}) => {
  const health = await request.get(`${apiUrl}/health`);

  expect(health.status()).toBe(200);
  expect(await health.json()).toEqual({ status: "ok" });

  await stubRecaptchaScript(page);
  await page.goto("/register");

  await expect(
    page.getByRole("heading", { name: "Crear una cuenta" }),
  ).toBeVisible();
  await expect(page.locator("#e2e-captcha-checkbox")).toBeVisible();
});

test("la CSP de la web permite llamar a la API configurada (connect-src)", async ({
  page,
}) => {
  await stubRecaptchaScript(page);
  await page.goto("/register");
  const browserFetch = await page.evaluate(async (baseUrl) => {
    try {
      const response = await fetch(`${baseUrl}/health`);
      return { ok: response.ok, status: response.status };
    } catch (error) {
      return { error: String(error) };
    }
  }, apiUrl);

  expect(browserFetch).toEqual({ ok: true, status: 200 });
});
