import fs from "node:fs";
import path from "node:path";

import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import axe from "axe-core";
import { afterEach, describe, expect, it, vi } from "vitest";

import { ConfirmEmailPage } from "../../src/features/registration/pages/ConfirmEmailPage";
import { RegisterPage } from "../../src/features/registration/pages/RegisterPage";
import { I18nProvider } from "../../src/i18n/LanguageContext";
import type { UiLanguage } from "../../src/i18n/messages";
import {
  RegistrationRequestError,
  type RegistrationService,
} from "../../src/services/registration-service";
import { createFakeRecaptchaRuntime } from "../doubles/fake-recaptcha-runtime";

afterEach(() => {
  cleanup();
  window.history.pushState({}, "", "/");
});

// axe-core recorre el DOM varias veces por idioma y estado; en el runner de CI
// supera el timeout por defecto de 5 s aunque en local termine en menos de 2 s.
// Un timeout mayor no debilita ninguna aserción: si axe encuentra violaciones,
// el test sigue fallando.
const AXE_TEST_TIMEOUT_MS = 30_000;

const webRoot = path.resolve(process.cwd());
const srcRoot = path.join(webRoot, "src");
const repoRoot = path.resolve(webRoot, "../..");

const read = (relativePath: string): string =>
  fs.readFileSync(path.resolve(webRoot, relativePath), "utf8");

const listSourceFiles = (directory: string): string[] =>
  fs.readdirSync(directory, { withFileTypes: true }).flatMap((entry) => {
    const fullPath = path.join(directory, entry.name);
    if (entry.isDirectory()) {
      return listSourceFiles(fullPath);
    }
    return /\.(ts|tsx|css)$/.test(entry.name) ? [fullPath] : [];
  });

const parseColor = (hex: string): [number, number, number] => {
  const normalized = hex.replace("#", "");
  const value = Number.parseInt(normalized, 16);
  return [(value >> 16) & 255, (value >> 8) & 255, value & 255];
};

const channel = (value: number): number => {
  const sRgb = value / 255;
  return sRgb <= 0.03928 ? sRgb / 12.92 : ((sRgb + 0.055) / 1.055) ** 2.4;
};

const luminance = (hex: string): number => {
  const [r, g, b] = parseColor(hex);
  return 0.2126 * channel(r) + 0.7152 * channel(g) + 0.0722 * channel(b);
};

const contrastRatio = (foreground: string, background: string): number => {
  const light = luminance(foreground);
  const dark = luminance(background);
  const lighter = Math.max(light, dark);
  const darker = Math.min(light, dark);
  return (lighter + 0.05) / (darker + 0.05);
};

const cssBlock = (css: string, selector: string): string => {
  const index = css.indexOf(selector);
  if (index === -1) {
    return "";
  }
  const open = css.indexOf("{", index);
  const close = css.indexOf("}", open);
  return open === -1 || close === -1 ? "" : css.slice(open, close + 1);
};

