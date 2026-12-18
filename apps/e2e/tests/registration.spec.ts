import fs from "node:fs";
import path from "node:path";

import { expect, test, type Page, type Route } from "@playwright/test";

import { stubRecaptchaScript } from "./support/stub-recaptcha.js";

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

const prepareRegisterPage = async (
  page: Page,
): Promise<void> => {
  await stubRecaptchaScript(page);
  await page.goto("/register");
  await expect(page.locator("#e2e-captcha-checkbox")).toBeVisible();
};

const fillValidForm = async (
  page: Page,
  options: { language?: "es" | "en"; email?: string } = {},
): Promise<void> => {
  await page.locator("#email").fill(options.email ?? "Usuario@Example.com");
  await page.locator("#password").fill("Clave#2026");
  await page.locator("#password-confirmation").fill("Clave#2026");
  await page
    .locator("#language")
    .selectOption(options.language ?? "es");
  await page.locator("#e2e-captcha-checkbox").click();
};

test("P-01: valida en cliente, alterna la visibilidad y muestra resumen de errores", async ({
  page,
}) => {
  await prepareRegisterPage(page);

  await page.getByRole("button", { name: "Registrarme" }).click();
  const summary = page.locator("#error-summary");
  await expect(summary).toHaveAttribute("role", "alert");
  await expect(page.locator("#email-error")).toContainText(
    "Introduce tu correo electrónico",
  );
  await expect(page.locator("#email")).toBeFocused();

  await page.locator("#password").fill("Clave#2026");
  await page.locator("#password-confirmation").fill("Clave#2026");
  await page.getByRole("button", { name: "Mostrar contraseñas" }).click();
  await expect(page.locator("#password")).toHaveAttribute("type", "text");
  await expect(page.locator("#password-confirmation")).toHaveAttribute(
    "type",
    "text",
  );
  await page.getByRole("button", { name: "Ocultar contraseñas" }).click();
  await expect(page.locator("#password")).toHaveAttribute("type", "password");
  await expect(page.locator("#password-confirmation")).toHaveAttribute(
    "type",
    "password",
  );
});

test("P-01: envía el alta con el idioma seleccionado y muestra éxito sin redirigir", async ({
  page,
}) => {
  let requestBody: unknown = null;
  let requestCount = 0;
  await page.route("**/api/v1/registrations", async (route) => {
    if (route.request().method() === "OPTIONS") {
      await route.fulfill({ status: 204, headers: CORS_HEADERS });
      return;
    }
    requestCount += 1;
    requestBody = route.request().postDataJSON();
    await fulfillJson(route, 201, { status: "pending" });
  });

  await prepareRegisterPage(page);
  await fillValidForm(page, { language: "en" });
  await page.getByRole("button", { name: "Registrarme" }).click();

  await expect(
    page.getByRole("heading", { name: "Revisa tu correo" }),
  ).toBeVisible();
  expect(requestCount).toBe(1);
  expect(requestBody).toEqual({
    email: "Usuario@Example.com",
    password: "Clave#2026",
    passwordConfirmation: "Clave#2026",
    language: "en",
    captchaToken: "e2e-captcha-token",
  });
  await expect(page.getByRole("button", { name: /reenviar/i })).toHaveCount(0);
  expect(new URL(page.url()).pathname).toBe("/register");
  expect(await page.context().cookies()).toEqual([]);
});

test("P-01: muestra la alerta 409 genérica y conserva los datos", async ({
  page,
}) => {
  await page.route("**/api/v1/registrations", async (route) => {
    if (route.request().method() === "OPTIONS") {
      await route.fulfill({ status: 204, headers: CORS_HEADERS });
      return;
    }
    await fulfillJson(route, 409, {
      error: {
        code: "REGISTRATION_REJECTED",
        message: "No se pudo completar el registro",
        details: [],
      },
    });
  });

  await prepareRegisterPage(page);
  await fillValidForm(page);
  await page.getByRole("button", { name: "Registrarme" }).click();

  const alert = page.getByRole("alert");
  await expect(alert).toContainText("No se pudo completar el registro");
  await expect(page.locator("#email")).toHaveValue("Usuario@Example.com");
  await expect(page.locator("#language")).toHaveValue("es");
  await expect(page.locator("#email-error")).toHaveCount(0);
});

test("P-01: usa inglés con ?lang=en y sincroniza lang", async ({ page }) => {
  await stubRecaptchaScript(page);
  await page.goto("/register?lang=en");

  await expect(
    page.getByRole("heading", { name: "Create an account" }),
  ).toBeVisible();
  await expect(page.getByRole("button", { name: "Sign up" })).toBeVisible();
  await expect(page.getByRole("link", { name: "Log in" })).toHaveText(
    "Log in",
  );
  expect(
    await page.evaluate(() => document.documentElement.lang),
  ).toBe("en");
});

