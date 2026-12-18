import fs from "node:fs";
import path from "node:path";

import { expect, test, type Page, type Route } from "@playwright/test";

import { stubRecaptchaScript } from "./support/stub-recaptcha.js";

const evidenceDirectory = path.resolve(
  process.cwd(),
  "../../docs/verification/evidence",
);

const screenshotPath = (name: string): string => {
  fs.mkdirSync(evidenceDirectory, { recursive: true });
  return path.join(evidenceDirectory, name);
};

const corsHeaders = (route: Route): Record<string, string> => ({
  "access-control-allow-origin":
    route.request().headers()["origin"] ?? "http://localhost:8180",
  "access-control-allow-credentials": "true",
  "access-control-allow-methods": "GET, POST, OPTIONS",
  "access-control-allow-headers": "Content-Type, X-CSRF-Token, X-Request-Id",
  "access-control-max-age": "600",
});

const fulfillJson = async (
  route: Route,
  status: number,
  body: unknown,
  extraHeaders: Record<string, string> = {},
): Promise<void> => {
  await route.fulfill({
    status,
    contentType: "application/json",
    headers: { ...corsHeaders(route), ...extraHeaders },
    body: JSON.stringify(body),
  });
};

interface AuthState {
  authenticated: boolean;
  csrfToken: string;
}

interface LoginOutcome {
  status: number;
  body?: unknown;
  headers?: Record<string, string>;
}

interface AuthMockOptions {
  initialAuthenticated?: boolean;
  onLogin?: (input: {
    body: Record<string, unknown>;
    headers: Record<string, string | undefined>;
    state: AuthState;
  }) => LoginOutcome | Promise<LoginOutcome>;
  onLogout?: (input: {
    headers: Record<string, string | undefined>;
    state: AuthState;
  }) => LoginOutcome | Promise<LoginOutcome>;
  abortLogin?: boolean;
}

const installAuthMock = async (
  page: Page,
  options: AuthMockOptions = {},
) => {
  const state: AuthState = {
    authenticated: options.initialAuthenticated ?? false,
    csrfToken: options.initialAuthenticated ? "csrf-auth-1" : "csrf-anon-1",
  };
  const calls = {
    session: 0,
    login: 0,
    logout: 0,
    loginBodies: [] as Record<string, unknown>[],
    loginHeaders: [] as Record<string, string | undefined>[],
    logoutHeaders: [] as Record<string, string | undefined>[],
  };

  await page.route("**/api/v1/auth/**", async (route) => {
    const request = route.request();
    if (request.method() === "OPTIONS") {
      await route.fulfill({ status: 204, headers: corsHeaders(route) });
      return;
    }
    const url = new URL(request.url());

    if (url.pathname.endsWith("/api/v1/auth/session") && request.method() === "GET") {
      calls.session += 1;
      await fulfillJson(route, 200, {
        authenticated: state.authenticated,
        csrfToken: state.csrfToken,
      });
      return;
    }

    if (url.pathname.endsWith("/api/v1/auth/login") && request.method() === "POST") {
      calls.login += 1;
      const body = request.postDataJSON() as Record<string, unknown>;
      calls.loginBodies.push(body);
      calls.loginHeaders.push(request.headers());
      if (options.abortLogin === true) {
        await route.abort();
        return;
      }
      const outcome =
        options.onLogin?.({ body, headers: request.headers(), state }) ?? {
          status: 200,
          body: { status: "authenticated", csrfToken: "csrf-auth-2" },
        };
      const resolved = await outcome;
      if (
        resolved.status === 200 &&
        typeof (resolved.body as { csrfToken?: unknown })?.csrfToken === "string"
      ) {
        state.authenticated = true;
        state.csrfToken = (resolved.body as { csrfToken: string }).csrfToken;
      }
      await fulfillJson(
        route,
        resolved.status,
        resolved.body,
        resolved.headers ?? {},
      );
      return;
    }

    if (url.pathname.endsWith("/api/v1/auth/logout") && request.method() === "POST") {
      calls.logout += 1;
      calls.logoutHeaders.push(request.headers());
      const outcome = await (
        options.onLogout?.({ headers: request.headers(), state }) ?? {
          status: 204,
        }
      );
      if (outcome.status === 204) {
        state.authenticated = false;
        state.csrfToken = "csrf-anon-after-logout";
        await route.fulfill({ status: 204, headers: corsHeaders(route) });
        return;
      }
      await fulfillJson(route, outcome.status, outcome.body);
      return;
    }

    await fulfillJson(route, 404, {
      error: { code: "NOT_FOUND", message: "No encontrado", details: [] },
    });
  });

  return { state, calls };
};

