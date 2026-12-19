import request from "supertest";
import { describe, expect, it, vi } from "vitest";

import { createApp } from "../../../../../src/app.js";
import { CaptchaProviderUnavailableError } from "../../../../../src/application/errors/registration-errors.js";
import { LoginRateLimitExceededError } from "../../../../../src/application/errors/auth-errors.js";
import {
  CsrfTokenInvalidError,
  InvalidCredentialsError,
} from "../../../../../src/domain/errors/auth-errors.js";
import type { GetOrCreateAuthSession } from "../../../../../src/application/use-cases/get-or-create-auth-session.js";
import type { LoginUser } from "../../../../../src/application/use-cases/login-user.js";
import type { LogoutUser } from "../../../../../src/application/use-cases/logout-user.js";
import { CSRF_HEADER_NAME } from "@dcs723/contracts/registration-validation";
import { createCapturingLogger } from "../../../../doubles/capturing-logger.js";

const createTestApp = () => {
  const captured = createCapturingLogger();
  const getSessionExecute = vi.fn().mockResolvedValue({
    authenticated: false,
    csrfToken: "C".repeat(43),
    sessionToken: "S".repeat(43),
  });
  const loginExecute = vi.fn().mockResolvedValue({
    status: "authenticated",
    csrfToken: "X".repeat(43),
    sessionToken: "N".repeat(43),
  });
  const logoutExecute = vi.fn().mockResolvedValue({ cookieCleared: true });
  const check = vi.fn().mockResolvedValue({
    isLimited: false,
    retryAfterSeconds: 0,
    dimension: null,
  });
  const recordFailure = vi.fn().mockResolvedValue(undefined);
  const app = createApp({
    corsOrigin: "https://app.example.test",
    logger: captured.logger,
    nodeEnv: "test",
    auth: {
      getOrCreateAuthSession: {
        execute: getSessionExecute,
      } as unknown as GetOrCreateAuthSession,
      loginUser: { execute: loginExecute } as unknown as LoginUser,
      logoutUser: { execute: logoutExecute } as unknown as LogoutUser,
      rateLimiter: { check, recordFailure },
      cookieOptions: { secure: true },
    },
  });
  return {
    app,
    captured,
    getSessionExecute,
    loginExecute,
    logoutExecute,
    check,
    recordFailure,
  };
};

const loginBody = () => ({
  email: "Usuario@Example.com",
  password: "Clave#2026",
  captchaToken: "captcha-token",
});

describe("GET /api/v1/auth/session (TASK-011)", () => {
  it("crea sesión anónima, emite cookie persistente y responde sin store", async () => {
    const { app, getSessionExecute } = createTestApp();

    const response = await request(app).get("/api/v1/auth/session");

    expect(response.status).toBe(200);
    expect(response.body).toEqual({
      authenticated: false,
      csrfToken: "C".repeat(43),
    });
    expect(getSessionExecute).toHaveBeenCalledWith({
      sessionToken: null,
      requestId: expect.any(String),
    });
    const setCookie = response.headers["set-cookie"];
    expect(setCookie).toBeDefined();
    const cookie = String(setCookie);
    expect(cookie).toContain(`dcs_session=${"S".repeat(43)}`);
    expect(cookie).toContain("Path=/");
    expect(cookie).toContain("Max-Age=34560000");
    expect(cookie).toContain("Expires=");
    expect(cookie).toContain("Secure");
    expect(cookie).toContain("HttpOnly");
    expect(cookie).toContain("SameSite=Lax");
    expect(response.headers["cache-control"]).toBe("no-store");
  });

  it("no emite Set-Cookie cuando ya había una sesión válida", async () => {
    const { app, getSessionExecute } = createTestApp();
    getSessionExecute.mockResolvedValue({
      authenticated: true,
      csrfToken: "C".repeat(43),
      sessionToken: null,
    });

    const response = await request(app)
      .get("/api/v1/auth/session")
      .set("Cookie", "dcs_session=token-existente");

    expect(response.status).toBe(200);
    expect(response.body.authenticated).toBe(true);
    expect(response.headers["set-cookie"]).toBeUndefined();
    expect(getSessionExecute).toHaveBeenCalledWith({
      sessionToken: "token-existente",
      requestId: expect.any(String),
    });
  });
});

