/**
 * Banco de pruebas reproducible de TASK-015 contra PostgreSQL real.
 *
 * Uso:
 *   DATABASE_URL=postgresql://... node --import tsx \
 *     apps/api/tests/performance/registration-benchmarks.ts
 *
 * Requiere las migraciones aplicadas. No forma parte de la suite unitaria:
 * reporta p95/p99 del alta y la confirmación, latencia de consultas y número
 * de consultas por alta con proveedores externos simulados.
 */
import { performance } from "node:perf_hooks";

import { Pool } from "pg";

import { ConfirmEmail } from "../../src/application/use-cases/confirm-email.js";
import { RegisterUser } from "../../src/application/use-cases/register-user.js";
import { PgRegistrationRateLimiter } from "../../src/infrastructure/persistence/pg-registration-rate-limiter.js";
import { PgUserRepository } from "../../src/infrastructure/persistence/pg-user-repository.js";
import { NodeConfirmationTokenGenerator } from "../../src/infrastructure/security/node-confirmation-token-generator.js";
import { ScryptPasswordHasher } from "../../src/infrastructure/security/scrypt-password-hasher.js";
import type { Logger } from "../../src/application/ports/logger.js";

const databaseUrl = process.env["DATABASE_URL"];
if (databaseUrl === undefined || databaseUrl.length === 0) {
  console.error("DATABASE_URL es obligatoria para el benchmark");
  process.exit(1);
}

const silentLogger: Logger = {
  debug: () => undefined,
  info: () => undefined,
  warn: () => undefined,
  error: () => undefined,
  child: () => silentLogger,
  flush: () => Promise.resolve(),
};

const percentile = (values: number[], p: number): number => {
  const sorted = [...values].sort((a, b) => a - b);
  const index = Math.min(
    sorted.length - 1,
    Math.max(0, Math.ceil((p / 100) * sorted.length) - 1),
  );
  return sorted[index] ?? 0;
};

const ITERATIONS = Number(process.env["BENCHMARK_ITERATIONS"] ?? 10);

const pool = new Pool({ connectionString: databaseUrl });

const run = async (): Promise<void> => {
  let queryCount = 0;
  const shouldCount = (sql: string): boolean =>
    !/^\s*(BEGIN|COMMIT|ROLLBACK)/i.test(sql);
  const record = (sql: string): void => {
    if (shouldCount(sql)) {
      queryCount += 1;
    }
  };

  const countingPool = {
    query: (sql: string, ...args: unknown[]) => {
      record(sql);
      return (pool.query as (...input: unknown[]) => unknown)(sql, ...args);
    },
    connect: async () => {
      const client = await pool.connect();
      return {
        query: (sql: string, ...args: unknown[]) => {
          record(sql);
          return (client.query as (...input: unknown[]) => unknown)(
            sql,
            ...args,
          );
        },
        release: (error?: Error | boolean) => client.release(error),
      };
    },
  } as unknown as Pool;

  await pool.query("TRUNCATE TABLE users, registration_attempts");

  const clock = { now: () => new Date() };
  const repository = new PgUserRepository(countingPool);
  const rateLimiter = new PgRegistrationRateLimiter({
    pool: countingPool,
    clock,
  });
  const tokenGenerator = new NodeConfirmationTokenGenerator();
  const passwordHasher = new ScryptPasswordHasher();

  const capturedEmails: { tokenUrl: string }[] = [];
  const registerUser = new RegisterUser({
    userRepository: repository,
    passwordHasher,
    captchaVerifier: { verify: async () => ({ isValid: true }) },
    emailSender: {
      sendConfirmationEmail: async (input) => {
        capturedEmails.push({ tokenUrl: input.confirmationUrl });
      },
    },
    confirmationTokenGenerator: tokenGenerator,
    clock,
    logger: silentLogger,
    appPublicUrl: "https://app.example.test",
  });

  const confirmEmail = new ConfirmEmail({
    userRepository: repository,
    confirmationTokenGenerator: tokenGenerator,
    clock,
    logger: silentLogger,
  });

  const registerTimes: number[] = [];
  const queriesPerRegistration: number[] = [];

  for (let index = 0; index < ITERATIONS; index += 1) {
    queryCount = 0;
    const startedAt = performance.now();
    await rateLimiter.consume({
      ipAddress: `198.51.100.${index + 1}`,
      email: `bench${index}@example.com`,
    });
    await registerUser.execute({
      email: `bench${index}@example.com`,
      password: "Clave#2026",
      passwordConfirmation: "Clave#2026",
      language: "es",
      captchaToken: "captcha-token",
      ipAddress: `198.51.100.${index + 1}`,
      requestId: `bench-${index}`,
    });
    registerTimes.push(performance.now() - startedAt);
    queriesPerRegistration.push(queryCount);
  }

  const confirmTimes: number[] = [];
  for (let index = 0; index < ITERATIONS; index += 1) {
    const email = capturedEmails[index];
    const token = email?.tokenUrl.split("token=")[1];
    if (token === undefined) {
      continue;
    }
    const startedAt = performance.now();
    await confirmEmail.execute({
      token: decodeURIComponent(token),
      requestId: `bench-confirm-${index}`,
    });
    confirmTimes.push(performance.now() - startedAt);
  }

  const rateLimitTimes: number[] = [];
  for (let index = 0; index < 50; index += 1) {
    const startedAt = performance.now();
    await rateLimiter.consume({
      ipAddress: `203.0.113.${(index % 250) + 1}`,
      email: `rate${index}@example.com`,
    });
    rateLimitTimes.push(performance.now() - startedAt);
  }

  const lookupTimes: number[] = [];
  for (let index = 0; index < 50; index += 1) {
    const startedAt = performance.now();
    await repository.findByEmail(`bench${index % ITERATIONS}@example.com`);
    lookupTimes.push(performance.now() - startedAt);
  }

  const hashStartedAt = performance.now();
  await passwordHasher.hash("Clave#2026");
  const hashMs = performance.now() - hashStartedAt;

  console.log(
    JSON.stringify(
      {
        iterations: ITERATIONS,
        alta: {
          p95Ms: percentile(registerTimes, 95),
          p99Ms: percentile(registerTimes, 99),
          queriesMax: Math.max(...queriesPerRegistration),
          queriesAvg:
            queriesPerRegistration.reduce((sum, value) => sum + value, 0) /
            queriesPerRegistration.length,
        },
        confirmacion: { p95Ms: percentile(confirmTimes, 95) },
        rateLimit: { p95Ms: percentile(rateLimitTimes, 95) },
        busquedaPorCorreo: { p95Ms: percentile(lookupTimes, 95) },
        scryptMs: hashMs,
      },
      null,
      2,
    ),
  );
};

void run()
  .catch((error: unknown) => {
    console.error(error instanceof Error ? error.stack : String(error));
    process.exitCode = 1;
  })
  .finally(async () => {
    await pool.end();
  });
