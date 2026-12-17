import { describe, expect, it } from "vitest";

import { parseEnv } from "../../src/composition/env.js";

const base = {
  DATABASE_URL: "postgresql://user:password@localhost:5432/db",
};

describe("parseEnv", () => {
  it("aplica los valores por defecto", () => {
    const env = parseEnv(base);

    expect(env.nodeEnv).toBe("development");
    expect(env.port).toBe(3000);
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
      parseEnv({ DATABASE_URL: "https://example.com/db" }),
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
});
