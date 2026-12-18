import { createHash, randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import http from "node:http";
import type { AddressInfo } from "node:net";
import path from "node:path";
import { fileURLToPath } from "node:url";

import {
  CSRF_HEADER_NAME,
  SESSION_COOKIE_MAX_AGE_SECONDS,
  SESSION_COOKIE_NAME,
} from "@dcs723/contracts/registration-validation";
import express, { type Request, type Response } from "express";
import { Pool } from "pg";
import request from "supertest";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";

import { createApp } from "../../src/app.js";
import type { Clock } from "../../src/application/ports/clock.js";
import type { CaptchaVerifier } from "../../src/application/ports/captcha-verifier.js";
import type { PasswordHasher } from "../../src/application/ports/password-hasher.js";
import { GetOrCreateAuthSession } from "../../src/application/use-cases/get-or-create-auth-session.js";
import { LoginUser } from "../../src/application/use-cases/login-user.js";
import { LogoutUser } from "../../src/application/use-cases/logout-user.js";
import { User } from "../../src/domain/aggregates/user.js";
import { Session } from "../../src/domain/aggregates/session.js";
import { GoogleRecaptchaVerifier } from "../../src/infrastructure/captcha/google-recaptcha-verifier.js";
import { PgLoginRateLimiter } from "../../src/infrastructure/persistence/pg-login-rate-limiter.js";
import { PgSessionRepository } from "../../src/infrastructure/persistence/pg-session-repository.js";
import { PgUserRepository } from "../../src/infrastructure/persistence/pg-user-repository.js";
import { NodeCsrfTokenGenerator } from "../../src/infrastructure/security/node-csrf-token-generator.js";
import { NodeSessionTokenGenerator } from "../../src/infrastructure/security/node-session-token-generator.js";
import { ScryptPasswordHasher } from "../../src/infrastructure/security/scrypt-password-hasher.js";
import { createRequireCsrf, createRequireSession } from "../../src/interfaces/http/express/middlewares/auth-middlewares.js";
import { createErrorHandler } from "../../src/interfaces/http/express/middlewares/error-handler.js";
import { notFound } from "../../src/interfaces/http/express/middlewares/not-found.js";
import { createRequestLogger } from "../../src/interfaces/http/express/middlewares/request-logger.js";
import { createCapturingLogger } from "../doubles/capturing-logger.js";
import { createSilentLogger } from "../doubles/silent-logger.js";
import {
  TEST_DATABASE_URL,
  resetAndMigrate,
  truncateModuleTables,
} from "./support/integration-database.js";

const BASE_TIME = new Date("2026-12-18T10:00:00.000Z");
const PASSWORD = "Clave#2026";
const GENERIC_LOGIN_FAILED = {
  error: {
    code: "LOGIN_FAILED",
    message: "No se pudo iniciar sesión",
    details: [],
  },
};

/**
 * Hasher scrypt real (mismo formato y algoritmo que producción) con coste bajo
 * para que la suite de flujo sea rápida. CA-15 usa `ScryptPasswordHasher` con
 * los parámetros por defecto de ADR-0006.
 */
const createFastHasher = (): PasswordHasher =>
  new ScryptPasswordHasher({ N: 1024, r: 8, p: 1, keyLength: 32 });

const createUser = async (
  pool: Pool,
  input: {
    email: string;
    status: "pending" | "active";
    password: string;
    passwordHasher?: PasswordHasher;
  },
): Promise<User> => {
  const hasher = input.passwordHasher ?? createFastHasher();
  const passwordHash = await hasher.hash(input.password);
  const now = new Date();
  const user = User.reconstitute({
    id: null,
    email: input.email,
    passwordHash,
    userType: "trader",
    status: input.status,
    confirmationTokenHash: createHash("sha256")
      .update(`${input.email}:${randomUUID()}`)
      .digest("hex"),
    confirmationTokenUsedAt: input.status === "active" ? now : null,
    createdAt: now,
    updatedAt: now,
  });
  return new PgUserRepository(pool).save(user);
};

interface HarnessOptions {
  passwordHasher?: PasswordHasher;
  captchaVerifier?: CaptchaVerifier;
  logger?: ReturnType<typeof createSilentLogger>;
  now?: Date;
  nodeEnv?: "development" | "test" | "staging" | "production";
  trustProxy?: boolean | number | string;
}

const createHarness = (pool: Pool, options: HarnessOptions = {}) => {
  let currentTime = (options.now ?? BASE_TIME).getTime();
  const clock: Clock = { now: () => new Date(currentTime) };
  const logger = options.logger ?? createSilentLogger();
  const userRepository = new PgUserRepository(pool);
  const sessionRepository = new PgSessionRepository(pool);
  const sessionTokenGenerator = new NodeSessionTokenGenerator();
  const csrfTokenGenerator = new NodeCsrfTokenGenerator();
  const passwordHasher = options.passwordHasher ?? createFastHasher();
  const captchaVerifier: CaptchaVerifier = options.captchaVerifier ?? {
    verify: async (input) =>
      input.token === "captcha-invalido"
        ? { isValid: false, errorCodes: ["invalid-input-response"] }
        : { isValid: true },
  };
  const rateLimiter = new PgLoginRateLimiter({ pool, clock });
  const getOrCreateAuthSession = new GetOrCreateAuthSession({
    sessionRepository,
    userRepository,
    sessionTokenGenerator,
    csrfTokenGenerator,
    clock,
    logger,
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
    logger,
  });
  const logoutUser = new LogoutUser({
    sessionRepository,
    sessionTokenGenerator,
    logger,
  });
  const cookieOptions = { secure: true };
  const app = createApp({
    corsOrigin: "https://app.example.test",
    logger,
    nodeEnv: options.nodeEnv ?? "test",
    trustProxy: options.trustProxy ?? "loopback",
    auth: {
      getOrCreateAuthSession,
      loginUser,
      logoutUser,
      rateLimiter,
      cookieOptions,
    },
  });
  return {
    app,
    logger,
    pool,
    userRepository,
    sessionRepository,
    sessionTokenGenerator,
    rateLimiter,
    setNow: (date: Date): void => {
      currentTime = date.getTime();
    },
  };
};

type Harness = ReturnType<typeof createHarness>;

const setCookies = (response: request.Response): string[] => {
  const raw = response.headers["set-cookie"];
  if (raw === undefined) {
    return [];
  }
  return Array.isArray(raw) ? raw : [String(raw)];
};

const sessionCookieFromResponse = (
  response: request.Response,
): { token: string; raw: string } | null => {
  const line = setCookies(response).find((cookie) =>
    cookie.startsWith(`${SESSION_COOKIE_NAME}=`),
  );
  if (line === undefined) {
    return null;
  }
  const rawValue = line.slice(SESSION_COOKIE_NAME.length + 1).split(";")[0] ?? "";
  return { token: decodeURIComponent(rawValue), raw: line };
};

const expectPersistentSessionCookie = (line: string): void => {
  expect(line).toContain(`${SESSION_COOKIE_NAME}=`);
  expect(line).toContain("Path=/");
  expect(line).toContain(`Max-Age=${SESSION_COOKIE_MAX_AGE_SECONDS}`);
  expect(line).toContain("Secure");
  expect(line).toContain("HttpOnly");
  expect(line).toContain("SameSite=Lax");
  const expiresMatch = /Expires=([^;]+)/.exec(line);
  expect(expiresMatch?.[1]).toBeDefined();
  const expiresAt = new Date(expiresMatch?.[1] ?? "").getTime();
  const expected = Date.now() + SESSION_COOKIE_MAX_AGE_SECONDS * 1000;
  expect(Math.abs(expiresAt - expected)).toBeLessThan(60_000);
};

const cookieHeader = (token: string): string =>
  `${SESSION_COOKIE_NAME}=${encodeURIComponent(token)}`;

const bootstrap = async (
  harness: Harness,
  ipAddress: string,
): Promise<{ token: string; csrfToken: string; response: request.Response }> => {
  const response = await request(harness.app)
    .get("/api/v1/auth/session")
    .set("X-Forwarded-For", ipAddress);
  expect(response.status).toBe(200);
  const cookie = sessionCookieFromResponse(response);
  if (cookie === null) {
    throw new Error("GET /auth/session no emitió la cookie de sesión");
  }
  return {
    token: cookie.token,
    csrfToken: String(response.body.csrfToken),
    response,
  };
};

const postLogin = (
  harness: Harness,
  input: {
    body: unknown;
    cookieToken?: string;
    csrfToken?: string;
    ipAddress: string;
    requestId?: string;
  },
) => {
  let req = request(harness.app)
    .post("/api/v1/auth/login")
    .set("X-Forwarded-For", input.ipAddress);
  if (input.cookieToken !== undefined) {
    req = req.set("Cookie", cookieHeader(input.cookieToken));
  }
  if (input.csrfToken !== undefined) {
    req = req.set(CSRF_HEADER_NAME, input.csrfToken);
  }
  if (input.requestId !== undefined) {
    req = req.set("X-Request-Id", input.requestId);
  }
  return req.send(input.body as object);
};

const loginWithFreshSession = async (
  harness: Harness,
  input: {
    email: string;
    password: string;
    captchaToken?: string;
    ipAddress: string;
    requestId?: string;
    overrides?: Record<string, unknown>;
  },
) => {
  const session = await bootstrap(harness, input.ipAddress);
  const response = await postLogin(harness, {
    body: {
      email: input.email,
      password: input.password,
      captchaToken: input.captchaToken ?? "captcha-valido",
      ...input.overrides,
    },
    cookieToken: session.token,
    csrfToken: session.csrfToken,
    ipAddress: input.ipAddress,
    ...(input.requestId === undefined ? {} : { requestId: input.requestId }),
  });
  return { session, response };
};

const countRows = async (
  pool: Pool,
  table: "users" | "sessions" | "login_attempts",
): Promise<number> => {
  const result = await pool.query<{ count: number }>(
    `SELECT COUNT(*)::int AS count FROM ${table}`,
  );
  return result.rows[0]?.count ?? 0;
};

const sha256 = (value: string): string =>
  createHash("sha256").update(value, "utf8").digest("hex");

describe("flujo de login contra PostgreSQL real y HTTP (SPEC-002)", () => {
  const pool = new Pool({ connectionString: TEST_DATABASE_URL });

  beforeAll(async () => {
    await resetAndMigrate(TEST_DATABASE_URL);
  });

  beforeEach(async () => {
    await truncateModuleTables(pool);
  });

  afterAll(async () => {
    await pool.end();
  });

  it("CA-1 y CA-10: credenciales válidas crean sesión autenticada con identificador regenerado y cookie persistente", async () => {
    await createUser(pool, {
      email: "usuario@example.com",
      status: "active",
      password: PASSWORD,
    });
    const harness = createHarness(pool);
    const anonymous = await bootstrap(harness, "192.0.2.10");
    expectPersistentSessionCookie(setCookies(anonymous.response)[0] ?? "");

    const response = await postLogin(harness, {
      body: {
        email: "usuario@example.com",
        password: PASSWORD,
        captchaToken: "captcha-valido",
      },
      cookieToken: anonymous.token,
      csrfToken: anonymous.csrfToken,
      ipAddress: "192.0.2.10",
    });

    expect(response.status).toBe(200);
    expect(response.body).toEqual({
      status: "authenticated",
      csrfToken: expect.any(String),
    });
    const newCsrfToken = String(response.body.csrfToken);
    expect(newCsrfToken).toHaveLength(43);
    expect(newCsrfToken).not.toBe(anonymous.csrfToken);
    expect(response.headers["cache-control"]).toBe("no-store");

    const authenticatedCookie = sessionCookieFromResponse(response);
    expect(authenticatedCookie).not.toBeNull();
    expect(authenticatedCookie?.token).not.toBe(anonymous.token);
    expect(authenticatedCookie?.token).toHaveLength(43);
    expectPersistentSessionCookie(authenticatedCookie?.raw ?? "");

    // La sesión anónima previa se borró y queda una sola autenticada.
    const sessions = await pool.query<{
      token_hash: string;
      user_id: string;
      authenticated_at: Date;
      csrf_token: string;
    }>("SELECT token_hash, user_id, authenticated_at, csrf_token FROM sessions");
    expect(sessions.rows).toHaveLength(1);
    expect(sessions.rows[0]?.token_hash).toBe(sha256(authenticatedCookie?.token ?? ""));
    expect(sessions.rows[0]?.token_hash).not.toBe(sha256(anonymous.token));
    expect(sessions.rows[0]?.user_id).toBe(
      (
        await pool.query<{ id: string }>(
          "SELECT id FROM users WHERE email = $1",
          ["usuario@example.com"],
        )
      ).rows[0]?.id,
    );
    expect(sessions.rows[0]?.authenticated_at).toBeInstanceOf(Date);
    expect(sessions.rows[0]?.csrf_token).toBe(newCsrfToken);
    expect(await countRows(pool, "login_attempts")).toBe(0);

    // La sesión nueva resuelve como autenticada; la anónima anterior ya no.
    const check = await request(harness.app)
      .get("/api/v1/auth/session")
      .set("Cookie", cookieHeader(authenticatedCookie?.token ?? ""));
    expect(check.status).toBe(200);
    expect(check.body).toEqual({
      authenticated: true,
      csrfToken: newCsrfToken,
    });
    expect(check.headers["set-cookie"]).toBeUndefined();

    const old = await request(harness.app)
      .get("/api/v1/auth/session")
      .set("Cookie", cookieHeader(anonymous.token));
    expect(old.status).toBe(200);
    expect(old.body.authenticated).toBe(false);
    expect(old.body.csrfToken).not.toBe(anonymous.csrfToken);
  });

  it("CA-2, CA-3, CA-4 y CA-19: mismo 401 LOGIN_FAILED genérico para contraseña incorrecta, correo inexistente, cuenta pendiente y campos ausentes", async () => {
    await createUser(pool, {
      email: "activo@example.com",
      status: "active",
      password: PASSWORD,
    });
    await createUser(pool, {
      email: "pendiente@example.com",
      status: "pending",
      password: PASSWORD,
    });
    const harness = createHarness(pool);

    const wrongPassword = await loginWithFreshSession(harness, {
      email: "activo@example.com",
      password: "Otra#Clave1",
      ipAddress: "192.0.2.20",
    });
    expect(wrongPassword.response.status).toBe(401);
    expect(wrongPassword.response.body).toEqual(GENERIC_LOGIN_FAILED);
    expect(wrongPassword.response.headers["set-cookie"]).toBeUndefined();

    const missingEmail = await loginWithFreshSession(harness, {
      email: "",
      password: PASSWORD,
      ipAddress: "192.0.2.21",
    });
    expect(missingEmail.response.status).toBe(401);
    expect(missingEmail.response.body).toEqual(GENERIC_LOGIN_FAILED);

    const exhausted = await loginWithFreshSession(harness, {
      email: "inexistente@example.com",
      password: PASSWORD,
      ipAddress: "192.0.2.22",
    });
    expect(exhausted.response.status).toBe(401);
    expect(exhausted.response.body).toEqual(GENERIC_LOGIN_FAILED);
    expect(exhausted.response.headers["set-cookie"]).toBeUndefined();

    const pending = await loginWithFreshSession(harness, {
      email: "pendiente@example.com",
      password: PASSWORD,
      ipAddress: "192.0.2.23",
    });
    expect(pending.response.status).toBe(401);
    expect(pending.response.body).toEqual(wrongPassword.response.body);
    expect(pending.response.headers["set-cookie"]).toBeUndefined();

    const emptyPassword = await loginWithFreshSession(harness, {
      email: "activo@example.com",
      password: "",
      ipAddress: "192.0.2.24",
    });
    expect(emptyPassword.response.status).toBe(401);
    expect(emptyPassword.response.body).toEqual(GENERIC_LOGIN_FAILED);

    const missingPassword = await loginWithFreshSession(harness, {
      email: "activo@example.com",
      password: PASSWORD,
      overrides: { password: undefined },
      ipAddress: "192.0.2.25",
    });
    expect(missingPassword.response.status).toBe(401);
    expect(missingPassword.response.body).toEqual(GENERIC_LOGIN_FAILED);

    const sessions = await pool.query<{ user_id: string | null }>(
      "SELECT user_id FROM sessions",
    );
    expect(sessions.rows.every((row) => row.user_id === null)).toBe(true);

    // Los fallos quedaron registrados como intentos (uno por petición).
    expect(await countRows(pool, "login_attempts")).toBeGreaterThanOrEqual(6);
  });

  it("CA-5: la comparación del correo es literal, sensible a mayúsculas y sin recortar espacios", async () => {
    await createUser(pool, {
      email: "usuario@example.com",
      status: "active",
      password: PASSWORD,
    });
    const harness = createHarness(pool);

    const upper = await loginWithFreshSession(harness, {
      email: "Usuario@example.com",
      password: PASSWORD,
      ipAddress: "192.0.2.30",
    });
    expect(upper.response.status).toBe(401);
    expect(upper.response.body).toEqual(GENERIC_LOGIN_FAILED);

    const spaces = await loginWithFreshSession(harness, {
      email: " usuario@example.com ",
      password: PASSWORD,
      ipAddress: "192.0.2.31",
    });
    expect(spaces.response.status).toBe(401);
    expect(spaces.response.body).toEqual(GENERIC_LOGIN_FAILED);

    const exact = await loginWithFreshSession(harness, {
      email: "usuario@example.com",
      password: PASSWORD,
      ipAddress: "192.0.2.32",
    });
    expect(exact.response.status).toBe(200);
    expect(exact.response.body.status).toBe("authenticated");

    const attempts = await pool.query<{ email: string | null }>(
      "SELECT email FROM login_attempts ORDER BY created_at",
    );
    expect(attempts.rows.map((row) => row.email)).toEqual(
      expect.arrayContaining(["Usuario@example.com", " usuario@example.com "]),
    );
  });

  it("CA-6: verifica el CAPTCHA en servidor contra Google reCAPTCHA y rechaza ausente, inválido, expirado o proveedor caído", async () => {
    await createUser(pool, {
      email: "captcha@example.com",
      status: "active",
      password: PASSWORD,
    });
    const tokens = new Map<string, { success: boolean; errorCodes?: string[] }>([
      ["captcha-valido", { success: true }],
      ["captcha-invalido", { success: false, errorCodes: ["invalid-input-response"] }],
      ["captcha-expirado", { success: false, errorCodes: ["timeout-or-duplicate"] }],
    ]);
    const server = http.createServer((req, res) => {
      let body = "";
      req.setEncoding("utf8");
      req.on("data", (chunk: string) => {
        body += chunk;
      });
      req.on("end", () => {
        const responseToken = new URLSearchParams(body).get("response") ?? "";
        if (responseToken === "captcha-proveedor-caido") {
          res.writeHead(503, { "Content-Type": "application/json" });
          res.end("{}");
          return;
        }
        const outcome = tokens.get(responseToken) ?? {
          success: false,
          errorCodes: ["invalid-input-response"],
        };
        res.writeHead(200, { "Content-Type": "application/json" });
        res.end(
          JSON.stringify({
            success: outcome.success,
            "error-codes": outcome.errorCodes ?? [],
          }),
        );
      });
    });
    await new Promise<void>((resolve) => {
      server.listen(0, "127.0.0.1", () => resolve());
    });
    const address = server.address() as AddressInfo;
    const verifyUrl = `http://127.0.0.1:${address.port}/siteverify`;
    const harness = createHarness(pool, {
      captchaVerifier: new GoogleRecaptchaVerifier({
        secretKey: "secreto-no-log",
        verifyUrl,
        timeoutMs: 1000,
      }),
    });

    try {
      const missing = await loginWithFreshSession(harness, {
        email: "captcha@example.com",
        password: PASSWORD,
        captchaToken: "",
        ipAddress: "192.0.2.40",
      });
      expect(missing.response.status).toBe(401);
      expect(missing.response.body).toEqual(GENERIC_LOGIN_FAILED);

      const invalid = await loginWithFreshSession(harness, {
        email: "captcha@example.com",
        password: PASSWORD,
        captchaToken: "captcha-invalido",
        ipAddress: "192.0.2.41",
      });
      expect(invalid.response.status).toBe(401);
      expect(invalid.response.body).toEqual(GENERIC_LOGIN_FAILED);

      const expired = await loginWithFreshSession(harness, {
        email: "captcha@example.com",
        password: PASSWORD,
        captchaToken: "captcha-expirado",
        ipAddress: "192.0.2.42",
      });
      expect(expired.response.status).toBe(401);
      expect(expired.response.body).toEqual(GENERIC_LOGIN_FAILED);

      const attemptsBeforeDown = await countRows(pool, "login_attempts");
      const down = await loginWithFreshSession(harness, {
        email: "captcha@example.com",
        password: PASSWORD,
        captchaToken: "captcha-proveedor-caido",
        ipAddress: "192.0.2.43",
      });
      expect(down.response.status).toBe(503);
      expect(down.response.body).toEqual({
        error: {
          code: "CAPTCHA_UNAVAILABLE",
          message: "No se pudo verificar el CAPTCHA. Inténtalo de nuevo",
          details: [],
        },
      });
      expect(down.response.headers["set-cookie"]).toBeUndefined();
      // El proveedor caído no consume intento de rate limit.
      expect(await countRows(pool, "login_attempts")).toBe(attemptsBeforeDown);

      const accepted = await loginWithFreshSession(harness, {
        email: "captcha@example.com",
        password: PASSWORD,
        captchaToken: "captcha-valido",
        ipAddress: "192.0.2.44",
      });
      expect(accepted.response.status).toBe(200);
      expect(accepted.response.body.status).toBe("authenticated");
    } finally {
      await new Promise<void>((resolve) => {
        server.closeAllConnections?.();
        server.close(() => resolve());
      });
    }
  });

  it("CA-7: 5 fallos en 15 min limitan por IP y por correo de forma independiente, sin reinicio por éxito ni bloqueo permanente", async () => {
    await createUser(pool, {
      email: "rl@example.com",
      status: "active",
      password: PASSWORD,
    });
    await createUser(pool, {
      email: "otro@example.com",
      status: "active",
      password: PASSWORD,
    });
    const harness = createHarness(pool, { now: BASE_TIME });

    // Dimensión correo: 5 fallos desde 5 IP distintas.
    for (let index = 0; index < 5; index += 1) {
      const failed = await loginWithFreshSession(harness, {
        email: "rl@example.com",
        password: "Incorrecta#1",
        ipAddress: `192.0.2.${50 + index}`,
      });
      expect(failed.response.status, `fallo ${index + 1}`).toBe(401);
      expect(failed.response.body).toEqual(GENERIC_LOGIN_FAILED);
    }
    const blockedByEmail = await loginWithFreshSession(harness, {
      email: "rl@example.com",
      password: PASSWORD,
      ipAddress: "192.0.2.60",
    });
    expect(blockedByEmail.response.status).toBe(429);
    expect(blockedByEmail.response.body).toEqual({
      error: {
        code: "RATE_LIMIT_EXCEEDED",
        message: "Demasiados intentos. Inténtalo de nuevo más tarde",
        details: [],
      },
    });
    expect(Number(blockedByEmail.response.headers["retry-after"])).toBeGreaterThan(0);

    // El bloqueo por correo no altera otra cuenta desde otra IP.
    const otherEmail = await loginWithFreshSession(harness, {
      email: "otro@example.com",
      password: PASSWORD,
      ipAddress: "192.0.2.61",
    });
    expect(otherEmail.response.status).toBe(200);

    // Dimensión IP: 5 fallos con correos distintos desde la misma IP.
    for (let index = 0; index < 5; index += 1) {
      const failed = await loginWithFreshSession(harness, {
        email: `ip-${index}@example.com`,
        password: "Incorrecta#1",
        ipAddress: "198.51.100.10",
      });
      expect(failed.response.status).toBe(401);
    }
    const blockedByIp = await loginWithFreshSession(harness, {
      email: "otro@example.com",
      password: PASSWORD,
      ipAddress: "198.51.100.10",
    });
    expect(blockedByIp.response.status).toBe(429);
    expect(blockedByIp.response.body.error.code).toBe("RATE_LIMIT_EXCEEDED");

    // Solo cuentan los fallos: un éxito no reinicia el contador ni bloquea.
    const freshIp = "203.0.113.10";
    for (let index = 0; index < 2; index += 1) {
      const failed = await loginWithFreshSession(harness, {
        email: "otro@example.com",
        password: "Incorrecta#1",
        ipAddress: freshIp,
      });
      expect(failed.response.status).toBe(401);
    }
    const success = await loginWithFreshSession(harness, {
      email: "otro@example.com",
      password: PASSWORD,
      ipAddress: freshIp,
    });
    expect(success.response.status).toBe(200);
    // Tras el éxito siguen contando los 2 fallos previos.
    for (let index = 0; index < 3; index += 1) {
      const failed = await loginWithFreshSession(harness, {
        email: "otro@example.com",
        password: "Incorrecta#1",
        ipAddress: freshIp,
      });
      expect(failed.response.status, `fallo tras éxito ${index + 3}`).toBe(401);
    }
    const blockedAfterSuccess = await loginWithFreshSession(harness, {
      email: "otro@example.com",
      password: PASSWORD,
      ipAddress: freshIp,
    });
    expect(blockedAfterSuccess.response.status).toBe(429);

    // Pasada la ventana de 15 minutos se permite de nuevo (sin bloqueo permanente).
    harness.setNow(new Date(BASE_TIME.getTime() + 15 * 60 * 1000 + 1000));
    const allowedAgain = await loginWithFreshSession(harness, {
      email: "rl@example.com",
      password: PASSWORD,
      ipAddress: "192.0.2.70",
    });
    expect(allowedAgain.response.status).toBe(200);
    expect(allowedAgain.response.body.status).toBe("authenticated");
  });

  it("CA-8: la sesión no caduca por tiempo ni por inactividad y la cookie es persistente", async () => {
    await createUser(pool, {
      email: "larga@example.com",
      status: "active",
      password: PASSWORD,
    });
    const harness = createHarness(pool, { now: BASE_TIME });
    const login = await loginWithFreshSession(harness, {
      email: "larga@example.com",
      password: PASSWORD,
      ipAddress: "192.0.2.80",
    });
    expect(login.response.status).toBe(200);
    const cookie = sessionCookieFromResponse(login.response);
    if (cookie === null) {
      throw new Error("El login no emitió cookie de sesión");
    }
    expectPersistentSessionCookie(cookie.raw);
    expect(cookie.raw).not.toContain("Max-Age=0");

    // Simula una sesión autenticada hace años (sin caducidad de servidor).
    await pool.query(
      "UPDATE sessions SET created_at = $1, authenticated_at = $1",
      [new Date("2020-01-01T00:00:00.000Z")],
    );
    harness.setNow(new Date("2026-12-18T12:00:00.000Z"));

    const check = await request(harness.app)
      .get("/api/v1/auth/session")
      .set("Cookie", cookieHeader(cookie.token));
    expect(check.status).toBe(200);
    expect(check.body.authenticated).toBe(true);
    expect(check.body.csrfToken).toBe(login.response.body.csrfToken);
  });

  it("CA-9: logout invalida solo la sesión actual, limpia la cookie y permite reutilizar la otra sesión del usuario", async () => {
    const user = await createUser(pool, {
      email: "cierre@example.com",
      status: "active",
      password: PASSWORD,
    });
    const harness = createHarness(pool);

    const first = await loginWithFreshSession(harness, {
      email: "cierre@example.com",
      password: PASSWORD,
      ipAddress: "192.0.2.90",
    });
    expect(first.response.status).toBe(200);
    const firstCookie = sessionCookieFromResponse(first.response);
    const second = await loginWithFreshSession(harness, {
      email: "cierre@example.com",
      password: PASSWORD,
      ipAddress: "192.0.2.91",
    });
    expect(second.response.status).toBe(200);
    const secondCookie = sessionCookieFromResponse(second.response);
    if (firstCookie === null || secondCookie === null) {
      throw new Error("No se obtuvieron las cookies de las dos sesiones");
    }
    expect(firstCookie.token).not.toBe(secondCookie.token);
    expect(await countRows(pool, "sessions")).toBe(2);

    const logout = await request(harness.app)
      .post("/api/v1/auth/logout")
      .set("Cookie", cookieHeader(firstCookie.token))
      .set(CSRF_HEADER_NAME, String(first.response.body.csrfToken));
    expect(logout.status).toBe(204);
    expect(logout.headers["cache-control"]).toBe("no-store");
    const clearCookie = String(logout.headers["set-cookie"]);
    expect(clearCookie).toContain(`${SESSION_COOKIE_NAME}=;`);
    expect(clearCookie).toContain("Max-Age=0");
    expect(clearCookie).toContain("Secure");
    expect(clearCookie).toContain("HttpOnly");
    expect(clearCookie).toContain("SameSite=Lax");

    expect(await countRows(pool, "sessions")).toBe(1);
    const remaining = await pool.query<{ user_id: string }>(
      "SELECT user_id FROM sessions",
    );
    expect(remaining.rows[0]?.user_id).toBe(user.id);

    // Logout idempotente con una cookie cuyo token ya no existe.
    const idempotent = await request(harness.app)
      .post("/api/v1/auth/logout")
      .set("Cookie", cookieHeader(firstCookie.token));
    expect(idempotent.status).toBe(204);
    expect(await countRows(pool, "sessions")).toBe(1);

    // Reutilizar la cookie anterior no concede acceso: se trata como ausente y
    // se crea una sesión anónima nueva.
    const reused = await request(harness.app)
      .get("/api/v1/auth/session")
      .set("Cookie", cookieHeader(firstCookie.token));
    expect(reused.status).toBe(200);
    expect(reused.body.authenticated).toBe(false);
    expect(await countRows(pool, "sessions")).toBe(2);
    const authenticatedRows = await pool.query<{ count: number }>(
      "SELECT COUNT(*)::int AS count FROM sessions WHERE user_id IS NOT NULL",
    );
    expect(authenticatedRows.rows[0]?.count).toBe(1);

    // La otra sesión del mismo usuario sigue siendo válida.
    const otherSession = await request(harness.app)
      .get("/api/v1/auth/session")
      .set("Cookie", cookieHeader(secondCookie.token));
    expect(otherSession.status).toBe(200);
    expect(otherSession.body.authenticated).toBe(true);

    // Logout sin CSRF válido no cierra la sesión autenticada.
    const missingCsrf = await request(harness.app)
      .post("/api/v1/auth/logout")
      .set("Cookie", cookieHeader(secondCookie.token));
    expect(missingCsrf.status).toBe(403);
    expect(missingCsrf.body.error.code).toBe("CSRF_INVALID");
    expect(await countRows(pool, "sessions")).toBe(2);

    const wrongCsrf = await request(harness.app)
      .post("/api/v1/auth/logout")
      .set("Cookie", cookieHeader(secondCookie.token))
      .set(CSRF_HEADER_NAME, "Z".repeat(43));
    expect(wrongCsrf.status).toBe(403);
    expect(await countRows(pool, "sessions")).toBe(2);
  });

  it("CA-11: el login exige cookie y token CSRF válidos antes de autenticar y no consume intento al rechazar", async () => {
    await createUser(pool, {
      email: "csrf@example.com",
      status: "active",
      password: PASSWORD,
    });
    const harness = createHarness(pool);
    const body = {
      email: "csrf@example.com",
      password: PASSWORD,
      captchaToken: "captcha-valido",
    };

    const noCookie = await request(harness.app)
      .post("/api/v1/auth/login")
      .set("X-Forwarded-For", "192.0.2.100")
      .set(CSRF_HEADER_NAME, "C".repeat(43))
      .send(body);
    expect(noCookie.status).toBe(403);
    expect(noCookie.body).toEqual({
      error: {
        code: "CSRF_INVALID",
        message: "La petición no es válida",
        details: [],
      },
    });
    expect(noCookie.headers["set-cookie"]).toBeUndefined();

    const session = await bootstrap(harness, "192.0.2.101");
    const missingHeader = await postLogin(harness, {
      body,
      cookieToken: session.token,
      ipAddress: "192.0.2.101",
    });
    expect(missingHeader.status).toBe(403);
    expect(missingHeader.body.error.code).toBe("CSRF_INVALID");

    const wrongHeader = await postLogin(harness, {
      body,
      cookieToken: session.token,
      csrfToken: "Z".repeat(43),
      ipAddress: "192.0.2.102",
    });
    expect(wrongHeader.status).toBe(403);
    expect(wrongHeader.body.error.code).toBe("CSRF_INVALID");

    // Un CSRF rechazado no consume intento de login.
    expect(await countRows(pool, "login_attempts")).toBe(0);
    expect(await countRows(pool, "sessions")).toBe(1);

    const valid = await postLogin(harness, {
      body,
      cookieToken: session.token,
      csrfToken: session.csrfToken,
      ipAddress: "192.0.2.103",
    });
    expect(valid.status).toBe(200);
  });

  it("CA-12: registra eventos estructurados de éxito, fallo y rate limit sin datos sensibles ni alertas", async () => {
    const user = await createUser(pool, {
      email: "eventos@example.com",
      status: "active",
      password: PASSWORD,
    });
    await createUser(pool, {
      email: "eventos-pendiente@example.com",
      status: "pending",
      password: PASSWORD,
    });
    const captured = createCapturingLogger();
    const harness = createHarness(pool, { logger: captured.logger });

    const success = await loginWithFreshSession(harness, {
      email: "eventos@example.com",
      password: PASSWORD,
      ipAddress: "192.0.2.110",
      requestId: "req-login-ok",
    });
    expect(success.response.status).toBe(200);
    expect(success.response.headers["x-request-id"]).toBe("req-login-ok");

    const failed = await loginWithFreshSession(harness, {
      email: "eventos@example.com",
      password: "Incorrecta#1",
      ipAddress: "192.0.2.111",
      requestId: "req-login-fail",
    });
    expect(failed.response.status).toBe(401);

    const pending = await loginWithFreshSession(harness, {
      email: "eventos-pendiente@example.com",
      password: PASSWORD,
      ipAddress: "192.0.2.112",
      requestId: "req-login-pending",
    });
    expect(pending.response.status).toBe(401);

    // 5 fallos por IP para disparar el rate limit en la siguiente petición.
    for (let index = 0; index < 5; index += 1) {
      const failure = await loginWithFreshSession(harness, {
        email: `eventos-${index}@example.com`,
        password: "Incorrecta#1",
        ipAddress: "192.0.2.120",
        requestId: `req-limit-fail-${index}`,
      });
      expect(failure.response.status).toBe(401);
    }
    const limited = await loginWithFreshSession(harness, {
      email: "eventos@example.com",
      password: PASSWORD,
      ipAddress: "192.0.2.120",
      requestId: "req-limit-exceeded",
    });
    expect(limited.response.status).toBe(429);
    expect(limited.response.headers["retry-after"]).toMatch(/^\d+$/);

    expect(captured.entries).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          level: "info",
          message: "auth_login_succeeded",
          meta: expect.objectContaining({
            userId: user.id,
            ipAddress: "192.0.2.110",
            requestId: "req-login-ok",
          }),
        }),
        expect.objectContaining({
          level: "warn",
          message: "auth_login_failed",
          meta: expect.objectContaining({
            reason: "INVALID_CREDENTIALS",
            ipAddress: "192.0.2.111",
            userId: user.id,
            requestId: "req-login-fail",
          }),
        }),
        expect.objectContaining({
          level: "warn",
          message: "auth_login_failed",
          meta: expect.objectContaining({
            reason: "ACCOUNT_NOT_ACTIVE",
            ipAddress: "192.0.2.112",
            requestId: "req-login-pending",
          }),
        }),
        expect.objectContaining({
          level: "warn",
          message: "auth_rate_limit_exceeded",
          meta: expect.objectContaining({
            dimension: expect.any(String),
            retryAfterSeconds: expect.any(Number),
            ipAddress: "192.0.2.120",
            requestId: "req-limit-exceeded",
          }),
        }),
      ]),
    );
    expect(
      captured.entries.some((entry) => entry.message === "auth_rate_limit_exceeded"),
    ).toBe(true);

    const serialized = JSON.stringify(captured.entries);
    for (const secret of [
      PASSWORD,
      "Incorrecta#1",
      user.passwordHash,
      "eventos@example.com",
      "eventos-pendiente@example.com",
      success.session.csrfToken,
      String(success.response.body.csrfToken),
      "captcha-valido",
    ]) {
      expect(serialized).not.toContain(secret);
    }
    // No se emiten alertas en tiempo real (D-2): solo logs estructurados.
    expect(
      captured.entries.some((entry) => /alert/i.test(entry.message)),
    ).toBe(false);
  });

  it("CA-15: almacena la contraseña con scrypt, sal única y parámetros de coste y solo admite la contraseña correcta", async () => {
    const hasher = new ScryptPasswordHasher();
    const first = await createUser(pool, {
      email: "hash1@example.com",
      status: "active",
      password: PASSWORD,
      passwordHasher: hasher,
    });
    const second = await createUser(pool, {
      email: "hash2@example.com",
      status: "active",
      password: PASSWORD,
      passwordHasher: hasher,
    });
    const storedRows = await pool.query<{ email: string; password_hash: string }>(
      "SELECT email, password_hash FROM users ORDER BY email",
    );
    const storedByEmail = new Map(
      storedRows.rows.map((row) => [row.email, row.password_hash]),
    );
    const hash1 = storedByEmail.get("hash1@example.com") ?? "";
    const hash2 = storedByEmail.get("hash2@example.com") ?? "";
    expect(hash1).not.toBe(hash2);
    expect(hash1).not.toContain(PASSWORD);
    expect(hash2).not.toContain(PASSWORD);
    const pattern = /^\$scrypt\$N=32768,r=8,p=3\$([A-Za-z0-9_-]+)\$([A-Za-z0-9_-]+)$/;
    const match1 = pattern.exec(hash1);
    const match2 = pattern.exec(hash2);
    expect(match1).not.toBeNull();
    expect(match2).not.toBeNull();
    expect(match1?.[1]).not.toBe(match2?.[1]);

    const harness = createHarness(pool, { passwordHasher: hasher });
    const wrong = await loginWithFreshSession(harness, {
      email: "hash1@example.com",
      password: "Otra#Clave1",
      ipAddress: "192.0.2.130",
    });
    expect(wrong.response.status).toBe(401);
    expect(wrong.response.body).toEqual(GENERIC_LOGIN_FAILED);

    const correct = await loginWithFreshSession(harness, {
      email: "hash1@example.com",
      password: PASSWORD,
      ipAddress: "192.0.2.131",
    });
    expect(correct.response.status).toBe(200);
    expect(correct.response.body.status).toBe("authenticated");
    expect(first.id).not.toBe(second.id);
  });

  it("CA-16: HTTP redirige a HTTPS y las respuestas incluyen HSTS; la política TLS es >= 1.2", async () => {
    await createUser(pool, {
      email: "tls@example.com",
      status: "active",
      password: PASSWORD,
    });
    const harness = createHarness(pool, {
      nodeEnv: "production",
      trustProxy: "loopback",
    });

    const redirect = await postLogin(harness, {
      body: {
        email: "tls@example.com",
        password: PASSWORD,
        captchaToken: "captcha-valido",
      },
      ipAddress: "127.0.0.1",
    }).set("Host", "api.example.test");
    expect(redirect.status).toBe(301);
    expect(redirect.headers.location).toBe(
      "https://api.example.test/api/v1/auth/login",
    );
    expect(redirect.headers["strict-transport-security"]).toContain(
      "max-age=31536000",
    );
    expect(redirect.headers["set-cookie"]).toBeUndefined();

    const secureSession = await request(harness.app)
      .get("/api/v1/auth/session")
      .set("X-Forwarded-Proto", "https")
      .set("X-Forwarded-For", "127.0.0.1");
    expect(secureSession.status).toBe(200);
    expect(secureSession.headers["strict-transport-security"]).toContain(
      "max-age=31536000",
    );
    expect(secureSession.headers["x-content-type-options"]).toBe("nosniff");
    expect(secureSession.headers["x-frame-options"]).toBe("DENY");

    const securityDirectory = path.resolve(
      path.dirname(fileURLToPath(import.meta.url)),
      "../../src/interfaces/http/express/security",
    );
    const proxyConfig = readFileSync(
      path.join(securityDirectory, "reference-proxy.conf"),
      "utf8",
    );
    expect(proxyConfig).toContain("listen 80;");
    expect(proxyConfig).toContain("return 301 https://$host$request_uri;");
    expect(proxyConfig).toContain("ssl_protocols TLSv1.2 TLSv1.3;");
    expect(proxyConfig).toContain("Strict-Transport-Security");
  });

  it("CA-18: sin sesión o tras logout no se accede a un módulo privado; con sesión válida de cuenta activo sí", async () => {
    const active = await createUser(pool, {
      email: "privado@example.com",
      status: "active",
      password: PASSWORD,
    });
    const pending = await createUser(pool, {
      email: "privado-pendiente@example.com",
      status: "pending",
      password: PASSWORD,
    });
    const harness = createHarness(pool);
    const logger = createSilentLogger();
    const deps = {
      sessionRepository: harness.sessionRepository,
      userRepository: harness.userRepository,
      sessionTokenGenerator: harness.sessionTokenGenerator,
      cookieOptions: { secure: true },
    };
    const protectedApp = express();
    protectedApp.set("trust proxy", "loopback");
    protectedApp.use(createRequestLogger(logger));
    protectedApp.use(createRequireSession(deps));
    protectedApp.use(createRequireCsrf(deps));
    const handler = (req: Request, res: Response): void => {
      res.json({ auth: (req as Request & { auth?: unknown }).auth });
    };
    protectedApp.get("/private", handler);
    protectedApp.post("/private", handler);
    protectedApp.use(notFound);
    protectedApp.use(createErrorHandler(logger));

    const anonymousAccess = await request(protectedApp).get("/private");
    expect(anonymousAccess.status).toBe(401);
    expect(anonymousAccess.body.error.code).toBe("UNAUTHENTICATED");

    // Sesión autenticada de una cuenta pendiente no concede acceso.
    const pendingToken = "P".repeat(43);
    await harness.sessionRepository.create(
      Session.createAuthenticated({
        tokenHash: harness.sessionTokenGenerator.hashToken(pendingToken),
        csrfToken: "D".repeat(43),
        userId: pending.id ?? "",
        now: BASE_TIME,
      }),
    );
    const pendingAccess = await request(protectedApp)
      .get("/private")
      .set("Cookie", cookieHeader(pendingToken));
    expect(pendingAccess.status).toBe(401);

    // Login real de la cuenta activa: acceso permitido y CSRF en mutaciones.
    const login = await loginWithFreshSession(harness, {
      email: "privado@example.com",
      password: PASSWORD,
      ipAddress: "192.0.2.140",
    });
    expect(login.response.status).toBe(200);
    const cookie = sessionCookieFromResponse(login.response);
    if (cookie === null) {
      throw new Error("El login no emitió cookie");
    }
    const allowed = await request(protectedApp)
      .get("/private")
      .set("Cookie", cookieHeader(cookie.token));
    expect(allowed.status).toBe(200);
    expect(allowed.body).toEqual({
      auth: { userId: active.id, sessionId: expect.any(String) },
    });
    expect(JSON.stringify(allowed.body)).not.toContain(cookie.token);
    expect(JSON.stringify(allowed.body)).not.toContain(login.response.body.csrfToken);

    const mutationWithoutCsrf = await request(protectedApp)
      .post("/private")
      .set("Cookie", cookieHeader(cookie.token));
    expect(mutationWithoutCsrf.status).toBe(403);
    expect(mutationWithoutCsrf.body.error.code).toBe("CSRF_INVALID");

    const mutationWithCsrf = await request(protectedApp)
      .post("/private")
      .set("Cookie", cookieHeader(cookie.token))
      .set(CSRF_HEADER_NAME, String(login.response.body.csrfToken));
    expect(mutationWithCsrf.status).toBe(200);

    // Tras logout la sesión deja de conceder acceso.
    const logout = await request(harness.app)
      .post("/api/v1/auth/logout")
      .set("Cookie", cookieHeader(cookie.token))
      .set(CSRF_HEADER_NAME, String(login.response.body.csrfToken));
    expect(logout.status).toBe(204);
    const afterLogout = await request(protectedApp)
      .get("/private")
      .set("Cookie", cookieHeader(cookie.token));
    expect(afterLogout.status).toBe(401);
  });

  it("CA-13: el módulo de API no implementa recuperación de contraseña", async () => {
    const harness = createHarness(pool);
    for (const route of [
      "/api/v1/auth/forgot-password",
      "/api/v1/auth/password-reset",
      "/api/v1/password-reset",
    ]) {
      const response = await request(harness.app).post(route).send({});
      expect(response.status, route).toBe(404);
      expect(response.body.error.code).toBe("NOT_FOUND");
    }
  });
});
