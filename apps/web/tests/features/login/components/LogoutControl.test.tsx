import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { LogoutControl } from "../../../../src/features/login/components/LogoutControl";
import { I18nProvider } from "../../../../src/i18n/LanguageContext";
import type { AuthService } from "../../../../src/services/auth-service";

afterEach(() => {
  cleanup();
});

const createService = (
  logout: AuthService["logout"] = vi.fn().mockResolvedValue(undefined),
): AuthService => ({
  getSession: vi.fn().mockResolvedValue({ authenticated: true, csrfToken: "csrf" }),
  login: vi.fn().mockResolvedValue({ status: "authenticated", csrfToken: "new" }),
  logout,
});

const renderControl = (
  service: AuthService,
  onLoggedOut?: () => void,
  language: "es" | "en" = "es",
) =>
  render(
    <I18nProvider initialLanguage={language}>
      <LogoutControl
        service={service}
        onLoggedOut={onLoggedOut}
        className="btn btn-secondary"
      />
    </I18nProvider>,
  );

describe("LogoutControl P-02 (TASK-022)", () => {
  it("muestra carga, anuncia en región viva y deshabilita el botón", async () => {
    let resolveLogout: () => void = () => undefined;
    const logout = vi.fn(
      () =>
        new Promise<void>((resolve) => {
          resolveLogout = resolve;
        }),
    );
    const service = createService(logout);
    renderControl(service, vi.fn());

    const button = screen.getByRole("button", { name: "Cerrar sesión" });
    fireEvent.click(button);

    expect(screen.getByRole("button", { name: "Cerrando sesión…" })).toBeDisabled();
    const status = screen.getByRole("status");
    expect(status).toHaveTextContent("Cerrando sesión…");

    resolveLogout();
    await waitFor(() => {
      expect(screen.getByRole("button", { name: "Cerrar sesión" })).toBeEnabled();
    });
  });

  it("en error muestra logout-error en role=alert con foco y permite reintentar", async () => {
    const logout = vi
      .fn()
      .mockRejectedValueOnce(new Error("red caída"))
      .mockResolvedValueOnce(undefined);
    const onLoggedOut = vi.fn();
    renderControl(createService(logout), onLoggedOut);

    fireEvent.click(screen.getByRole("button", { name: "Cerrar sesión" }));

    const alert = await screen.findByRole("alert");
    expect(alert).toHaveTextContent("No se pudo cerrar la sesión. Inténtalo de nuevo.");
    expect(alert).toHaveFocus();
    const retryButton = screen.getByRole("button", { name: "Cerrar sesión" });
    expect(retryButton).toBeEnabled();

    fireEvent.click(retryButton);
    await waitFor(() => {
      expect(logout).toHaveBeenCalledTimes(2);
      expect(onLoggedOut).toHaveBeenCalledTimes(1);
    });
  });

  it("no ofrece cierre de sesión en todos los dispositivos y es operable por teclado", () => {
    renderControl(createService(), vi.fn());
    expect(screen.queryByText(/todos los dispositivos|all devices/i)).toBeNull();
    const button = screen.getByRole("button", { name: "Cerrar sesión" });
    button.focus();
    expect(button).toHaveFocus();
  });

  it("en inglés usa los textos en (logout-*)", () => {
    renderControl(createService(), vi.fn(), "en");
    expect(screen.getByRole("button", { name: "Log out" })).toBeInTheDocument();
  });
});
