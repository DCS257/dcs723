/**
 * Banco reproducible de TASK-016 (MOD-002) contra PostgreSQL real.
 *
 * Uso:
 *   DATABASE_URL=postgresql://... node --import tsx \
 *     apps/api/tests/performance/login-benchmarks.ts
 *
 * Requiere las migraciones aplicadas. No forma parte de la suite unitaria:
 * reporta p95/p99 del login interno, `/auth/session`, logout, rate limit,
 * búsqueda y consultas por login con CAPTCHA simulado.
 */
import { performance } from "node:perf_hooks";

import { Pool } from "pg";

import type { CaptchaVerifier } from "../../src/application/ports/captcha-verifier.js";
import type { Logger } from "../../src/application/ports/logger.js";
import { GetOrCreateAuthSession } from "../../src/application/use-cases/get-or-create-auth-session.js";
import { LoginUser } from "../../src/application/use-cases/login-user.js";
import { LogoutUser } from "../../src/application/use-cases/logout-user.js";
import { User } from "../../src/domain/aggregates/user.js";
import { PgLoginRateLimiter } from "../../src/infrastructure/persistence/pg-login-rate-limiter.js";
import { PgSessionRepository } from "../../src/infrastructure/persistence/pg-session-repository.js";
import { PgUserRepository } from "../../src/infrastructure/persistence/pg-user-repository.js";
import { NodeCsrfTokenGenerator } from "../../src/infrastructure/security/node-csrf-token-generator.js";
import { NodeSessionTokenGenerator } from "../../src/infrastructure/security/node-session-token-generator.js";
import { ScryptPasswordHasher } from "../../src/infrastructure/security/scrypt-password-hasher.js";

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
const EMAIL = "login-bench@example.com";
const PASSWORD = "Clave#2026";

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

  await pool.query(
    "TRUNCATE TABLE sessions, login_attempts, users RESTART IDENTITY CASCADE",
  );

  const clock = { now: () => new Date() };
  const userRepository = new PgUserRepository(countingPool);
  const sessionRepository = new PgSessionRepository(countingPool);
  const sessionTokenGenerator = new NodeSessionTokenGenerator();
  const csrfTokenGenerator = new NodeCsrfTokenGenerator();
  const passwordHasher = new ScryptPasswordHasher();
  const rateLimiter = new PgLoginRateLimiter({
    pool: countingPool,
    clock,
  });

  const passwordHash = await passwordHasher.hash(PASSWORD);
  const now = new Date();
  await userRepository.save(
    User.reconstitute({
      id: null,
      email: EMAIL,
      passwordHash,
      userType: "trader",
      status: "active",
      confirmationTokenHash: "a".repeat(64),
      confirmationTokenUsedAt: now,
      createdAt: now,
      updatedAt: now,
    }),
  );

  const captchaVerifier: CaptchaVerifier = {
    verify: async () => ({ isValid: true }),
  };

  const getOrCreateAuthSession = new GetOrCreateAuthSession({
    sessionRepository,
    userRepository,
    sessionTokenGenerator,
    csrfTokenGenerator,
    clock,
    logger: silentLogger,
  });

  const loginUser = new LoginUser({
    sessionRepository,
    userRepository,
    passwordHasher,
    captchaVerifier,
    sessionTokenGenerator,
    csrfTokenGenerator,
    rateLimiter,
    clock,
    logger: silentLogger,
  });

  const logoutUser = new LogoutUser({
    sessionRepository,
    sessionTokenGenerator,
    logger: silentLogger,
  });

  const loginTimes: number[] = [];
  const queriesPerLogin: number[] = [];
  const sessionTimes: number[] = [];
  const logoutTimes: number[] = [];

  for (let index = 0; index < ITERATIONS; index += 1) {
    const ipAddress = `198.51.100.${index + 1}`;
    // La sesión anónima de pre-autenticación se obtiene fuera del cómputo del
    // login (el frontend la pide antes con GET /api/v1/auth/session).
    const session = await getOrCreateAuthSession.execute({
      sessionToken: null,
      requestId: `bench-session-${index}`,
    });
    queryCount = 0;
    const startedAt = performance.now();

    const check = await rateLimiter.check({
      ipAddress,
      email: EMAIL,
    });
    if (check.isLimited) {
      throw new Error("El benchmark disparó el rate limit inesperadamente");
    }
    const login = await loginUser.execute({
      email: EMAIL,
      password: PASSWORD,
      captchaToken: "captcha-token",
      sessionToken: session.sessionToken,
      csrfToken: session.csrfToken,
      ipAddress,
      requestId: `bench-login-${index}`,
    });
    loginTimes.push(performance.now() - startedAt);
    queriesPerLogin.push(queryCount);

    const sessionStartedAt = performance.now();
    await getOrCreateAuthSession.execute({
      sessionToken: login.sessionToken,
      requestId: `bench-session-check-${index}`,
    });
    sessionTimes.push(performance.now() - sessionStartedAt);

    const logoutStartedAt = performance.now();
    await logoutUser.execute({
      sessionToken: login.sessionToken,
      csrfToken: login.csrfToken,
      ipAddress,
      requestId: `bench-logout-${index}`,
    });
    logoutTimes.push(performance.now() - logoutStartedAt);
  }

  const rateLimitTimes: number[] = [];
  for (let index = 0; index < 50; index += 1) {
    const startedAt = performance.now();
    await rateLimiter.check({
      ipAddress: `203.0.113.${(index % 250) + 1}`,
      email: `rate-login${index}@example.com`,
    });
    rateLimitTimes.push(performance.now() - startedAt);
  }

  const lookupTimes: number[] = [];
  for (let index = 0; index < 50; index += 1) {
    const startedAt = performance.now();
    await userRepository.findByEmail(EMAIL);
    lookupTimes.push(performance.now() - startedAt);
  }

  console.log(
    JSON.stringify(
      {
        iterations: ITERATIONS,
        login: {
          p95Ms: percentile(loginTimes, 95),
          p99Ms: percentile(loginTimes, 99),
          queriesMax: Math.max(...queriesPerLogin),
          queriesAvg:
            queriesPerLogin.reduce((sum, value) => sum + value, 0) /
            queriesPerLogin.length,
        },
        session: { p95Ms: percentile(sessionTimes, 95) },
        logout: { p95Ms: percentile(logoutTimes, 95) },
        rateLimit: { p95Ms: percentile(rateLimitTimes, 95) },
        busquedaPorCorreo: { p95Ms: percentile(lookupTimes, 95) },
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
