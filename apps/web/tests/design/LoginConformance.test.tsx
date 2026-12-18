import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import axe from "axe-core";
import { afterEach, describe, expect, it, vi } from "vitest";

import { LoginPage } from "../../src/features/login/pages/LoginPage";
import { RootPage } from "../../src/features/login/pages/RootPage";
import { I18nProvider } from "../../src/i18n/LanguageContext";
import type { UiLanguage } from "../../src/i18n/messages";
import {
  AuthRequestError,
  type AuthService,
} from "../../src/services/auth-service";
import { createFakeRecaptchaRuntime } from "../doubles/fake-recaptcha-runtime";

afterEach(() => {
  cleanup();
  window.history.pushState({}, "", "/");
});

// axe-core recorre el DOM varias veces por idioma y estado; se declara un
// timeout explícito proporcionado a su coste (R-15). Si axe encuentra
// violaciones, la prueba falla igualmente.
const AXE_TEST_TIMEOUT_MS = 60_000;

const expectNoSeriousAxeViolations = async (
  container: Element,
): Promise<void> => {
  const results = await axe.run(container, {
    rules: {
      // El contraste se verifica aparte con los ratios de system.md y en la
      // medición real de Chromium de E2E; jsdom no calcula layout real.
      "color-contrast": { enabled: false },
    },
  });
  const serious = results.violations.filter(
    (violation) =>
      violation.impact === "critical" || violation.impact === "serious",
  );
  expect(
    serious.map((violation) => ({
      id: violation.id,
      impact: violation.impact,
      nodes: violation.nodes.map((node) => node.target),
    })),
  ).toEqual([]);
};

const createService = (
  overrides: Partial<AuthService> = {},
): AuthService => ({
  getSession:
    overrides.getSession ??
    (async () => ({ authenticated: false, csrfToken: "csrf-1" })),
  login:
    overrides.login ??
    (async () => ({ status: "authenticated", csrfToken: "csrf-2" })),
  logout: overrides.logout ?? (async () => undefined),
});

const renderLogin = (
  language: UiLanguage,
  service: AuthService,
) => {
  const runtime = createFakeRecaptchaRuntime();
  const result = render(
    <I18nProvider initialLanguage={language}>
      <LoginPage
        service={service}
        captchaRuntime={runtime}
        siteKey="site-key-test"
        navigate={() => undefined}
      />
    </I18nProvider>,
  );
  return { ...result, runtime };
};

const waitForFormReady = async (language: UiLanguage): Promise<void> => {
  const name = language === "es" ? "Iniciar sesión" : "Log in";
  await waitFor(() => {
    expect(screen.getByRole("button", { name })).toBeEnabled();
  });
};

const fillCredentials = (): void => {
  fireEvent.change(document.getElementById("email") as HTMLElement, {
    target: { value: "Usuario@Example.com" },
  });
  fireEvent.change(document.getElementById("password") as HTMLElement, {
    target: { value: "Clave#2026" },
  });
};

const submitLogin = async (language: UiLanguage): Promise<void> => {
  fireEvent.click(
    screen.getByRole("button", {
      name: language === "es" ? "Iniciar sesión" : "Log in",
    }),
  );
  await screen.findByRole("alert");
};

