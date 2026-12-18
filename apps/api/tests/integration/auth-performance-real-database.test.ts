import { performance } from "node:perf_hooks";

import {
  CSRF_HEADER_NAME,
  SESSION_COOKIE_NAME,
} from "@dcs723/contracts/registration-validation";
import { Pool } from "pg";
import request from "supertest";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { createApp } from "../../src/app.js";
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
import {
  PERF_TEST_DATABASE_URL,
  resetAndMigrate,
  truncateModuleTables,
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
const EMAIL = "login-perf@example.com";
const PASSWORD = "Clave#2026";

describe("presupuestos de rendimiento de login con PostgreSQL real (TASK-016)", () => {
  const pool = new Pool({ connectionString: PERF_TEST_DATABASE_URL });

  beforeAll(async () => {
    await resetAndMigrate(PERF_TEST_DATABASE_URL);
    await truncateModuleTables(pool);
  });

  afterAll(async () => {
    await pool.end();
  });

  it(
    "mide login interno, login extremo a extremo, session, logout, rate limit, búsquedas y consultas por login",
    async () => {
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
      const userRepository = new PgUserRepository(countingPool);
      const sessionRepository = new PgSessionRepository(countingPool);
      const sessionTokenGenerator = new NodeSessionTokenGenerator();
      const csrfTokenGenerator = new NodeCsrfTokenGenerator();
      const passwordHasher = new ScryptPasswordHasher();
      const rateLimiter = new PgLoginRateLimiter({
        pool: countingPool,
        clock,
      });

      const now = new Date();
      const passwordHash = await passwordHasher.hash(PASSWORD);
      const user = await userRepository.save(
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

      const immediateCaptcha: CaptchaVerifier = {
        verify: async () => ({ isValid: true }),
      };
      const delayedCaptcha: CaptchaVerifier = {
        verify: async () => {
          await new Promise((resolve) => setTimeout(resolve, 100));
          return { isValid: true };
        },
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
        captchaVerifier: immediateCaptcha,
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

      // Sesión autenticada persistente para medir búsqueda de sesión y
      // `/auth/session` sin crear una sesión nueva en cada muestra.
      const persistentAnonymous = await getOrCreateAuthSession.execute({
        sessionToken: null,
        requestId: "perf-persistent-anon",
      });
      const persistentLogin = await loginUser.execute({
        email: EMAIL,
        password: PASSWORD,
        captchaToken: "captcha-token",
        sessionToken: persistentAnonymous.sessionToken,
        csrfToken: persistentAnonymous.csrfToken,
        ipAddress: "198.51.100.250",
        requestId: "perf-persistent-login",
      });

      const loginTimes: number[] = [];
      const queriesPerLogin: number[] = [];
      const logoutTimes: number[] = [];
      for (let index = 0; index < iterations; index += 1) {
        const ipAddress = `198.51.100.${index + 1}`;
        const session = await getOrCreateAuthSession.execute({
          sessionToken: null,
          requestId: `perf-session-${index}`,
        });
        queryCount = 0;
        const startedAt = performance.now();
        const check = await rateLimiter.check({ ipAddress, email: EMAIL });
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
          requestId: `perf-login-${index}`,
        });
        loginTimes.push(performance.now() - startedAt);
        queriesPerLogin.push(queryCount);

        if (login.status !== "authenticated") {
          throw new Error("El login del benchmark no autenticó");
        }
        const logoutStartedAt = performance.now();
        await logoutUser.execute({
          sessionToken: login.sessionToken,
          csrfToken: login.csrfToken,
          ipAddress,
          requestId: `perf-logout-${index}`,
        });
        logoutTimes.push(performance.now() - logoutStartedAt);
      }

      // Login extremo a extremo por HTTP con CAPTCHA simulado (100 ms).
      const httpLoginUser = new LoginUser({
        sessionRepository,
        userRepository,
        passwordHasher,
        captchaVerifier: delayedCaptcha,
        sessionTokenGenerator,
        csrfTokenGenerator,
        rateLimiter,
        clock,
        logger: silentLogger,
      });
      const app = createApp({
        corsOrigin: "https://app.example.test",
        logger: silentLogger,
        nodeEnv: "test",
        trustProxy: "loopback",
        auth: {
          getOrCreateAuthSession,
          loginUser: httpLoginUser,
          logoutUser,
          rateLimiter,
          cookieOptions: { secure: true },
        },
      });
      const e2eLoginTimes: number[] = [];
      for (let index = 0; index < iterations; index += 1) {
        const ipAddress = `203.0.113.${index + 1}`;
        const sessionResponse = await request(app)
          .get("/api/v1/auth/session")
          .set("X-Forwarded-For", ipAddress);
        const rawCookie = sessionResponse.headers["set-cookie"];
        const cookieLine = Array.isArray(rawCookie)
          ? rawCookie.find((line) => line.startsWith(`${SESSION_COOKIE_NAME}=`))
          : String(rawCookie);
        const token =
          cookieLine === undefined
            ? ""
            : decodeURIComponent(
                cookieLine
                  .slice(SESSION_COOKIE_NAME.length + 1)
                  .split(";")[0] ?? "",
              );
        const startedAt = performance.now();
        const response = await request(app)
          .post("/api/v1/auth/login")
          .set("X-Forwarded-For", ipAddress)
          .set("Cookie", `${SESSION_COOKIE_NAME}=${token}`)
          .set(CSRF_HEADER_NAME, String(sessionResponse.body.csrfToken))
          .send({
            email: EMAIL,
            password: PASSWORD,
            captchaToken: "captcha-token",
          });
        e2eLoginTimes.push(performance.now() - startedAt);
        if (response.status !== 200) {
          throw new Error(
            `El login HTTP del benchmark devolvió ${response.status}`,
          );
        }
      }

      const sessionTimes: number[] = [];
      for (let index = 0; index < 50; index += 1) {
        const startedAt = performance.now();
        const result = await getOrCreateAuthSession.execute({
          sessionToken: persistentLogin.sessionToken,
          requestId: `perf-session-check-${index}`,
        });
        sessionTimes.push(performance.now() - startedAt);
        if (!result.authenticated) {
          throw new Error("La sesión persistente del benchmark no era válida");
        }
      }

      const rateCheckTimes: number[] = [];
      for (let index = 0; index < 25; index += 1) {
        const startedAt = performance.now();
        await rateLimiter.check({
          ipAddress: `192.0.2.${(index % 200) + 1}`,
          email: `rate-check-${index}@example.com`,
        });
        rateCheckTimes.push(performance.now() - startedAt);
      }
      const rateFailureTimes: number[] = [];
      for (let index = 0; index < 25; index += 1) {
        const startedAt = performance.now();
        await rateLimiter.recordFailure({
          ipAddress: `192.0.2.${(index % 200) + 50}`,
          email: `rate-fail-${index}@example.com`,
        });
        rateFailureTimes.push(performance.now() - startedAt);
      }

      const userLookupTimes: number[] = [];
      for (let index = 0; index < 50; index += 1) {
        const startedAt = performance.now();
        await userRepository.findByEmail(EMAIL);
        userLookupTimes.push(performance.now() - startedAt);
      }
      const sessionLookupTimes: number[] = [];
      const persistentHash = sessionTokenGenerator.hashToken(
        persistentLogin.sessionToken,
      );
      for (let index = 0; index < 50; index += 1) {
        const startedAt = performance.now();
        await sessionRepository.findByTokenHash(persistentHash);
        sessionLookupTimes.push(performance.now() - startedAt);
      }

      const scryptSamples: number[] = [];
      for (let index = 0; index < 3; index += 1) {
        const startedAt = performance.now();
        const matches = await passwordHasher.verify(PASSWORD, passwordHash);
        scryptSamples.push(performance.now() - startedAt);
        if (!matches) {
          throw new Error("La verificación scrypt del benchmark falló");
        }
      }

      const metrics = {
        iterations,
        loginInterno: {
          p95Ms: percentile(loginTimes, 95),
          p99Ms: percentile(loginTimes, 99),
          queriesMax: Math.max(...queriesPerLogin),
          queriesAvg:
            queriesPerLogin.reduce((sum, value) => sum + value, 0) /
            queriesPerLogin.length,
        },
        loginExtremoSimulado: {
          captchaSimuladoMs: 100,
          p95Ms: percentile(e2eLoginTimes, 95),
        },
        session: { p95Ms: percentile(sessionTimes, 95) },
        logout: { p95Ms: percentile(logoutTimes, 95) },
        rateLimit: {
          checkP95Ms: percentile(rateCheckTimes, 95),
          recordFailureP95Ms: percentile(rateFailureTimes, 95),
        },
        busqueda: {
          usuarioPorCorreoP95Ms: percentile(userLookupTimes, 95),
          sesionPorTokenHashP95Ms: percentile(sessionLookupTimes, 95),
        },
        scrypt: {
          medianMs: median(scryptSamples),
          samplesMs: scryptSamples,
          nota: "P-1 de MOD-001 (dcs, 2026-12-17): en el entorno local se acepta la medición observada (~346–424 ms/hash)",
        },
        userId: user.id,
      };
      console.log(JSON.stringify(metrics, null, 2));

      // Control determinista: sin N+1 y consultas por login dentro del límite.
      expect(metrics.loginInterno.queriesMax).toBeLessThanOrEqual(7);
      expect(metrics.loginInterno.queriesAvg).toBeLessThanOrEqual(7);

      // Presupuestos wall-clock verificados en el entorno local de referencia;
      // en CI sobre el NAS se miden y reportan sin bloquear por tiempos (mismo
      // criterio que MOD-001, P-1 en `docs/gobernanza.md` §B.2).
      if (process.env.CI !== "true") {
        expect(metrics.loginInterno.p95Ms).toBeLessThanOrEqual(800);
        expect(metrics.loginInterno.p99Ms).toBeLessThanOrEqual(1500);
        expect(metrics.loginExtremoSimulado.p95Ms).toBeLessThanOrEqual(2500);
        expect(metrics.session.p95Ms).toBeLessThanOrEqual(100);
        expect(metrics.logout.p95Ms).toBeLessThanOrEqual(100);
        expect(metrics.rateLimit.checkP95Ms).toBeLessThanOrEqual(50);
        expect(metrics.rateLimit.recordFailureP95Ms).toBeLessThanOrEqual(50);
        expect(metrics.busqueda.usuarioPorCorreoP95Ms).toBeLessThanOrEqual(20);
        expect(metrics.busqueda.sesionPorTokenHashP95Ms).toBeLessThanOrEqual(20);
      }
    },
    180_000,
  );
});