const prepareLoginPage = async (
  page: Page,
  pathName = "/login",
): Promise<void> => {
  await stubRecaptchaScript(page);
  await page.goto(pathName);
  await expect(
    page.getByRole("button", { name: "Iniciar sesión" }),
  ).toBeEnabled();
  await expect(page.locator("#e2e-captcha-checkbox")).toBeVisible();
};

const enterCredentialsAndCaptcha = async (
  page: Page,
  email = "Usuario@Example.com",
  password = "Clave#2026",
): Promise<void> => {
  await page.locator("#email").fill(email);
  await page.locator("#password").fill(password);
  await page.locator("#e2e-captcha-checkbox").click();
};

test("P-01 → P-04 → P-02 → P-01: login exitoso, raíz autenticada y logout con aviso", async ({
  page,
}) => {
  const mock = await installAuthMock(page, {
    onLogin: ({ body, headers }) => {
      expect(headers["x-csrf-token"]).toBe("csrf-anon-1");
      expect(body).toEqual({
        email: "Usuario@Example.com",
        password: "Clave#2026",
        captchaToken: "e2e-captcha-token",
      });
      return {
        status: 200,
        body: { status: "authenticated", csrfToken: "csrf-auth-2" },
      };
    },
    onLogout: ({ headers }) => {
      expect(headers["x-csrf-token"]).toBe("csrf-auth-2");
      return { status: 204 };
    },
  });

  await prepareLoginPage(page);
  await expect(
    page.getByRole("link", { name: "¿Has olvidado tu contraseña?" }),
  ).toHaveAttribute("href", "/forgot-password");
  expect(await page.getByText(/recordarme|remember me/i).count()).toBe(0);
  expect(await page.getByText(/caduc|expir/i).count()).toBe(0);

  await enterCredentialsAndCaptcha(page);
  await page.getByRole("button", { name: "Iniciar sesión" }).click();

  await expect(page).toHaveURL(/\/$/);
  const logoutButton = page.locator("#logout-button");
  await expect(logoutButton).toBeVisible();
  await expect(logoutButton).toHaveText("Cerrar sesión");
  await expect(logoutButton).toBeFocused();
  expect(await page.getByRole("heading").count()).toBe(0);

  // El botón debe ser el elemento que recibe el puntero en su centro; el
  // selector global de idioma es fijo en la esquina superior derecha.
  const pointerTarget = await logoutButton.evaluate((element) => {
    const rect = element.getBoundingClientRect();
    const target = document.elementFromPoint(
      rect.left + rect.width / 2,
      rect.top + rect.height / 2,
    );
    return {
      rect: {
        top: Math.round(rect.top),
        right: Math.round(rect.right),
        bottom: Math.round(rect.bottom),
        left: Math.round(rect.left),
      },
      targetTag: target?.tagName ?? null,
      targetId: target?.id ?? null,
      targetText: target?.textContent?.trim() ?? null,
    };
  });
  expect(
    pointerTarget.targetId,
    `El centro del botón Cerrar sesión está cubierto: ${JSON.stringify(pointerTarget)}`,
  ).toBe("logout-button");

  await logoutButton.click();
  await expect(page).toHaveURL(/\/login$/);
  const infoStatus = page.locator("#info-status");
  await expect(infoStatus).toBeVisible();
  await expect(infoStatus).toContainText(
    "Sesión cerrada. Puedes iniciar sesión de nuevo.",
  );
  await expect(
    page.getByRole("link", { name: "¿Has olvidado tu contraseña?" }),
  ).toHaveAttribute("href", "/forgot-password");
  expect(mock.calls.login).toBe(1);
  expect(mock.calls.logout).toBe(1);
});