describe("accesibilidad de P-01 / P-01b / P-04 (WCAG 2.1 AA, axe-core)", () => {
  it(
    "no viola axe-core en P-01 (carga, inicial, 401, 429, 503, 403, red) ni en P-01b, en es/en",
    async () => {
      for (const language of ["es", "en"] as const) {
        // Carga inicial (bootstrap pendiente): región viva y botón deshabilitado.
        const loading = renderLogin(
          language,
          createService({
            getSession: () => new Promise(() => undefined),
          }),
        );
        await expectNoSeriousAxeViolations(loading.container);
        cleanup();

        const initial = renderLogin(language, createService());
        await waitForFormReady(language);
        await expectNoSeriousAxeViolations(initial.container);
        cleanup();

        const errorCases: Array<[AuthRequestError, string]> = [
          [
            new AuthRequestError({ status: 401, code: "LOGIN_FAILED" }),
            "generic",
          ],
          [
            new AuthRequestError({ status: 429, code: "RATE_LIMIT_EXCEEDED" }),
            "rate-limit",
          ],
          [
            new AuthRequestError({ status: 503, code: "CAPTCHA_UNAVAILABLE" }),
            "captcha-unavailable",
          ],
          [
            new AuthRequestError({ status: 403, code: "CSRF_INVALID" }),
            "session",
          ],
          [AuthRequestError.network(), "network"],
        ];
        for (const [error, label] of errorCases) {
          const service = createService({
            login: async () => {
              throw error;
            },
          });
          const view = renderLogin(language, service);
          await waitForFormReady(language);
          fillCredentials();
          await submitLogin(language);
          // El enlace a recuperación sigue presente en el estado de error.
          expect(
            screen.getByRole("link", {
              name:
                language === "es"
                  ? "¿Has olvidado tu contraseña?"
                  : "Forgot your password?",
            }),
          ).toHaveAttribute("href", "/forgot-password");
          await expectNoSeriousAxeViolations(view.container);
          expect(document.getElementById("general-alert"), label).toHaveAttribute(
            "role",
            "alert",
          );
          cleanup();
        }

        const authenticated = renderLogin(
          language,
          createService({
            getSession: async () => ({
              authenticated: true,
              csrfToken: "csrf-auth",
            }),
          }),
        );
        await screen.findByRole("heading", {
          name:
            language === "es" ? "Ya has iniciado sesión" : "You are already logged in",
        });
        await expectNoSeriousAxeViolations(authenticated.container);
        cleanup();
      }
    },
    AXE_TEST_TIMEOUT_MS,
  );

  it("responde al envío del formulario en menos de 100 ms tras el evento", async () => {
    const pendingLogin = vi.fn(
      () =>
        new Promise<never>(() => {
          // El envío queda en curso para observar el estado inmediato.
        }),
    );
    renderLogin("es", createService({ login: pendingLogin }));
    await waitForFormReady("es");
    fillCredentials();

    const startedAt = performance.now();
    fireEvent.click(screen.getByRole("button", { name: "Iniciar sesión" }));
    const elapsedMs = performance.now() - startedAt;
    console.log(`login submit feedback ms=${elapsedMs.toFixed(2)}`);
    expect(
      screen.getByRole("button", { name: "Iniciando sesión…" }),
    ).toBeDisabled();
    expect(elapsedMs).toBeLessThanOrEqual(100);
  });

  it(
    "no viola axe-core en P-04 (sesión activa, error de logout) en es/en",
    async () => {
      for (const language of ["es", "en"] as const) {
        const active = render(
          <I18nProvider initialLanguage={language}>
            <RootPage
              service={createService({
                getSession: async () => ({
                  authenticated: true,
                  csrfToken: "csrf-auth",
                }),
              })}
              navigate={() => undefined}
            />
          </I18nProvider>,
        );
        await screen.findByRole("button", {
          name: language === "es" ? "Cerrar sesión" : "Log out",
        });
        await expectNoSeriousAxeViolations(active.container);
        cleanup();

        const failingLogout = render(
          <I18nProvider initialLanguage={language}>
            <RootPage
              service={createService({
                getSession: async () => ({
                  authenticated: true,
                  csrfToken: "csrf-auth",
                }),
                logout: async () => {
                  throw new Error("fallo de red");
                },
              })}
              navigate={() => undefined}
            />
          </I18nProvider>,
        );
        fireEvent.click(
          await screen.findByRole("button", {
            name: language === "es" ? "Cerrar sesión" : "Log out",
          }),
        );
        await screen.findByRole("alert");
        await expectNoSeriousAxeViolations(failingLogout.container);
        cleanup();
      }
    },
    AXE_TEST_TIMEOUT_MS,
  );
});
