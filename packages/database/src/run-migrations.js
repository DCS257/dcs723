"use strict";

const path = require("node:path");
const { spawnSync } = require("node:child_process");

const readEnv = (name) => {
  const value = process.env[name];
  return typeof value === "string" && value.trim() !== "" ? value : undefined;
};

const fail = (message) => {
  console.error(`Configuración inválida: ${message}`);
  process.exit(1);
};

const resolveDatabaseUrl = () => {
  const postgresIp = readEnv("POSTGRES_IP");

  if (postgresIp !== undefined) {
    const missing = ["POSTGRES_USER", "POSTGRES_PASSWORD", "POSTGRES_DB"].filter(
      (name) => readEnv(name) === undefined,
    );
    if (missing.length > 0) {
      fail(
        `faltan variables obligatorias cuando POSTGRES_IP está definida: ${missing.join(", ")}`,
      );
    }

    const portValue = readEnv("POSTGRES_PORT") ?? "5432";
    const port = Number(portValue);
    if (!Number.isInteger(port) || port < 1 || port > 65535) {
      fail("POSTGRES_PORT debe ser un puerto válido");
    }

    const user = encodeURIComponent(readEnv("POSTGRES_USER"));
    const password = encodeURIComponent(readEnv("POSTGRES_PASSWORD"));
    const database = readEnv("POSTGRES_DB");
    return `postgresql://${user}:${password}@${postgresIp}:${port}/${database}`;
  }

  const databaseUrl = readEnv("DATABASE_URL");
  if (databaseUrl === undefined) {
    fail("DATABASE_URL es obligatoria si POSTGRES_IP no está definida");
  }
  return databaseUrl;
};

const databaseUrl = resolveDatabaseUrl();
const nodePgMigrateCli = path.resolve(
  __dirname,
  "..",
  "node_modules",
  "node-pg-migrate",
  "bin",
  "node-pg-migrate.js",
);

const result = spawnSync(
  process.execPath,
  [nodePgMigrateCli, "-m", "migrations", ...process.argv.slice(2)],
  {
    stdio: "inherit",
    env: { ...process.env, DATABASE_URL: databaseUrl },
  },
);

if (result.error) {
  console.error(`No se pudo ejecutar node-pg-migrate: ${result.error.message}`);
  process.exit(1);
}

process.exit(result.status ?? 1);
