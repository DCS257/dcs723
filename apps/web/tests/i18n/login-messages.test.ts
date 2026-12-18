import { describe, expect, it } from "vitest";

import { messages, type MessageKey } from "../../src/i18n/messages";

const DESIGN_LITERALS: [MessageKey, string, string][] = [
  ["login-title", "Iniciar sesión", "Log in"],
  ["login-intro", "Accede con tu correo electrónico y tu contraseña.", "Log in with your email address and password."],
  ["login-email-label", "Correo electrónico", "Email address"],
  ["login-email-hint", "Se usa tal cual lo escribes: sin espacios y distinguiendo mayúsculas y minúsculas.", "Used exactly as typed: no spaces and case-sensitive."],
  ["login-password-label", "Contraseña", "Password"],
  ["login-show-password", "Mostrar contraseña", "Show password"],
  ["login-hide-password", "Ocultar contraseña", "Hide password"],
  ["login-captcha-label", "Verificación de seguridad", "Security check"],
  ["login-captcha-load-error", "No se pudo cargar el CAPTCHA. Recarga la página o inténtalo de nuevo más tarde.", "The CAPTCHA could not be loaded. Reload the page or try again later."],
  ["login-submit", "Iniciar sesión", "Log in"],
  ["login-submit-loading", "Iniciando sesión…", "Logging in…"],
  ["login-bootstrap-loading", "Comprobando la sesión…", "Checking your session…"],
  ["login-forgot-link", "¿Has olvidado tu contraseña?", "Forgot your password?"],
  ["login-error-generic", "No se pudo iniciar sesión. Comprueba tus datos e inténtalo de nuevo.", "Could not log in. Check your details and try again."],
  ["login-error-rate-limit", "Demasiados intentos. Inténtalo de nuevo más tarde.", "Too many attempts. Please try again later."],
  ["login-error-captcha-unavailable", "No se pudo verificar el CAPTCHA. Inténtalo de nuevo.", "The CAPTCHA could not be verified. Please try again."],
  ["login-error-session", "No se pudo completar el inicio de sesión. Recarga la página e inténtalo de nuevo.", "Could not complete log in. Reload the page and try again."],
  ["login-error-network", "No se pudo conectar con el servidor. Comprueba tu conexión e inténtalo de nuevo.", "Could not connect to the server. Check your connection and try again."],
  ["login-error-unexpected", "Ha ocurrido un error inesperado. Inténtalo de nuevo más tarde.", "An unexpected error occurred. Please try again later."],
  ["login-authenticated-title", "Ya has iniciado sesión", "You are already logged in"],
  ["login-authenticated-body", "Tu sesión está activa. Puedes continuar a la plataforma o cerrar la sesión.", "Your session is active. You can continue to the platform or log out."],
  ["login-continue", "Continuar a la plataforma", "Continue to the platform"],
  ["login-logged-out", "Sesión cerrada. Puedes iniciar sesión de nuevo.", "You have logged out. You can log in again."],
  ["logout-button", "Cerrar sesión", "Log out"],
  ["logout-loading", "Cerrando sesión…", "Logging out…"],
  ["logout-error", "No se pudo cerrar la sesión. Inténtalo de nuevo.", "Could not log out. Please try again."],
];

describe("i18n del módulo de Login (TASK-019)", () => {
  it("contiene todas las claves del diseño con los literales exactos en es y en", () => {
    for (const [key, esText, enText] of DESIGN_LITERALS) {
      expect(messages.es[key]).toBe(esText);
      expect(messages.en[key]).toBe(enText);
    }
  });

  it("tiene las mismas claves en ambos idiomas y ninguna vacía", () => {
    const esKeys = Object.keys(messages.es).sort();
    const enKeys = Object.keys(messages.en).sort();
    expect(enKeys).toEqual(esKeys);
    for (const key of esKeys as MessageKey[]) {
      expect(messages.es[key].trim().length).toBeGreaterThan(0);
      expect(messages.en[key].trim().length).toBeGreaterThan(0);
    }
  });
});
