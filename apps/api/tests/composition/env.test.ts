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

describe("parseEnv", () => {
  it("aplica los valores por defecto", () => {
    const env = parseEnv(base);

    expect(env.nodeEnv).toBe("development");
    expect(env.port).toBe(3000);
    expect(env.corsOrigin).toBe("http://localhost:5173");
    expect(env.trustProxy).toBe(false);
    expect(env.recaptchaVerifyUrl).toBe(
      "https://www.google.com/recaptcha/api/siteverify",
    );
    expect(env.recaptchaTimeoutMs).toBe(5000);
    expect(env.mailTimeoutMs).toBe(10000);
    expect(env.logLevel).toBe("info");
    expect(env.logDir).toBe("logs");
    expect(env.logToFile).toBe(true);
    expect(env.logFileRetentionDays).toBe(30);
    expect(env.graylogEnabled).toBe(false);
    expect(env.graylogPort).toBe(12201);
  });

  it("convierte puertos y booleanos de forma estricta", () => {
    const env = parseEnv({
      ...base,
      API_PORT: "4000",
      LOG_TO_FILE: "false",
      LOG_FILE_COMPRESS: "1",
      GRAYLOG_ENABLED: "0",
    });

    expect(env.port).toBe(4000);
    expect(env.logToFile).toBe(false);
    expect(env.logFileCompress).toBe(true);
    expect(env.graylogEnabled).toBe(false);
  });

  it("rechaza una DATABASE_URL que no es de PostgreSQL", () => {
    expect(() =>
      parseEnv({ ...base, DATABASE_URL: "https://example.com/db" }),
    ).toThrow(/Configuración inválida/);
  });

  it("construye DATABASE_URL desde las piezas si POSTGRES_IP está definida", () => {
    const env = parseEnv({
      ...base,
      DATABASE_URL: undefined,
      POSTGRES_IP: "10.0.0.12",
      POSTGRES_USER: "usuario",
      POSTGRES_PASSWORD: "p@ss:word/1",
      POSTGRES_DB: "dcs723_prod",
    });

    expect(env.databaseUrl).toBe(
      "postgresql://usuario:p%40ss%3Aword%2F1@10.0.0.12:5432/dcs723_prod",
    );
  });

  it("usa POSTGRES_PORT en la URL y prioriza las piezas sobre DATABASE_URL", () => {
    const env = parseEnv({
      ...base,
      POSTGRES_IP: "db.externo.local",
      POSTGRES_PORT: "6432",
      POSTGRES_USER: "u",
      POSTGRES_PASSWORD: "p",
      POSTGRES_DB: "base",
    });

    expect(env.databaseUrl).toBe(
      "postgresql://u:p@db.externo.local:6432/base",
    );
  });

  it("mantiene DATABASE_URL como override si POSTGRES_IP está vacía", () => {
    const env = parseEnv({ ...base, POSTGRES_IP: "" });

    expect(env.databaseUrl).toBe(base.DATABASE_URL);
  });

  it("informa de las variables PostgreSQL que faltan al usar POSTGRES_IP", () => {
    expect(() =>
      parseEnv({
        ...base,
        DATABASE_URL: undefined,
        POSTGRES_IP: "db",
        POSTGRES_USER: "u",
        POSTGRES_PASSWORD: "",
        POSTGRES_DB: "base",
      }),
    ).toThrow(/POSTGRES_PASSWORD/);

    expect(() =>
      parseEnv({
        ...base,
        DATABASE_URL: undefined,
        POSTGRES_IP: "db",
        POSTGRES_PASSWORD: "p",
        POSTGRES_DB: "base",
      }),
    ).toThrow(/POSTGRES_USER/);

    expect(() =>
      parseEnv({
        ...base,
        DATABASE_URL: undefined,
        POSTGRES_IP: "db",
        POSTGRES_USER: "u",
        POSTGRES_PASSWORD: "p",
        POSTGRES_DB: "",
      }),
    ).toThrow(/POSTGRES_DB/);
  });

  it("exige DATABASE_URL cuando no hay POSTGRES_IP y valida POSTGRES_PORT", () => {
    expect(() =>
      parseEnv({ ...base, DATABASE_URL: undefined, POSTGRES_IP: undefined }),
    ).toThrow(/DATABASE_URL/);

    expect(() =>
      parseEnv({
        ...base,
        POSTGRES_IP: "db",
        POSTGRES_PORT: "no-es-un-puerto",
        POSTGRES_USER: "u",
        POSTGRES_PASSWORD: "p",
        POSTGRES_DB: "base",
      }),
    ).toThrow(/POSTGRES_PORT/);
  });

  it("rechaza un puerto no numérico", () => {
    expect(() => parseEnv({ ...base, API_PORT: "no-es-un-puerto" })).toThrow(
      /API_PORT/,
    );
  });

  it("exige las variables del módulo fuera de test y las permite omitir en test", () => {
    const withoutModuleVars = {
      DATABASE_URL: base.DATABASE_URL,
    };
    expect(() => parseEnv(withoutModuleVars)).toThrow(
      /RECAPTCHA_SECRET_KEY es obligatoria fuera de test/,
    );
    expect(() =>
      parseEnv({ ...withoutModuleVars, NODE_ENV: "test" }),
    ).not.toThrow();

    for (const field of [
      "RECAPTCHA_SECRET_KEY",
      "VITE_RECAPTCHA_SITE_KEY",
      "SMTP_HOST",
      "SMTP_USER",
      "SMTP_PASSWORD",
      "MAIL_FROM",
      "APP_PUBLIC_URL",
    ] as const) {
      expect(() =>
        parseEnv({ ...base, [field]: undefined }),
      ).toThrow(new RegExp(`Configuración inválida`));
    }
  });

  it("normaliza APP_PUBLIC_URL sin barra final y valida su protocolo", () => {
    const env = parseEnv({
      ...base,
      APP_PUBLIC_URL: "https://app.example.test/",
    });
    expect(env.appPublicUrl).toBe("https://app.example.test");

    expect(() =>
      parseEnv({ ...base, APP_PUBLIC_URL: "ftp://app.example.test" }),
    ).toThrow(/APP_PUBLIC_URL/);
  });

  it("rechaza CORS abierto y SMTP sin TLS en producción/staging", () => {
    expect(() =>
      parseEnv({
        ...base,
        NODE_ENV: "production",
        CORS_ORIGIN: "*",
        SMTP_SECURE: "starttls",
      }),
    ).toThrow(/CORS_ORIGIN/);

    expect(() =>
      parseEnv({
        ...base,
        NODE_ENV: "staging",
        CORS_ORIGIN: "https://app.example.test",
        SMTP_SECURE: "false",
      }),
    ).toThrow(/SMTP_SECURE/);
  });

  it("interpreta TRUST_PROXY de forma segura", () => {
    expect(parseEnv({ ...base, TRUST_PROXY: "false" }).trustProxy).toBe(false);
    expect(parseEnv({ ...base, TRUST_PROXY: "2" }).trustProxy).toBe(2);
    expect(
      parseEnv({ ...base, TRUST_PROXY: "loopback" }).trustProxy,
    ).toBe("loopback");
    expect(() => parseEnv({ ...base, TRUST_PROXY: "true" })).toThrow(
      /TRUST_PROXY/,
    );
    expect(() => parseEnv({ ...base, TRUST_PROXY: "*" })).toThrow(
      /TRUST_PROXY/,
    );
  });

  it("valida el sentido de SMTP_SECURE", () => {
    expect(parseEnv({ ...base, SMTP_SECURE: "implicit" }).smtpSecure).toBe(
      "implicit",
    );
    expect(parseEnv({ ...base, SMTP_SECURE: "starttls" }).smtpSecure).toBe(
      "starttls",
    );
    expect(() => parseEnv({ ...base, SMTP_SECURE: "otro" })).toThrow(
      /SMTP_SECURE/,
    );
  });
});
