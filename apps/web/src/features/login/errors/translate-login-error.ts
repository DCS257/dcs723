import type { MessageKey } from "../../../i18n/messages";
import { AuthRequestError } from "../../../services/auth-service";

/**
 * Traduce por `error.code` (nunca por `error.message`). Cualquier fallo de
 * credenciales/cuenta/CAPTCHA/campos llega como `LOGIN_FAILED` y comparte el
 * literal único `login-error-generic` (ADR-0018, RB-3).
 */
export const translateLoginError = (error: unknown): MessageKey => {
  if (!(error instanceof AuthRequestError)) {
    return "login-error-unexpected";
  }
  if (error.status === null || error.code === "NETWORK_ERROR") {
    return "login-error-network";
  }
  switch (error.code) {
    case "LOGIN_FAILED":
      return "login-error-generic";
    case "RATE_LIMIT_EXCEEDED":
      return "login-error-rate-limit";
    case "CAPTCHA_UNAVAILABLE":
      return "login-error-captcha-unavailable";
    case "CSRF_INVALID":
      return "login-error-session";
    case "PAYLOAD_TOO_LARGE":
    case "BAD_REQUEST":
    case "INTERNAL_ERROR":
    default:
      return "login-error-unexpected";
  }
};
