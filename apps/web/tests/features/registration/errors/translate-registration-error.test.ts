import { describe, expect, it } from "vitest";

import { messages } from "../../../../src/i18n/messages";
import {
  translateRegistrationError,
  translateRegistrationErrorForLanguage,
} from "../../../../src/features/registration/errors/translate-registration-error";
import { RegistrationRequestError } from "../../../../src/services/registration-service";

const errorWith = (
  code: string,
  details: { field: string; code: string; message?: string }[] = [],
  status: number | null = 422,
): RegistrationRequestError =>
  new RegistrationRequestError({
    status,
    code,
    details: details.map((detail) => ({
      ...detail,
      message: detail.message ?? "mensaje del servidor",
    })),
  });

describe("translateRegistrationError", () => {
  it.each([
    ["body.email", "INVALID_EMAIL_FORMAT", "email", "err-email-invalid"],
    ["body.password", "PASSWORD_POLICY", "password", "err-password-policy"],
    [
      "body.passwordConfirmation",
      "PASSWORD_CONFIRMATION_MISMATCH",
      "passwordConfirmation",
      "err-password-mismatch",
    ],
    ["body.language", "LANGUAGE_INVALID", "language", "err-language-invalid"],
    ["body.captchaToken", "CAPTCHA_INVALID", "captchaToken", "err-captcha-invalid"],
    ["body.email", "REQUIRED_FIELD", "email", "err-email-required"],
    ["body.password", "REQUIRED_FIELD", "password", "err-password-required"],
    [
      "body.passwordConfirmation",
      "REQUIRED_FIELD",
      "passwordConfirmation",
      "err-password-confirm-required",
    ],
    ["body.language", "REQUIRED_FIELD", "language", "err-language-invalid"],
    ["body.captchaToken", "REQUIRED_FIELD", "captchaToken", "reg-captcha-missing"],
    ["body.email", "INVALID_FIELD", "email", "err-field-invalid"],
  ] as const)(
    "traduce (%s, %s) a %s.%s",
    (field, detailCode, expectedField, expectedKey) => {
      const result = translateRegistrationError(
        errorWith("VALIDATION_ERROR", [{ field, code: detailCode }]),
      );

      expect(result.fieldErrors[expectedField]).toBe(expectedKey);
      expect(result.generalError).toBeNull();
      expect(result.shouldResetCaptcha).toBe(detailCode === "CAPTCHA_INVALID");
    },
  );

  it("traduce el detalle desconocido en campo identificado con err-field-invalid", () => {
    const result = translateRegistrationError(
      errorWith("VALIDATION_ERROR", [
        { field: "body.email", code: "CODIGO_NUEVO" },
      ]),
    );
    expect(result.fieldErrors.email).toBe("err-field-invalid");
  });

  it("aplica el respaldo cuando el detalle no tiene campo o es inesperado", () => {
    const unknownField = translateRegistrationError(
      errorWith("VALIDATION_ERROR", [{ field: "body.otro", code: "X" }]),
    );
    expect(unknownField.fieldErrors).toEqual({});
    expect(unknownField.generalError).toBe("err-generic");

    const unexpected = translateRegistrationError(
      errorWith("VALIDATION_ERROR", [
        { field: "body.extra", code: "UNEXPECTED_FIELD" },
      ]),
    );
    expect(unexpected.generalError).toBe("err-generic");

    const empty = translateRegistrationError(errorWith("VALIDATION_ERROR"));
    expect(empty.generalError).toBe("err-generic");
  });

  it.each([
    ["REGISTRATION_REJECTED", "err-registration-rejected"],
    ["RATE_LIMIT_EXCEEDED", "err-rate-limit"],
    ["EMAIL_DELIVERY_FAILED", "err-email-delivery"],
    ["CAPTCHA_UNAVAILABLE", "err-captcha-unavailable"],
    ["BAD_REQUEST", "err-generic"],
    ["INTERNAL_ERROR", "err-generic"],
    ["CONFIRMATION_TOKEN_INVALID", "conf-invalid-title"],
    ["CONFIRMATION_TOKEN_ALREADY_USED", "conf-already-used-title"],
    ["CODIGO_DESCONOCIDO", "err-generic"],
  ] as const)("traduce error general %s a %s", (code, expectedKey) => {
    const result = translateRegistrationError(errorWith(code, [], 409));
    expect(result.fieldErrors).toEqual({});
    expect(result.generalError).toBe(expectedKey);
  });

  it("traduce el fallo de red a err-network", () => {
    const result = translateRegistrationError(
      new RegistrationRequestError({
        status: null,
        code: "NETWORK_ERROR",
      }),
    );
    expect(result.generalError).toBe("err-network");
  });

  it("produce los textos localizados es/en sin depender de message del servidor", () => {
    const error = errorWith(
      "VALIDATION_ERROR",
      [
        {
          field: "body.email",
          code: "INVALID_EMAIL_FORMAT",
          message: "TEXTO DEL SERVIDOR QUE NO DEBE MOSTRARSE",
        },
      ],
    );
    const es = translateRegistrationErrorForLanguage(error, "es");
    const en = translateRegistrationErrorForLanguage(error, "en");

    expect(es.fieldErrors.email).toBe(messages.es["err-email-invalid"]);
    expect(en.fieldErrors.email).toBe(messages.en["err-email-invalid"]);
    expect(JSON.stringify(es)).not.toContain("TEXTO DEL SERVIDOR");
    expect(JSON.stringify(en)).not.toContain("TEXTO DEL SERVIDOR");
  });
});
