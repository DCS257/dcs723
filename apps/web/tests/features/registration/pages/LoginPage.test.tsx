import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { LoginPage } from "../../../../src/features/registration/pages/LoginPage";
import { RegisterPage } from "../../../../src/features/registration/pages/RegisterPage";
import { I18nProvider } from "../../../../src/i18n/LanguageContext";
import type { RegistrationService } from "../../../../src/services/registration-service";
import { createFakeRecaptchaRuntime } from "../../../doubles/fake-recaptcha-runtime";

afterEach(() => {
  cleanup();
});

const fakeService = (): RegistrationService => ({
  register: vi.fn().mockResolvedValue({ status: "pending" }),
  confirm: vi.fn().mockResolvedValue({ status: "active" }),
});

describe("P-03 transición a Login", () => {
  it("reserva la ruta /login sin implementar login ni crear sesión", () => {
    const cookieBefore = document.cookie;
    render(
      <I18nProvider initialLanguage="es">
        <LoginPage />
      </I18nProvider>,
    );

    expect(
      screen.getByRole("heading", { name: "Inicia sesión" }),
    ).toBeInTheDocument();
    expect(screen.queryByRole("form")).not.toBeInTheDocument();
    expect(document.cookie).toBe(cookieBefore);
  });

  it("el enlace «Inicia sesión» de P-01 apunta a /login y es operable por teclado", async () => {
    const runtime = createFakeRecaptchaRuntime();
    render(
      <I18nProvider initialLanguage="es">
        <RegisterPage
          service={fakeService()}
          captchaRuntime={runtime}
          siteKey="site-key-test"
        />
      </I18nProvider>,
    );
    const link = await screen.findByRole("link", { name: "Inicia sesión" });
    expect(link).toHaveAttribute("href", "/login");
    expect(link.closest(".form-foot")).not.toBeNull();
    link.focus();
    expect(link).toHaveFocus();
    expect(() => fireEvent.click(link)).not.toThrow();
    expect(document.cookie).toBe("");
  });
});
