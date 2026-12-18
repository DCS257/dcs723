import fs from "node:fs";
import path from "node:path";

import { expect, test, type Page, type Route } from "@playwright/test";

const CORS_HEADERS = {
  "access-control-allow-origin": "*",
  "access-control-allow-methods": "POST, OPTIONS",
  "access-control-allow-headers": "Content-Type",
  "access-control-max-age": "600",
};

const fulfillJson = async (
  route: Route,
  status: number,
  body: unknown,
): Promise<void> => {
  await route.fulfill({
    status,
    contentType: "application/json",
    headers: CORS_HEADERS,
    body: JSON.stringify(body),
  });
};

const evidenceDirectory = path.resolve(
  process.cwd(),
  "../../docs/verification/evidence",
);

const screenshotPath = (name: string): string => {
  fs.mkdirSync(evidenceDirectory, { recursive: true });
  return path.join(evidenceDirectory, name);
};

const expectNoSessionCookie = async (page: Page): Promise<void> => {
  expect(await page.context().cookies()).toEqual([]);
};

test("P-02: no llama a la API en la carga inicial y confirma con el botón", async ({
  page,
}) => {
  let calls = 0;
  await page.route("**/api/v1/registrations/confirmations", async (route) => {
    if (route.request().method() === "OPTIONS") {
      await route.fulfill({ status: 204, headers: CORS_HEADERS });
      return;
    }
    calls += 1;
    await fulfillJson(route, 200, { status: "active" });
  });

  await page.goto("/confirm-email?token=token-e2e");
  await expect(
    page.getByRole("heading", { name: "Confirmación de correo" }),
  ).toBeVisible();
  expect(calls).toBe(0);

  await page.getByRole("button", { name: "Confirmar mi correo" }).click();
  await expect(
    page.getByRole("heading", { name: "Correo confirmado" }),
  ).toBeVisible();
  await expect(
    page.getByRole("link", { name: "Ir a iniciar sesión" }),
  ).toHaveAttribute("href", "/login");
  expect(calls).toBe(1);
  await expectNoSessionCookie(page);
});

test("P-02: enlace ya utilizado (409) sin reenvío y enlace no válido (sin token)", async ({
  page,
}) => {
  await page.route("**/api/v1/registrations/confirmations", async (route) => {
    if (route.request().method() === "OPTIONS") {
      await route.fulfill({ status: 204, headers: CORS_HEADERS });
      return;
    }
    await fulfillJson(route, 409, {
      error: {
        code: "CONFIRMATION_TOKEN_ALREADY_USED",
        message: "El enlace de confirmación ya fue utilizado",
        details: [],
      },
    });
  });

  await page.goto("/confirm-email?token=token-usado");
  await page.getByRole("button", { name: "Confirmar mi correo" }).click();
  await expect(
    page.getByRole("heading", { name: "Enlace ya utilizado" }),
  ).toBeVisible();
  await expect(
    page.getByText("No es posible solicitar un nuevo correo de confirmación."),
  ).toBeVisible();
  await expect(page.getByRole("button", { name: /reenviar/i })).toHaveCount(0);
  await expect(
    page.getByRole("link", { name: "Ir a iniciar sesión" }),
  ).toHaveAttribute("href", "/login");
  await expectNoSessionCookie(page);

  await page.goto("/confirm-email");
  await expect(
    page.getByRole("heading", { name: "Enlace no válido" }),
  ).toBeVisible();
  await expect(page.getByRole("link", { name: "Inicia sesión" })).toHaveAttribute(
    "href",
    "/login",
  );
});

test("P-02: conformidad visual a 320 px y escritorio con capturas", async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 800 });
  await page.goto("/confirm-email?token=token-ejemplo");
  await expect(
    page.getByRole("heading", { name: "Confirmación de correo" }),
  ).toBeVisible();
  const overflow = await page.evaluate(() => ({
    scrollWidth: document.documentElement.scrollWidth,
    clientWidth: document.documentElement.clientWidth,
  }));
  expect(overflow.scrollWidth).toBeLessThanOrEqual(overflow.clientWidth + 1);
  await page.screenshot({
    path: screenshotPath("mod-001-confirm-320.png"),
    fullPage: true,
  });

  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto("/confirm-email?token=token-ejemplo");
  await page.screenshot({
    path: screenshotPath("mod-001-confirm-desktop.png"),
    fullPage: true,
  });
});