describe("POST /api/v1/auth/login (TASK-011)", () => {
  it("pasa los valores literales y el CSRF al caso de uso y emite cookie regenerada", async () => {
    const { app, loginExecute, check } = createTestApp();

    const response = await request(app)
      .post("/api/v1/auth/login")
      .set("Cookie", "dcs_session=session-token")
      .set(CSRF_HEADER_NAME, "csrf-token")
      .send({ ...loginBody(), email: " Usuario@Example.com " });

    expect(response.status).toBe(200);
    expect(response.body).toEqual({
      status: "authenticated",
      csrfToken: "X".repeat(43),
    });
    expect(response.headers["cache-control"]).toBe("no-store");
    expect(response.headers["set-cookie"]).toEqual(
      expect.arrayContaining([
        expect.stringContaining("dcs_session="),
        expect.stringContaining("Max-Age=34560000"),
        expect.stringContaining("Secure; HttpOnly"),
      ]),
    );
    expect(check).toHaveBeenCalledWith({
      ipAddress: expect.any(String),
      email: " Usuario@Example.com ",
    });
    expect(loginExecute).toHaveBeenCalledWith(
      expect.objectContaining({
        email: " Usuario@Example.com ",
        password: "Clave#2026",
        captchaToken: "captcha-token",
        sessionToken: "session-token",
        csrfToken: "csrf-token",
        ipAddress: expect.any(String),
        requestId: expect.any(String),
      }),
    );
  });

  it("devuelve la misma respuesta 401 LOGIN_FAILED para los fallos de autenticación", async () => {
    const { app, loginExecute } = createTestApp();
    loginExecute.mockRejectedValue(new InvalidCredentialsError());

    const response = await request(app)
      .post("/api/v1/auth/login")
      .set("Cookie", "dcs_session=session-token")
      .set(CSRF_HEADER_NAME, "csrf-token")
      .send(loginBody());

    expect(response.status).toBe(401);
    expect(response.body).toEqual({
      error: {
        code: "LOGIN_FAILED",
        message: "No se pudo iniciar sesión",
        details: [],
      },
    });
    expect(response.headers["set-cookie"]).toBeUndefined();
  });

  it("mapea CSRF inválido a 403 CSRF_INVALID sin cookie de sesión nueva", async () => {
    const { app, loginExecute } = createTestApp();
    loginExecute.mockRejectedValue(new CsrfTokenInvalidError());

    const response = await request(app)
      .post("/api/v1/auth/login")
      .send(loginBody());

    expect(response.status).toBe(403);
    expect(response.body.error.code).toBe("CSRF_INVALID");
    expect(response.body.error.details).toEqual([]);
    expect(response.headers["set-cookie"]).toBeUndefined();
    expect(response.headers["cache-control"]).toBe("no-store");
  });

  it("mapea CAPTCHA no disponible a 503 CAPTCHA_UNAVAILABLE", async () => {
    const { app, loginExecute } = createTestApp();
    loginExecute.mockRejectedValue(new CaptchaProviderUnavailableError());

    const response = await request(app)
      .post("/api/v1/auth/login")
      .send(loginBody());

    expect(response.status).toBe(503);
    expect(response.body.error.code).toBe("CAPTCHA_UNAVAILABLE");
    expect(response.headers["set-cookie"]).toBeUndefined();
  });

  it("devuelve 429 con Retry-After y evento auth_rate_limit_exceeded sin llamar al login", async () => {
    const { app, check, loginExecute, captured } = createTestApp();
    check.mockResolvedValue({
      isLimited: true,
      retryAfterSeconds: 125,
      dimension: "email",
    });

    const response = await request(app).post("/api/v1/auth/login").send(loginBody());

    expect(response.status).toBe(429);
    expect(response.headers["retry-after"]).toBe("125");
    expect(response.body.error.code).toBe("RATE_LIMIT_EXCEEDED");
    expect(response.body.error.details).toEqual([]);
    expect(response.headers["set-cookie"]).toBeUndefined();
    expect(loginExecute).not.toHaveBeenCalled();
    expect(captured.entries).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          level: "warn",
          message: "auth_rate_limit_exceeded",
          meta: expect.objectContaining({
            dimension: "email",
            retryAfterSeconds: 125,
            requestId: expect.any(String),
          }),
        }),
      ]),
    );
  });

  it("mapea el límite lanzado por el caso de uso y errores genéricos", async () => {
    const limited = createTestApp();
    limited.loginExecute.mockRejectedValue(
      new LoginRateLimitExceededError(42, "ip"),
    );
    const limitedResponse = await request(limited.app)
      .post("/api/v1/auth/login")
      .send(loginBody());
    expect(limitedResponse.status).toBe(429);
    expect(limitedResponse.headers["retry-after"]).toBe("42");

    const broken = createTestApp();
    broken.loginExecute.mockRejectedValue(new Error("boom interno"));
    const brokenResponse = await request(broken.app)
      .post("/api/v1/auth/login")
      .send(loginBody());
    expect(brokenResponse.status).toBe(500);
    expect(brokenResponse.body).toEqual({
      error: {
        code: "INTERNAL_ERROR",
        message: "Error interno del servidor",
        details: [],
      },
    });
  });

  it("responde 400 ante JSON mal formado y 413 ante cuerpo demasiado grande", async () => {
    const { app } = createTestApp();

    const malformed = await request(app)
      .post("/api/v1/auth/login")
      .set("Content-Type", "application/json")
      .send('{"email":');
    expect(malformed.status).toBe(400);
    expect(malformed.body.error.code).toBe("BAD_REQUEST");
    expect(malformed.headers["cache-control"]).toBe("no-store");

    const tooLarge = await request(app)
      .post("/api/v1/auth/login")
      .set("Content-Type", "application/json")
      .send(JSON.stringify({ email: "a".repeat(120_000) }));
    expect(tooLarge.status).toBe(413);
    expect(tooLarge.body.error.code).toBe("PAYLOAD_TOO_LARGE");
    expect(tooLarge.headers["cache-control"]).toBe("no-store");
  });
});