test("P-01: 401 LOGIN_FAILED muestra el mismo mensaje genérico y conserva el correo literal", async ({
  page,
}) => {
  await installAuthMock(page, {
    onLogin: () => ({
      status: 401,
      body: {
        error: {
          code: "LOGIN_FAILED",
          message: "No se pudo iniciar sesión",
          details: [],
        },
      },
    }),
  });
  await prepareLoginPage(page);
  await enterCredentialsAndCaptcha(page, " Usuario@Example.com ");
  await page.getByRole("button", { name: "Iniciar sesión" }).click();

  const alert = page.getByRole("alert");
  await expect(alert).toContainText(
    "No se pudo iniciar sesión. Comprueba tus datos e inténtalo de nuevo.",
  );
  await expect(alert).toBeFocused();
  await expect(alert).not.toContainText(/pendiente|existe|contraseña incorrecta/i);
  await expect(page.locator("#email")).toHaveValue(" Usuario@Example.com ");
  await expect(page.locator("#password")).toHaveValue("");
  await expect(
    page.getByRole("link", { name: "¿Has olvidado tu contraseña?" }),
  ).toHaveAttribute("href", "/forgot-password");
  expect(new URL(page.url()).pathname).toBe("/login");
});

test("P-01: 429 y 503 muestran sus alertas genéricas y mantienen el enlace de recuperación", async ({
  page,
}) => {
  let mode: "429" | "503" = "429";
  await installAuthMock(page, {
    onLogin: () =>
      mode === "429"
        ? {
            status: 429,
            body: {
              error: {
                code: "RATE_LIMIT_EXCEEDED",
                message: "Demasiados intentos. Inténtalo de nuevo más tarde",
                details: [],
              },
            },
            headers: { "Retry-After": "120" },
          }
        : {
            status: 503,
            body: {
              error: {
                code: "CAPTCHA_UNAVAILABLE",
                message: "No se pudo verificar el CAPTCHA. Inténtalo de nuevo",
                details: [],
              },
            },
          },
  });
  await prepareLoginPage(page);

  await enterCredentialsAndCaptcha(page);
  await page.getByRole("button", { name: "Iniciar sesión" }).click();
  await expect(page.getByRole("alert")).toContainText(
    "Demasiados intentos. Inténtalo de nuevo más tarde.",
  );
  await expect(
    page.getByRole("link", { name: "¿Has olvidado tu contraseña?" }),
  ).toHaveAttribute("href", "/forgot-password");
  await expect(page.locator("#password")).toHaveValue("");

  mode = "503";
  await page.locator("#e2e-captcha-checkbox").click();
  await page.locator("#password").fill("Clave#2026");
  await page.getByRole("button", { name: "Iniciar sesión" }).click();
  await expect(page.getByRole("alert")).toContainText(
    "No se pudo verificar el CAPTCHA. Inténtalo de nuevo.",
  );
});

test("P-01: 403 CSRF reintenta una vez reobteniendo el token y muestra login-error-session si persiste", async ({
  page,
}) => {
  const mock = await installAuthMock(page, {
    onLogin: () => ({
      status: 403,
      body: {
        error: {
          code: "CSRF_INVALID",
          message: "La petición no es válida",
          details: [],
        },
      },
    }),
  });
  await prepareLoginPage(page);
  const sessionCallsBefore = mock.calls.session;
  await enterCredentialsAndCaptcha(page);
  await page.getByRole("button", { name: "Iniciar sesión" }).click();

  await expect(page.getByRole("alert")).toContainText(
    "No se pudo completar el inicio de sesión. Recarga la página e inténtalo de nuevo.",
  );
  expect(mock.calls.login).toBe(2);
  expect(mock.calls.session).toBeGreaterThanOrEqual(sessionCallsBefore + 1);
});

test("P-01: fallo de red muestra login-error-network", async ({ page }) => {
  await installAuthMock(page, { abortLogin: true });
  await prepareLoginPage(page);
  await enterCredentialsAndCaptcha(page);
  await page.getByRole("button", { name: "Iniciar sesión" }).click();
  await expect(page.getByRole("alert")).toContainText(
    "No se pudo conectar con el servidor. Comprueba tu conexión e inténtalo de nuevo.",
  );
});

