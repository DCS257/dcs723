import { describe, expect, it } from "vitest";

import {
  messages,
  type MessageKey,
} from "../../src/i18n/messages";

const REQUIRED_KEYS: MessageKey[] = [
  "reg-title",
  "reg-intro",
  "reg-email-label",
  "reg-email-hint",
  "reg-password-label",
  "reg-password-hint",
  "reg-confirm-label",
  "reg-show-password",
  "reg-hide-password",
  "reg-language-label",
  "reg-language-placeholder",
  "reg-language-option-es",
  "reg-language-option-en",
  "reg-language-hint",
  "reg-captcha-label",
  "reg-captcha-load-error",
  "reg-captcha-missing",
  "reg-submit",
  "reg-submit-loading",
  "reg-has-account",
  "reg-login-link",
  "err-summary-title",
  "err-email-required",
  "err-email-invalid",
  "err-password-required",
  "err-password-policy",
  "err-password-confirm-required",
  "err-password-mismatch",
  "err-language-invalid",
  "err-captcha-invalid",
  "err-field-invalid",
  "err-registration-rejected",
  "err-rate-limit",
  "err-email-delivery",
  "err-captcha-unavailable",
  "err-network",
  "err-generic",
  "reg-success-title",
  "reg-success-body",
  "reg-success-no-resend",
  "conf-title",
  "conf-intro",
  "conf-submit",
  "conf-loading",
  "conf-success-title",
  "conf-success-body",
  "conf-success-login",
  "conf-already-used-title",
  "conf-already-used-body",
  "conf-invalid-title",
  "conf-invalid-body",
  "conf-no-resend",
  "conf-retry",
  "captcha-audio",
  "captcha-robot",
  "captcha-terms",
];

describe("diccionario i18n es/en", () => {
  it("contiene todas las claves en ambos idiomas y ninguna vacía", () => {
    const esKeys = Object.keys(messages.es).sort();
    const enKeys = Object.keys(messages.en).sort();
    expect(enKeys).toEqual(esKeys);

    for (const key of REQUIRED_KEYS) {
      expect(messages.es[key]).toBeTruthy();
      expect(messages.en[key]).toBeTruthy();
    }
    for (const key of esKeys as MessageKey[]) {
      expect(messages.es[key].trim().length).toBeGreaterThan(0);
      expect(messages.en[key].trim().length).toBeGreaterThan(0);
    }
  });

  it("mantiene los literales exactos del diseño funcional", () => {
    expect(messages.es["reg-title"]).toBe("Crear una cuenta");
    expect(messages.en["reg-title"]).toBe("Create an account");
    expect(messages.es["reg-language-placeholder"]).toBe(
      "Selecciona un idioma",
    );
    expect(messages.en["reg-language-placeholder"]).toBe(
      "Select a language",
    );
    expect(messages.es["err-language-invalid"]).toBe(
      "Selecciona un idioma válido (español o inglés)",
    );
    expect(messages.en["err-rate-limit"]).toBe(
      "Too many attempts. Please try again later.",
    );
    expect(messages.es["reg-success-no-resend"]).toBe(
      "Si no lo recibes, revisa tu carpeta de spam. No es posible reenviar el correo de confirmación.",
    );
    expect(messages.es["conf-success-login"]).toBe("Ir a iniciar sesión");
    expect(messages.en["conf-success-login"]).toBe("Go to log in");
  });
});