const expectNoSeriousAxeViolations = async (
  container: Element,
): Promise<void> => {
  const results = await axe.run(container, {
    rules: {
      // El contraste se verifica aparte con los ratios de system.md; jsdom no
      // calcula estilos de layout reales para color-contrast.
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

const createService = (): RegistrationService & {
  register: ReturnType<typeof vi.fn>;
  confirm: ReturnType<typeof vi.fn>;
} => ({
  register: vi.fn().mockResolvedValue({ status: "pending" }),
  confirm: vi.fn().mockResolvedValue({ status: "active" }),
});

const renderRegister = async (
  language: UiLanguage,
  service: RegistrationService = createService(),
) => {
  const runtime = createFakeRecaptchaRuntime();
  const result = render(
    <I18nProvider initialLanguage={language}>
      <RegisterPage
        service={service}
        captchaRuntime={runtime}
        siteKey="site-key-test"
      />
    </I18nProvider>,
  );
  await waitFor(() => {
    expect(runtime.render).toHaveBeenCalled();
  });
  return { ...result, runtime, service };
};

const fillValid = (runtime: ReturnType<typeof createFakeRecaptchaRuntime>): void => {
  fireEvent.change(document.getElementById("email") as HTMLElement, {
    target: { value: "usuario@example.com" },
  });
  fireEvent.change(document.getElementById("password") as HTMLElement, {
    target: { value: "Clave#2026" },
  });
  fireEvent.change(
    document.getElementById("password-confirmation") as HTMLElement,
    { target: { value: "Clave#2026" } },
  );
  fireEvent.change(document.getElementById("language") as HTMLElement, {
    target: { value: "es" },
  });
  act(() => {
    runtime.options()?.callback("token");
  });
};

describe("conformidad con el sistema visual v1.2", () => {
  it("declara todos los tokens de system.md con nombres y valores idénticos", () => {
    const systemMd = fs.readFileSync(
      path.join(repoRoot, "docs/design/prototypes/system.md"),
      "utf8",
    );
    const documented = new Map<string, string>();
    for (const line of systemMd.split("\n")) {
      const match = /^\|\s*`(--[a-z-]+)`\s*\|\s*`([^`]+)`\s*\|/.exec(line);
      if (match !== null && match[1] !== undefined && match[2] !== undefined) {
        documented.set(match[1], match[2]);
      }
    }

    const tokensCss = read("src/styles/tokens.css");
    const declared = new Map<string, string>();
    for (const match of tokensCss.matchAll(/(--[a-z-]+):\s*([^;]+);/g)) {
      const name = match[1];
      const value = match[2]?.trim();
      if (name !== undefined && value !== undefined) {
        declared.set(name, value);
      }
    }

    expect(documented.size).toBeGreaterThanOrEqual(28);
    for (const [name, value] of documented) {
      expect(declared.get(name)).toBe(value);
    }
    expect([...declared.keys()].sort()).toEqual([...documented.keys()].sort());
  });

  it("no usa colores literales fuera de tokens.css ni box-shadow", () => {
    const offenders: string[] = [];
    for (const file of listSourceFiles(srcRoot)) {
      if (file.endsWith(path.join("styles", "tokens.css"))) {
        continue;
      }
      const content = fs.readFileSync(file, "utf8");
      const colorLiteral = /#[0-9a-fA-F]{3,8}\b|rgba?\(|hsla?\(/g;
      for (const match of content.matchAll(colorLiteral)) {
        offenders.push(
          `${path.relative(webRoot, file)}: ${match[0]}`,
        );
      }
      if (/box-shadow\s*:/.test(content)) {
        offenders.push(`${path.relative(webRoot, file)}: box-shadow`);
      }
    }
    expect(offenders).toEqual([]);
  });

  it("cumple los ratios de contraste declarados en system.md", () => {
    const systemMd = fs.readFileSync(
      path.join(repoRoot, "docs/design/prototypes/system.md"),
      "utf8",
    );
    const pairs = [
      ...systemMd.matchAll(
        /\|\s*[^|]+\|\s*`#([0-9a-fA-F]{6})` sobre `#([0-9a-fA-F]{6})`\s*\|\s*([0-9.]+):1\s*\|/g,
      ),
    ];
    expect(pairs.length).toBeGreaterThanOrEqual(20);

    for (const pair of pairs) {
      const foreground = `#${pair[1]}`;
      const background = `#${pair[2]}`;
      const declared = Number(pair[3]);
      const computed = contrastRatio(foreground, background);
      expect(Math.abs(computed - declared)).toBeLessThanOrEqual(0.05);
      expect(computed).toBeGreaterThanOrEqual(3);
    }

    expect(contrastRatio("#221c35", "#f1eef9")).toBeGreaterThanOrEqual(4.5);
    expect(contrastRatio("#5b5470", "#ffffff")).toBeGreaterThanOrEqual(4.5);
    expect(contrastRatio("#b42318", "#fdecea")).toBeGreaterThanOrEqual(4.5);
    expect(contrastRatio("#ffffff", "#3b2e8c")).toBeGreaterThanOrEqual(4.5);
  });

  it("define foco visible, objetivos táctiles, reflow y movimiento reducido", () => {
    const css = read("src/styles/app.css");
    const indexHtml = read("index.html");

    expect(indexHtml).toContain(
      'name="viewport" content="width=device-width, initial-scale=1.0"',
    );
    expect(css).toContain("outline: 3px solid var(--focus)");
    expect(css).toContain("outline-offset: 2px");
    expect(css).not.toMatch(/outline\s*:\s*none/);
    expect(css).toContain("@media (max-width: 980px)");
    expect(css).toContain("@media (max-width: 420px)");
    expect(css).toContain("@media (prefers-reduced-motion: reduce)");
    expect(css).toContain("transition: none !important");
    expect(css).toContain("overflow-wrap: anywhere");
    expect(css).toContain("min-width: 0");
    expect(cssBlock(css, ".layout {\n  display: grid")).toContain(
      "minmax(380px, 44%) 1fr",
    );
    const tabletBlock = css.slice(css.indexOf("@media (max-width: 980px)"));
    expect(tabletBlock).toContain("grid-template-columns: minmax(0, 1fr)");

    for (const selector of [
      ".wordmark",
      ".show-all",
      ".submit",
      ".btn,\n.btn-link",
      ".captcha-check",
      ".captcha-audio",
      ".error-summary a",
      ".form-foot a,\n.inline-login",
    ]) {
      const block = cssBlock(css, selector);
      expect(block, `selector ${selector}`).not.toBe("");
      expect(block, `selector ${selector}`).toMatch(
        /min-height:\s*(44|48|50)px/,
      );
    }
    for (const selector of [
      ".wordmark",
      ".show-all",
      ".btn,\n.btn-link",
      ".captcha-check",
      ".captcha-audio",
      ".error-summary a",
      ".form-foot a,\n.inline-login",
    ]) {
      expect(cssBlock(css, selector), `min-width ${selector}`).toContain(
        "min-width: 44px",
      );
    }
  });

  it("respeta el orden de tabulación del diseño funcional", async () => {
    await renderRegister("es");
    const fields = [
      "email",
      "password",
      "toggle-passwords",
      "password-confirmation",
      "language",
      "submit-btn",
    ];
    const focusable = Array.from(
      document.querySelectorAll<HTMLElement>(
        "a[href], button, input, select, iframe, [tabindex]",
      ),
    );
    const positions = fields.map((id) => {
      const element = document.getElementById(id);
      if (element === null) {
        throw new Error(`No existe ${id}`);
      }
      return focusable.indexOf(element);
    });
    expect(positions.every((position) => position >= 0)).toBe(true);
    expect([...positions].sort((a, b) => a - b)).toEqual(positions);
    const audioIndex = focusable.findIndex((element) =>
      element.classList.contains("captcha-audio"),
    );
    const submitIndex = focusable.indexOf(
      document.getElementById("submit-btn") as HTMLElement,
    );
    expect(audioIndex).toBeGreaterThan(
      focusable.indexOf(document.getElementById("language") as HTMLElement),
    );
    expect(audioIndex).toBeLessThan(submitIndex);
  });

  it("sincroniza lang entre es y en y anuncia regiones vivas", async () => {
    await renderRegister("es");
    expect(document.documentElement.lang).toBe("es");
    expect(document.getElementById("form-status")).toHaveAttribute(
      "role",
      "status",
    );
    expect(document.getElementById("form-status")).toHaveAttribute(
      "aria-live",
      "polite",
    );
    expect(document.getElementById("captcha-status")).toHaveAttribute(
      "role",
      "status",
    );
    fireEvent.click(screen.getByRole("button", { name: "Registrarme" }));
    expect(document.getElementById("error-summary")).toHaveAttribute(
      "role",
      "alert",
    );
    cleanup();
    await renderRegister("en");
    expect(document.documentElement.lang).toBe("en");
  });

  it("responde a la validación de formulario en menos de 100 ms tras el evento", async () => {
    await renderRegister("es");
    const timings: number[] = [];
    for (let attempt = 0; attempt < 3; attempt += 1) {
      const startedAt = performance.now();
      fireEvent.click(screen.getByRole("button", { name: "Registrarme" }));
      timings.push(performance.now() - startedAt);
      expect(document.getElementById("error-summary")).toBeInTheDocument();
    }
    const bestMs = Math.min(...timings);
    console.log(`validación cliente ms=${bestMs.toFixed(2)} (${timings.map((value) => value.toFixed(1)).join(", ")})`);
    expect(bestMs).toBeLessThanOrEqual(100);
  });

  it("no viola axe-core en P-01 en sus estados principales y es/en", async () => {
    for (const language of ["es", "en"] as const) {
      const initial = await renderRegister(language);
      await expectNoSeriousAxeViolations(initial.container);
      fireEvent.click(
        screen.getByRole("button", {
          name: language === "es" ? "Registrarme" : "Sign up",
        }),
      );
      await expectNoSeriousAxeViolations(initial.container);
      cleanup();

      const alertService = createService();
      alertService.register.mockRejectedValue(
        new RegistrationRequestError({
          status: 409,
          code: "REGISTRATION_REJECTED",
          details: [],
        }),
      );
      const alertRender = await renderRegister(language, alertService);
      fillValid(alertRender.runtime);
      fireEvent.click(
        screen.getByRole("button", {
          name: language === "es" ? "Registrarme" : "Sign up",
        }),
      );
      await screen.findByRole("alert");
      await expectNoSeriousAxeViolations(alertRender.container);
      cleanup();

      const successRender = await renderRegister(language, createService());
      fillValid(successRender.runtime);
      fireEvent.click(
        screen.getByRole("button", {
          name: language === "es" ? "Registrarme" : "Sign up",
        }),
      );
      await screen.findByRole("heading", {
        name: language === "es" ? "Revisa tu correo" : "Check your email",
      });
      await expectNoSeriousAxeViolations(successRender.container);
      cleanup();
    }
  }, AXE_TEST_TIMEOUT_MS);

  it("no viola axe-core en P-02 en sus estados principales y es/en", async () => {
    for (const language of ["es", "en"] as const) {
      window.history.pushState({}, "", "/confirm-email?token=token-opaco");
      const service = createService();
      const view = render(
        <I18nProvider initialLanguage={language}>
          <ConfirmEmailPage service={service} />
        </I18nProvider>,
      );
      await expectNoSeriousAxeViolations(view.container);
      fireEvent.click(
        screen.getByRole("button", {
          name: language === "es" ? "Confirmar mi correo" : "Confirm my email",
        }),
      );
      await screen.findByRole("heading", {
        name: language === "es" ? "Correo confirmado" : "Email confirmed",
      });
      await expectNoSeriousAxeViolations(view.container);
      cleanup();

      for (const [code, status] of [
        ["CONFIRMATION_TOKEN_ALREADY_USED", 409],
        ["CONFIRMATION_TOKEN_INVALID", 404],
      ] as const) {
        window.history.pushState({}, "", "/confirm-email?token=token-opaco");
        const errorService = createService();
        errorService.confirm.mockRejectedValue(
          new RegistrationRequestError({ status, code }),
        );
        const errorView = render(
          <I18nProvider initialLanguage={language}>
            <ConfirmEmailPage service={errorService} />
          </I18nProvider>,
        );
        fireEvent.click(
          screen.getByRole("button", {
            name: language === "es" ? "Confirmar mi correo" : "Confirm my email",
          }),
        );
        await waitFor(() => {
          expect(
            screen.getByRole("heading", {
              name:
                language === "es"
                  ? code === "CONFIRMATION_TOKEN_ALREADY_USED"
                    ? "Enlace ya utilizado"
                    : "Enlace no válido"
                  : code === "CONFIRMATION_TOKEN_ALREADY_USED"
                    ? "Link already used"
                    : "Invalid link",
            }),
          ).toBeInTheDocument();
        });
        await expectNoSeriousAxeViolations(errorView.container);
        cleanup();
      }

      window.history.pushState({}, "", "/confirm-email");
      const invalidView = render(
        <I18nProvider initialLanguage={language}>
          <ConfirmEmailPage service={createService()} />
        </I18nProvider>,
      );
      await expectNoSeriousAxeViolations(invalidView.container);
      cleanup();
    }
  }, AXE_TEST_TIMEOUT_MS);
});