test("P-01: usa inglés con ?lang=en, sincroniza lang y cambia a español", async ({
  page,
}) => {
  await installAuthMock(page);
  await stubRecaptchaScript(page);
  await page.goto("/login?lang=en");
  await expect(page.getByRole("heading", { name: "Log in" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Log in" })).toBeEnabled();
  await expect(
    page.getByRole("link", { name: "Forgot your password?" }),
  ).toHaveAttribute("href", "/forgot-password");
  expect(await page.evaluate(() => document.documentElement.lang)).toBe("en");
  expect(await page.title()).toBe("DCSTrader — Log in");

  await page.getByRole("button", { name: "Spanish" }).click();
  await expect(page.getByRole("heading", { name: "Iniciar sesión" })).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.lang)).toBe("es");
});

test("P-01b y P-04: sesión activa muestra panel autenticado y sin sesión redirige a /login", async ({
  page,
}) => {
  const mock = await installAuthMock(page, { initialAuthenticated: true });
  await stubRecaptchaScript(page);
  await page.goto("/login");
  await expect(
    page.getByRole("heading", { name: "Ya has iniciado sesión" }),
  ).toBeVisible();
  await expect(page.locator("#login-form")).toHaveCount(0);
  await expect(page.locator("#login-continue")).toHaveAttribute("href", "/");
  await expect(page.locator("#logout-btn")).toBeVisible();
  await expect(
    page.getByRole("link", { name: "¿Has olvidado tu contraseña?" }),
  ).toHaveAttribute("href", "/forgot-password");

  await page.locator("#login-continue").click();
  await expect(page).toHaveURL(/\/$/);
  await expect(page.locator("#logout-button")).toBeVisible();

  // Otra página sin sesión: / redirige a /login.
  await page.context().clearCookies();
  mock.state.authenticated = false;
  mock.state.csrfToken = "csrf-anon-2";
  await page.goto("/");
  await expect(page).toHaveURL(/\/login$/);
  await expect(
    page.getByRole("heading", { name: "Iniciar sesión" }),
  ).toBeVisible();
});

test("P-03: /forgot-password es una ruta reservada vacía sin recuperación ni registro", async ({
  page,
}) => {
  const apiCalls: string[] = [];
  page.on("request", (request) => {
    if (new URL(request.url()).pathname.startsWith("/api/v1/")) {
      apiCalls.push(request.url());
    }
  });

  await page.goto("/forgot-password");
  await expect(page.locator("main.route-reserved")).toHaveCount(1);
  await expect(page.locator("main.route-reserved")).toBeEmpty();
  await expect(page.getByRole("heading")).toHaveCount(0);
  await expect(page.locator("form")).toHaveCount(0);
  expect(await page.getByText(/recuperar|forgot|reset/i).count()).toBe(0);
  expect(apiCalls).toEqual([]);
});

test("F-3: P-04: Cerrar sesión es clicable a escritorio y 320 px sin scroll horizontal", async ({
  page,
}) => {
  const mock = await installAuthMock(page, { initialAuthenticated: true });
  const viewports = [
    { label: "escritorio", width: 1280, height: 800 },
    { label: "320 px", width: 320, height: 800 },
  ];

  for (const viewport of viewports) {
    mock.state.authenticated = true;
    mock.state.csrfToken = `csrf-${viewport.label}`;
    await page.setViewportSize({
      width: viewport.width,
      height: viewport.height,
    });
    await page.goto("/");

    const logoutButton = page.locator("#logout-button");
    await expect(logoutButton).toBeVisible();
    const overflow = await page.evaluate(() => ({
      scrollWidth: document.documentElement.scrollWidth,
      clientWidth: document.documentElement.clientWidth,
      bodyScrollWidth: document.body.scrollWidth,
    }));
    expect(overflow.scrollWidth, viewport.label).toBeLessThanOrEqual(
      overflow.clientWidth + 1,
    );
    expect(overflow.bodyScrollWidth, viewport.label).toBeLessThanOrEqual(
      overflow.clientWidth + 1,
    );

    const pointerTarget = await logoutButton.evaluate((element) => {
      const rect = element.getBoundingClientRect();
      const target = document.elementFromPoint(
        rect.left + rect.width / 2,
        rect.top + rect.height / 2,
      );
      return {
        rect: {
          top: Math.round(rect.top),
          right: Math.round(rect.right),
          bottom: Math.round(rect.bottom),
          left: Math.round(rect.left),
        },
        targetTag: target?.tagName ?? null,
        targetId: target?.id ?? null,
        targetText: target?.textContent?.trim() ?? null,
      };
    });
    expect(
      pointerTarget.targetId,
      `${viewport.label}: el centro de Cerrar sesión está cubierto: ${JSON.stringify(pointerTarget)}`,
    ).toBe("logout-button");

    await logoutButton.click();
    await expect(page).toHaveURL(/\/login$/);
    await expect(page.locator("#info-status")).toBeVisible();
  }
  expect(mock.calls.logout).toBe(2);
});

test("P-01/P-04: conformidad visual medible a 320 px y escritorio con capturas", async ({
  page,
}) => {
  await installAuthMock(page, {
    initialAuthenticated: false,
    onLogin: () => ({
      status: 401,
      body: {
        error: {
          code: "LOGIN_FAILED",
          message: "No se pudo iniciar sesión",
          details: [],
        },
      },
    }),
  });
  await stubRecaptchaScript(page);
  await page.setViewportSize({ width: 320, height: 800 });
  await page.goto("/login");
  await expect(page.getByRole("button", { name: "Iniciar sesión" })).toBeEnabled();
  await expect(page.locator("#e2e-captcha-checkbox")).toBeVisible();

  const overflow = await page.evaluate(() => ({
    scrollWidth: document.documentElement.scrollWidth,
    clientWidth: document.documentElement.clientWidth,
    bodyScrollWidth: document.body.scrollWidth,
  }));
  expect(overflow.scrollWidth).toBeLessThanOrEqual(overflow.clientWidth + 1);
  expect(overflow.bodyScrollWidth).toBeLessThanOrEqual(overflow.clientWidth + 1);
  await page.screenshot({
    path: screenshotPath("mod-002-login-320.png"),
    fullPage: true,
  });

  const touchSelectors = [
    "#email",
    "#password",
    "#toggle-password",
    "#submit-btn",
    ".captcha-audio",
    "#login-forgot-link",
    ".language-button",
  ];
  for (const selector of touchSelectors) {
    const box = await page.locator(selector).first().boundingBox();
    expect(box, selector).not.toBeNull();
    expect(box?.height ?? 0, selector).toBeGreaterThanOrEqual(44);
    expect(box?.width ?? 0, selector).toBeGreaterThanOrEqual(44);
  }

  let focusedId = "";
  for (let step = 0; step < 40; step += 1) {
    await page.keyboard.press("Tab");
    focusedId = await page.evaluate(() => document.activeElement?.id ?? "");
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

  // Dispara el error genérico para medir el par de alerta y su contraste.
  await page.locator("#email").fill("Usuario@Example.com");
  await page.locator("#password").fill("Clave#2026");
  await page.locator("#e2e-captcha-checkbox").click();
  await page.getByRole("button", { name: "Iniciar sesión" }).click();
  await expect(page.getByRole("alert")).toBeVisible();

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
    const heading = document.getElementById("login-title");
    const submit = document.getElementById("submit-btn");
    const alert = document.getElementById("general-alert");
    if (heading === null || submit === null || alert === null) {
      throw new Error("Faltan elementos de la pantalla de login");
    }
    const styles = getComputedStyle(document.documentElement);
    return {
      headingOnPaper: ratio(
        getComputedStyle(heading).color,
        getComputedStyle(document.body).backgroundColor,
      ),
      buttonText: ratio(
        getComputedStyle(submit).color,
        getComputedStyle(submit).backgroundColor,
      ),
      alertText: ratio(
        getComputedStyle(alert).color,
        getComputedStyle(alert).backgroundColor,
      ),
      primaryToken: styles.getPropertyValue("--primary").trim(),
      inkToken: styles.getPropertyValue("--ink").trim(),
      focusToken: styles.getPropertyValue("--focus").trim(),
    };
  });
  expect(contrasts.headingOnPaper).toBeGreaterThanOrEqual(4.5);
  expect(contrasts.buttonText).toBeGreaterThanOrEqual(4.5);
  expect(contrasts.alertText).toBeGreaterThanOrEqual(4.5);
  expect(contrasts.primaryToken).toBe("#3b2e8c");
  expect(contrasts.inkToken).toBe("#221c35");
  expect(contrasts.focusToken).toBe("#0b5fff");

  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto("/login");
  await expect(page.getByRole("button", { name: "Iniciar sesión" })).toBeEnabled();
  await page.screenshot({
    path: screenshotPath("mod-002-login-desktop.png"),
    fullPage: true,
  });
});