const evidenceDirectory = path.resolve(
  process.cwd(),
  "../../docs/verification/evidence",
);

const screenshotPath = (name: string): string => {
  fs.mkdirSync(evidenceDirectory, { recursive: true });
  return path.join(evidenceDirectory, name);
};

test("conformidad visual medible: 320 px sin scroll horizontal, objetivos, foco, contraste y capturas", async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 800 });
  await prepareRegisterPage(page);

  const overflow = await page.evaluate(() => ({
    scrollWidth: document.documentElement.scrollWidth,
    clientWidth: document.documentElement.clientWidth,
    bodyScrollWidth: document.body.scrollWidth,
  }));
  expect(overflow.scrollWidth).toBeLessThanOrEqual(overflow.clientWidth + 1);
  expect(overflow.bodyScrollWidth).toBeLessThanOrEqual(overflow.clientWidth + 1);

  await page.screenshot({
    path: screenshotPath("mod-001-register-320.png"),
    fullPage: true,
  });

  const touchSelectors = [
    "#email",
    "#password",
    "#toggle-passwords",
    "#password-confirmation",
    "#language",
    "#submit-btn",
    ".captcha-audio",
    ".form-foot a",
  ];
  for (const selector of touchSelectors) {
    const box = await page.locator(selector).boundingBox();
    expect(box, selector).not.toBeNull();
    expect(box?.height ?? 0, selector).toBeGreaterThanOrEqual(44);
    expect(box?.width ?? 0, selector).toBeGreaterThanOrEqual(44);
  }

  let focusedId = "";
  for (let step = 0; step < 30; step += 1) {
    await page.keyboard.press("Tab");
    focusedId = await page.evaluate(
      () => document.activeElement?.id ?? "",
    );
    if (focusedId === "submit-btn") {
      break;
    }
  }
  expect(focusedId).toBe("submit-btn");
  const focusStyle = await page.locator("#submit-btn").evaluate((element) => {
    const style = getComputedStyle(element);
    return {
      outlineStyle: style.outlineStyle,
      outlineWidth: style.outlineWidth,
      outlineOffset: style.outlineOffset,
    };
  });
  expect(focusStyle.outlineStyle).toBe("solid");
  expect(Number.parseFloat(focusStyle.outlineWidth)).toBeGreaterThanOrEqual(2);

  const contrasts = await page.evaluate(() => {
    const parse = (value: string): number[] =>
      (value.match(/\d+/g) ?? []).slice(0, 3).map(Number);
    const luminance = (rgb: number[]): number => {
      const channels = rgb.map((value) => {
        const sRgb = value / 255;
        return sRgb <= 0.03928
          ? sRgb / 12.92
          : ((sRgb + 0.055) / 1.055) ** 2.4;
      });
      return (
        0.2126 * (channels[0] ?? 0) +
        0.7152 * (channels[1] ?? 0) +
        0.0722 * (channels[2] ?? 0)
      );
    };
    const ratio = (foreground: string, background: string): number => {
      const light = luminance(parse(foreground));
      const dark = luminance(parse(background));
      const lighter = Math.max(light, dark);
      const darker = Math.min(light, dark);
      return (lighter + 0.05) / (darker + 0.05);
    };
    const heading = document.getElementById("reg-title");
    const button = document.getElementById("submit-btn");
    if (heading === null || button === null) {
      throw new Error("Faltan elementos de la pantalla de registro");
    }
    return {
      headingOnPaper: ratio(
        getComputedStyle(heading).color,
        getComputedStyle(document.body).backgroundColor,
      ),
      buttonText: ratio(
        getComputedStyle(button).color,
        getComputedStyle(button).backgroundColor,
      ),
      primaryToken: getComputedStyle(document.documentElement)
        .getPropertyValue("--primary")
        .trim(),
      inkToken: getComputedStyle(document.documentElement)
        .getPropertyValue("--ink")
        .trim(),
    };
  });
  expect(contrasts.headingOnPaper).toBeGreaterThanOrEqual(4.5);
  expect(contrasts.buttonText).toBeGreaterThanOrEqual(4.5);
  expect(contrasts.primaryToken).toBe("#3b2e8c");
  expect(contrasts.inkToken).toBe("#221c35");

  await page.setViewportSize({ width: 1280, height: 800 });
  await prepareRegisterPage(page);
  await page.screenshot({
    path: screenshotPath("mod-001-register-desktop.png"),
    fullPage: true,
  });
});