describe("POST /api/v1/auth/logout (TASK-011)", () => {
  it("invalida la sesión actual, limpia la cookie con Max-Age=0 y responde 204", async () => {
    const { app, logoutExecute } = createTestApp();

    const response = await request(app)
      .post("/api/v1/auth/logout")
      .set("Cookie", "dcs_session=session-token")
      .set(CSRF_HEADER_NAME, "csrf-token");

    expect(response.status).toBe(204);
    expect(response.text ?? "").toBe("");
    expect(response.headers["cache-control"]).toBe("no-store");
    const cookie = String(response.headers["set-cookie"]);
    expect(cookie).toContain("dcs_session=;");
    expect(cookie).toContain("Path=/");
    expect(cookie).toContain("Max-Age=0");
    expect(cookie).toContain("Expires=Thu, 01 Jan 1970 00:00:00 GMT");
    expect(cookie).toContain("Secure");
    expect(cookie).toContain("HttpOnly");
    expect(cookie).toContain("SameSite=Lax");
    expect(logoutExecute).toHaveBeenCalledWith({
      sessionToken: "session-token",
      csrfToken: "csrf-token",
      ipAddress: expect.any(String),
      requestId: expect.any(String),
    });
  });

  it("devuelve 403 CSRF_INVALID si el logout no puede validar CSRF", async () => {
    const { app, logoutExecute } = createTestApp();
    logoutExecute.mockRejectedValue(new CsrfTokenInvalidError());

    const response = await request(app)
      .post("/api/v1/auth/logout")
      .set("Cookie", "dcs_session=session-token");

    expect(response.status).toBe(403);
    expect(response.body.error.code).toBe("CSRF_INVALID");
    expect(response.headers["set-cookie"]).toBeUndefined();
  });
});
