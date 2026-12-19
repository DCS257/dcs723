import { describe, expect, it } from "vitest";

import { parseEnv } from "../../src/composition/env.js";

const base = {
  DATABASE_URL: "postgresql://user:password@localhost:5432/db",
  RECAPTCHA_SECRET_KEY: "recaptcha-secret-test",
  VITE_RECAPTCHA_SITE_KEY: "recaptcha-site-test",
  SMTP_HOST: "smtp.example.test",
  SMTP_USER: "smtp-user-test",
  SMTP_PASSWORD: "smtp-password-test",
  MAIL_FROM: "no-reply@example.test",
  APP_PUBLIC_URL: "https://app.example.test",
};

describe("configuración de cookies de sesión (TASK-013)", () => {
  it("aplica nombre dcs_session y COOKIE_SECURE=true por defecto", () => {
    const env = parseEnv(base);
    expect(env.sessionCookieName).toBe("dcs_session");
    expect(env.cookieSecure).toBe(true);
  });

  it("permite SESSION_COOKIE_NAME y COOKIE_SECURE=false en local/test", () => {
    expect(parseEnv({ ...base, SESSION_COOKIE_NAME: "otra_cookie" }).sessionCookieName).toBe(
      "otra_cookie",
    );
    expect(parseEnv({ ...base, NODE_ENV: "development", COOKIE_SECURE: "false" }).cookieSecure).toBe(
      false,
    );
    expect(parseEnv({ ...base, NODE_ENV: "test", COOKIE_SECURE: "false" }).cookieSecure).toBe(
      false,
    );
  });

  it.each(["staging", "production"] as const)(
    "rechaza COOKIE_SECURE=false en %s",
    (nodeEnv) => {
      expect(() =>
        parseEnv({ ...base, NODE_ENV: nodeEnv, COOKIE_SECURE: "false" }),
      ).toThrow(/COOKIE_SECURE/);
    },
  );

  it("rechaza un nombre de cookie vacío", () => {
    expect(() => parseEnv({ ...base, SESSION_COOKIE_NAME: "" })).toThrow(
      /Configuración inválida/,
    );
  });
});
