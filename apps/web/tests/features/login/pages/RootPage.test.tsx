import fs from "node:fs";
import path from "node:path";

import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { RootPage } from "../../../../src/features/login/pages/RootPage";
import { I18nProvider } from "../../../../src/i18n/LanguageContext";
import type { AuthService } from "../../../../src/services/auth-service";

afterEach(() => {
  cleanup();
});

const createService = (
  overrides: {
    getSession?: AuthService["getSession"];
    logout?: AuthService["logout"];
  } = {},
): AuthService => ({
  getSession:
    overrides.getSession ??
    vi.fn().mockResolvedValue({ authenticated: true, csrfToken: "csrf" }),
  login: vi.fn().mockResolvedValue({ status: "authenticated", csrfToken: "new" }),
  logout: overrides.logout ?? vi.fn().mockResolvedValue(undefined),
});

const renderRoot = (
  service: AuthService,
  navigate = vi.fn(),
  language: "es" | "en" = "es",
) =>
  render(
    <I18nProvider initialLanguage={language}>
      <RootPage service={service} navigate={navigate} />
    </I18nProvider>,
  );

describe("P-04 RootPage (TASK-023)", () => {
  it("sin sesión redirige a /login sin mostrar controles ni copy", async () => {
    const navigate = vi.fn();
    renderRoot(
      createService({
        getSession: vi.fn().mockResolvedValue({ authenticated: false, csrfToken: "c" }),
      }),
      navigate,
    );

    await waitFor(() => expect(navigate).toHaveBeenCalledWith("/login"));
    expect(screen.queryByRole("button")).not.toBeInTheDocument();
    expect(screen.queryByRole("heading")).not.toBeInTheDocument();
    expect(screen.queryByRole("link")).not.toBeInTheDocument();
  });

  it("si falla la comprobación de sesión redirige a /login sin contenido adicional", async () => {
    const navigate = vi.fn();
    renderRoot(
      createService({
        getSession: vi.fn().mockRejectedValue(new Error("red")),
      }),
      navigate,
    );

    await waitFor(() => expect(navigate).toHaveBeenCalledWith("/login"));
    expect(screen.queryByRole("button")).not.toBeInTheDocument();
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });

  it("con sesión válida muestra solo el botón Cerrar sesión enfocado y sin más contenido", async () => {
    renderRoot(createService());

    const button = await screen.findByRole("button", { name: "Cerrar sesión" });
    await waitFor(() => expect(button).toHaveFocus());
    expect(screen.getAllByRole("button")).toHaveLength(1);
    expect(screen.queryByRole("heading")).not.toBeInTheDocument();
    expect(screen.queryByRole("link")).not.toBeInTheDocument();
    expect(screen.queryByText(/todos los dispositivos|all devices/i)).toBeNull();
  });

  it("muestra carga en región viva, error enfocado y navega a /login tras el éxito", async () => {
    let resolveLogout: () => void = () => undefined;
    let rejectLogout: (error: unknown) => void = () => undefined;
    const logout = vi
      .fn()
      .mockImplementationOnce(
        () =>
          new Promise<void>((_resolve, reject) => {
            rejectLogout = reject;
          }),
      )
      .mockImplementationOnce(
        () =>
          new Promise<void>((resolve) => {
            resolveLogout = resolve;
          }),
      );
    const navigate = vi.fn();
    renderRoot(createService({ logout }), navigate);

    const button = await screen.findByRole("button", { name: "Cerrar sesión" });
    fireEvent.click(button);

    expect(screen.getByRole("button", { name: "Cerrando sesión…" })).toBeDisabled();
    expect(screen.getByRole("status")).toHaveTextContent("Cerrando sesión…");

    rejectLogout(new Error("red"));
    const alert = await screen.findByRole("alert");
    expect(alert).toHaveTextContent(
      "No se pudo cerrar la sesión. Inténtalo de nuevo.",
    );
    expect(alert).toHaveFocus();
    expect(screen.getByRole("button", { name: "Cerrar sesión" })).toBeEnabled();

    fireEvent.click(screen.getByRole("button", { name: "Cerrar sesión" }));
    resolveLogout();
    await waitFor(() => {
      expect(navigate).toHaveBeenCalledWith("/login", { loggedOut: true });
    });
    expect(logout).toHaveBeenCalledTimes(2);
  });

  it("se muestra en inglés", async () => {
    renderRoot(createService(), vi.fn(), "en");
    expect(await screen.findByRole("button", { name: "Log out" })).toBeInTheDocument();
  });

  it("reserva espacio sobre el botón de logout para el selector global fijo (escritorio y 320 px)", () => {
    const css = fs.readFileSync(
      path.resolve(process.cwd(), "src/styles/app.css"),
      "utf8",
    );
    const switcherTop = Number(
      /\.language-switcher\s*\{[^}]*top:\s*(\d+)px/.exec(css)?.[1] ?? "0",
    );
    const buttonHeight = Number(
      /\.language-button\s*\{[^}]*min-height:\s*(\d+)px/.exec(css)?.[1] ?? "0",
    );
    expect(switcherTop).toBeGreaterThan(0);
    expect(buttonHeight).toBeGreaterThanOrEqual(44);
    const minPaddingTop = switcherTop + buttonHeight;

    const baseRootStage = /\.root-stage\s*\{[^}]*padding:\s*(\d+)px 24px 24px/.exec(
      css,
    );
    expect(Number(baseRootStage?.[1] ?? "0")).toBeGreaterThanOrEqual(minPaddingTop);

    const mobileBlock = css.slice(css.indexOf("@media (max-width: 420px)"));
    const mobileRootStage = /\.root-stage\s*\{[^}]*padding:\s*(\d+)px 16px 16px/.exec(
      mobileBlock,
    );
    expect(Number(mobileRootStage?.[1] ?? "0")).toBeGreaterThanOrEqual(
      minPaddingTop,
    );
    expect(css).not.toMatch(/outline\s*:\s*none/);
    expect(css).toContain("@media (prefers-reduced-motion: reduce)");
  });
});
