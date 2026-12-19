import { execFileSync } from "node:child_process";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { Client, type Pool } from "pg";

/**
 * Bases de datos de integración (runbook/verificacion.md). Los valores por
 * defecto coinciden con los de `create-test-databases.ts`; en CI se sobrescriben
 * por variables de entorno masked.
 */
export const TEST_DATABASE_URL =
  process.env.TEST_DATABASE_URL ??
  "postgresql://dcs723_test:dcs723_test@localhost:5432/dcs723_test";
export const MIGRATE_TEST_DATABASE_URL =
  process.env.MIGRATE_TEST_DATABASE_URL ??
  "postgresql://dcs723_test:dcs723_test@localhost:5432/dcs723_migrate_test";
export const PERF_TEST_DATABASE_URL =
  process.env.PERF_TEST_DATABASE_URL ??
  "postgresql://dcs723_test:dcs723_test@localhost:5432/dcs723_perf_test";

const currentDirectory = path.dirname(fileURLToPath(import.meta.url));
const repositoryRoot = path.resolve(currentDirectory, "../../../../..");
const databasePackageDirectory = path.join(repositoryRoot, "packages", "database");

const migrationEnvironment = (databaseUrl: string): NodeJS.ProcessEnv => {
  const environment: NodeJS.ProcessEnv = {
    ...process.env,
    DATABASE_URL: databaseUrl,
  };
  delete environment.POSTGRES_IP;
  delete environment.POSTGRES_USER;
  delete environment.POSTGRES_PASSWORD;
  delete environment.POSTGRES_DB;
  return environment;
};

/**
 * Ejecuta las migraciones versionadas del repositorio contra una base real.
 * `direction` es `"up"` o `"down"` (un paso por invocación).
 */
export const runMigrations = (
  databaseUrl: string,
  direction: "up" | "down",
): void => {
  try {
    execFileSync(
      process.execPath,
      ["src/run-migrations.js", direction],
      {
        cwd: databasePackageDirectory,
        env: migrationEnvironment(databaseUrl),
        stdio: "pipe",
      },
    );
  } catch (error) {
    const details = error as {
      stdout?: Buffer | string;
      stderr?: Buffer | string;
    };
    const output = `${String(details.stdout ?? "")}\n${String(details.stderr ?? "")}`;
    throw new Error(
      `La migración (${direction}) falló contra ${databaseUrl}: ${output}`,
    );
  }
};

/** Deja la base vacía y sin esquema previo para que cada suite sea repetible. */
export const resetSchema = async (databaseUrl: string): Promise<void> => {
  const client = new Client({ connectionString: databaseUrl });
  await client.connect();
  try {
    await client.query("DROP SCHEMA IF EXISTS public CASCADE");
    await client.query("CREATE SCHEMA public");
  } finally {
    await client.end();
  }
};

/** Vacía el esquema y aplica todas las migraciones contra PostgreSQL real. */
export const resetAndMigrate = async (
  databaseUrl: string,
): Promise<void> => {
  await resetSchema(databaseUrl);
  runMigrations(databaseUrl, "up");
};

/**
 * Limpia las filas de todas las tablas de datos del proyecto entre pruebas.
 * `sessions` referencia `users` por clave foránea, por lo que el truncado
 * incluye todas las tablas del esquema y `CASCADE` para ser repetible.
 */
export const truncateModuleTables = async (pool: Pool): Promise<void> => {
  await pool.query(
    "TRUNCATE TABLE sessions, login_attempts, registration_attempts, users RESTART IDENTITY CASCADE",
  );
};

/** Alias histórico de `truncateModuleTables` usado por las pruebas de MOD-001. */
export const truncateRegistrationTables = truncateModuleTables;
