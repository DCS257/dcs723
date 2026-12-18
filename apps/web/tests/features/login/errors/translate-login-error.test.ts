import { describe, expect, it } from "vitest";

import { translateLoginError } from "../../../../src/features/login/errors/translate-login-error";
import { AuthRequestError } from "../../../../src/services/auth-service";

const cases: [string, number, string][] = [
  ["LOGIN_FAILED", 401, "login-error-generic"],
  ["RATE_LIMIT_EXCEEDED", 429, "login-error-rate-limit"],
  ["CAPTCHA_UNAVAILABLE", 503, "login-error-captcha-unavailable"],
  ["CSRF_INVALID", 403, "login-error-session"],
  ["PAYLOAD_TOO_LARGE", 413, "login-error-unexpected"],
  ["BAD_REQUEST", 400, "login-error-unexpected"],
  ["INTERNAL_ERROR", 500, "login-error-unexpected"],
  ["CODIGO_DESCONOCIDO", 418, "login-error-unexpected"],
];

describe("translateLoginError (TASK-018, TASK-021)", () => {
  it.each(cases)("mapea %s a %s", (code, status, expected) => {
    expect(
      translateLoginError(new AuthRequestError({ status, code })),
    ).toBe(expected);
  });

  it("traduce el fallo de red y errores no tipados", () => {
    expect(translateLoginError(AuthRequestError.network())).toBe(
      "login-error-network",
    );
    expect(translateLoginError(new Error("cualquier cosa"))).toBe(
      "login-error-unexpected",
    );
  });
});
