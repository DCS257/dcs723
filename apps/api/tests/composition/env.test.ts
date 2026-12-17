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

  it("exige DATABASE_URL", () => {
    expect(() => parseEnv({})).toThrow(/DATABASE_URL/);
  });

  it("rechaza un puerto no numérico", () => {
    expect(() => parseEnv({ ...base, API_PORT: "no-es-un-puerto" })).toThrow(
      /API_PORT/,
    );
  });
});
