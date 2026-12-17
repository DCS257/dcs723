import { performance } from "node:perf_hooks";

import { Pool } from "pg";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import type { Logger } from "../../src/application/ports/logger.js";
import { ConfirmEmail } from "../../src/application/use-cases/confirm-email.js";
import { RegisterUser } from "../../src/application/use-cases/register-user.js";
import { PgRegistrationRateLimiter } from "../../src/infrastructure/persistence/pg-registration-rate-limiter.js";
import { PgUserRepository } from "../../src/infrastructure/persistence/pg-user-repository.js";
import { NodeConfirmationTokenGenerator } from "../../src/infrastructure/security/node-confirmation-token-generator.js";
import { ScryptPasswordHasher } from "../../src/infrastructure/security/scrypt-password-hasher.js";
import {
  PERF_TEST_DATABASE_URL,
  resetAndMigrate,
  truncateRegistrationTables,
} from "./support/integration-database.js";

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

const median = (values: number[]): number => {
  const sorted = [...values].sort((a, b) => a - b);
  const middle = Math.floor(sorted.length / 2);
  if (sorted.length % 2 === 0) {
    return ((sorted[middle - 1] ?? 0) + (sorted[middle] ?? 0)) / 2;
  }
  return sorted[middle] ?? 0;
};

const iterations = Number(process.env.BENCHMARK_ITERATIONS ?? 10);

describe("presupuestos de rendimiento con PostgreSQL real (TASK-015)", () => {
  const pool = new Pool({ connectionString: PERF_TEST_DATABASE_URL });

  beforeAll(async () => {
    await resetAndMigrate(PERF_TEST_DATABASE_URL);
    await truncateRegistrationTables(pool);
  });

  afterAll(async () => {
    await pool.end();
  });

  it("mide p95/p99 del alta, confirmación, rate limit, búsqueda y scrypt", async () => {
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
    for (let index = 0; index < iterations; index += 1) {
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
    for (let index = 0; index < iterations; index += 1) {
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
      await repository.findByEmail(`bench${index % iterations}@example.com`);
      lookupTimes.push(performance.now() - startedAt);
    }

    const scryptSamples: number[] = [];
    for (let index = 0; index < 3; index += 1) {
      const startedAt = performance.now();
      await passwordHasher.hash("Clave#2026");
      scryptSamples.push(performance.now() - startedAt);
    }

    const metrics = {
      iterations,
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
      scrypt: { medianMs: median(scryptSamples), samplesMs: scryptSamples },
    };
    console.log(JSON.stringify(metrics, null, 2));

    // Control determinista: no depende de la CPU ni del hardware del runner.
    expect(metrics.alta.queriesMax).toBeLessThanOrEqual(6);

    // Los presupuestos wall-clock se verifican en el entorno local de
    // referencia (P-1). El runner de CI sobre el NAS tiene CPU limitada y solo
    // mide y reporta; no bloquea por tiempos.
    if (process.env.CI !== "true") {
      expect(metrics.alta.p95Ms).toBeLessThanOrEqual(800);
      expect(metrics.alta.p99Ms).toBeLessThanOrEqual(1500);
      expect(metrics.confirmacion.p95Ms).toBeLessThanOrEqual(300);
      expect(metrics.rateLimit.p95Ms).toBeLessThanOrEqual(50);
      expect(metrics.busquedaPorCorreo.p95Ms).toBeLessThanOrEqual(20);
    }
  }, 120_000);
});
