import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { CSRF_HEADER_NAME } from "@dcs723/contracts/registration-validation";
import request from "supertest";
import { parse as parseYaml } from "yaml";
import { describe, expect, it, vi } from "vitest";

import { createApp } from "../../src/app.js";
import { CaptchaProviderUnavailableError } from "../../src/application/errors/registration-errors.js";
import type { GetOrCreateAuthSession } from "../../src/application/use-cases/get-or-create-auth-session.js";
import type { LoginUser } from "../../src/application/use-cases/login-user.js";
import type { LogoutUser } from "../../src/application/use-cases/logout-user.js";
import {
  CsrfTokenInvalidError,
  InvalidCredentialsError,
} from "../../src/domain/errors/auth-errors.js";
import { createSilentLogger } from "../doubles/silent-logger.js";

interface SchemaDefinition {
  type?: string;
  required?: string[];
  properties?: Record<
    string,
    {
      const?: string;
      type?: string;
      minLength?: number;
      maxLength?: number;
    }
  >;
  additionalProperties?: boolean;
}

interface OperationDefinition {
  security?: Record<string, unknown>[];
  responses?: Record<
    string,
    {
      headers?: Record<string, unknown>;
      content?: Record<
        string,
        { schema?: { $ref?: string }; examples?: Record<string, { value?: unknown }> }
      >;
    }
  >;
}

interface OpenApiDocument {
  openapi: string;
  info: { version: string };
  paths: Record<string, Record<string, OperationDefinition>>;
  components: {
    securitySchemes: Record<string, { type?: string; in?: string; name?: string }>;
    schemas: Record<string, SchemaDefinition | undefined>;
  };
}

const openApiPath = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  "../../../../packages/contracts/openapi.yaml",
);
const document = parseYaml(readFileSync(openApiPath, "utf8")) as OpenApiDocument;

const AUTH_PATHS = [
  "/api/v1/auth/session",
  "/api/v1/auth/login",
  "/api/v1/auth/logout",
];

const EXPECTED_ERROR_CODES = [
  "LOGIN_FAILED",
  "CSRF_INVALID",
  "RATE_LIMIT_EXCEEDED",
  "CAPTCHA_UNAVAILABLE",
  "BAD_REQUEST",
  "PAYLOAD_TOO_LARGE",
  "INTERNAL_ERROR",
];

const createStubApp = () => {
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
    logger: createSilentLogger(),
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
    getSessionExecute,
    loginExecute,
    logoutExecute,
    check,
  };
};

const documentedStatuses = (
  pathName: string,
  method: "get" | "post",
): string[] =>
  Object.keys(document.paths[pathName]?.[method]?.responses ?? {});

const expectDocumentedStatus = (
  pathName: string,
  method: "get" | "post",
  status: number,
): void => {
  expect(documentedStatuses(pathName, method)).toContain(String(status));
};

const expectErrorEnvelope = (body: unknown, expectedCode: string): void => {
  const envelope = body as {
    error?: { code?: unknown; message?: unknown; details?: unknown };
  };
  expect(envelope.error?.code).toBe(expectedCode);
  expect(typeof envelope.error?.message).toBe("string");
  expect(envelope.error?.details).toEqual([]);
};

const loginBody = () => ({
  email: "usuario@example.com",
  password: "Clave#2026",
  captchaToken: "captcha-token",
});

const sessionResponseKeys = (body: unknown): string[] =>
  Object.keys(body as Record<string, unknown>).sort();

describe("contrato OpenAPI de SPEC-002", () => {
  it("declara OpenAPI 3.2, los endpoints de autenticación y sus códigos y cabeceras", () => {
    expect(document.openapi).toBe("3.2.0");
    expect(document.info.version).toBe("0.4.0");

    for (const pathName of AUTH_PATHS) {
      expect(document.paths[pathName], pathName).toBeDefined();
    }
    expect(document.paths["/api/v1/auth/session"]?.get).toBeDefined();
    expect(document.paths["/api/v1/auth/login"]?.post).toBeDefined();
    expect(document.paths["/api/v1/auth/logout"]?.post).toBeDefined();

    expect(documentedStatuses("/api/v1/auth/session", "get")).toEqual(
      expect.arrayContaining(["200", "500"]),
    );
    expect(documentedStatuses("/api/v1/auth/login", "post")).toEqual(
      expect.arrayContaining([
        "200",
        "400",
        "401",
        "403",
        "413",
        "429",
        "503",
        "500",
      ]),
    );
    expect(documentedStatuses("/api/v1/auth/logout", "post")).toEqual(
      expect.arrayContaining(["204", "403", "500"]),
    );

    expect(
      document.paths["/api/v1/auth/login"]?.post?.responses?.["429"]?.headers,
    ).toHaveProperty("Retry-After");
    expect(
      document.paths["/api/v1/auth/login"]?.post?.responses?.["200"]?.headers,
    ).toHaveProperty("Set-Cookie");
    expect(
      document.paths["/api/v1/auth/login"]?.post?.responses?.["200"]?.headers,
    ).toHaveProperty("Cache-Control");
    expect(
      document.paths["/api/v1/auth/logout"]?.post?.responses?.["204"]?.headers,
    ).toHaveProperty("Set-Cookie");
    expect(
      document.paths["/api/v1/auth/session"]?.get?.responses?.["200"]?.headers,
    ).toHaveProperty("Set-Cookie");

    const login401 =
      document.paths["/api/v1/auth/login"]?.post?.responses?.["401"]?.content?.[
        "application/json"
      ]?.examples?.loginFailed?.value;
    expect(login401).toEqual({
      error: {
        code: "LOGIN_FAILED",
        message: "No se pudo iniciar sesión",
        details: [],
      },
    });
  });

  it("declara los esquemas, la seguridad de cookie y CSRF y los códigos de error", () => {
    const schemas = document.components.schemas;
    expect(schemas.SessionResponse?.required).toEqual([
      "authenticated",
      "csrfToken",
    ]);
    expect(schemas.SessionResponse?.additionalProperties).toBe(false);
    expect(schemas.LoginRequest?.required).toEqual([
      "email",
      "password",
      "captchaToken",
    ]);
    expect(schemas.LoginRequest?.additionalProperties).toBe(false);
    expect(schemas.LoginResponse?.required).toEqual(["status", "csrfToken"]);
    expect(schemas.LoginResponse?.properties?.status?.const).toBe(
      "authenticated",
    );
    expect(schemas.LoginRequest?.properties?.email?.maxLength).toBe(254);
    expect(schemas.LoginRequest?.properties?.password?.maxLength).toBe(256);
    expect(schemas.LoginRequest?.properties?.captchaToken?.maxLength).toBe(4096);

    const schemes = document.components.securitySchemes;
    expect(schemes.sessionCookie).toMatchObject({
      type: "apiKey",
      in: "cookie",
      name: "dcs_session",
    });
    expect(schemes.csrfToken).toMatchObject({
      type: "apiKey",
      in: "header",
      name: CSRF_HEADER_NAME,
    });

    expect(document.paths["/api/v1/auth/session"]?.get?.security).toEqual([]);
    expect(document.paths["/api/v1/auth/login"]?.post?.security).toEqual([
      { sessionCookie: [], csrfToken: [] },
    ]);
    expect(document.paths["/api/v1/auth/logout"]?.post?.security).toEqual([
      { sessionCookie: [], csrfToken: [] },
    ]);

    const loginDescriptions = JSON.stringify(
      document.paths["/api/v1/auth/login"]?.post?.responses ?? {},
    );
    for (const code of EXPECTED_ERROR_CODES) {
      expect(loginDescriptions).toContain(code);
    }
  });

  it("/openapi.json sirve el mismo documento que openapi.yaml", async () => {
    const { app } = createStubApp();
    const response = await request(app).get("/openapi.json");
    expect(response.status).toBe(200);
    expect(response.body).toEqual(document);
    expect(response.headers["set-cookie"]).toBeUndefined();
  });

  it("las respuestas reales usan los estados, cabeceras y esquemas documentados", async () => {
    const stub = createStubApp();

    const session = await request(stub.app).get("/api/v1/auth/session");
    expect(session.status).toBe(200);
    expectDocumentedStatus("/api/v1/auth/session", "get", session.status);
    expect(sessionResponseKeys(session.body)).toEqual([
      "authenticated",
      "csrfToken",
    ]);
    expect(typeof session.body.authenticated).toBe("boolean");
    expect(typeof session.body.csrfToken).toBe("string");
    expect(session.headers["cache-control"]).toBe("no-store");
    expect(String(session.headers["set-cookie"])).toContain("dcs_session=");

    const login = await request(stub.app)
      .post("/api/v1/auth/login")
      .set("Cookie", "dcs_session=session-token")
      .set(CSRF_HEADER_NAME, "csrf-token")
      .send(loginBody());
    expect(login.status).toBe(200);
    expectDocumentedStatus("/api/v1/auth/login", "post", login.status);
    expect(sessionResponseKeys(login.body)).toEqual(["csrfToken", "status"]);
    expect(login.body.status).toBe("authenticated");
    expect(login.headers["cache-control"]).toBe("no-store");
    expect(String(login.headers["set-cookie"])).toContain("dcs_session=");

    const logout = await request(stub.app)
      .post("/api/v1/auth/logout")
      .set("Cookie", "dcs_session=session-token")
      .set(CSRF_HEADER_NAME, "csrf-token");
    expect(logout.status).toBe(204);
    expectDocumentedStatus("/api/v1/auth/logout", "post", logout.status);
    expect(logout.headers["cache-control"]).toBe("no-store");
    expect(String(logout.headers["set-cookie"])).toContain("Max-Age=0");

    const failingScenarios: {
      name: string;
      arrange: () => ReturnType<typeof createStubApp>;
      expectedStatus: number;
      expectedCode: string;
    }[] = [
      {
        name: "credenciales/cuenta/captcha/campos 401",
        arrange: () => {
          const current = createStubApp();
          current.loginExecute.mockRejectedValue(new InvalidCredentialsError());
          return current;
        },
        expectedStatus: 401,
        expectedCode: "LOGIN_FAILED",
      },
      {
        name: "CSRF 403",
        arrange: () => {
          const current = createStubApp();
          current.loginExecute.mockRejectedValue(new CsrfTokenInvalidError());
          return current;
        },
        expectedStatus: 403,
        expectedCode: "CSRF_INVALID",
      },
      {
        name: "rate limit 429",
        arrange: () => {
          const current = createStubApp();
          current.check.mockResolvedValue({
            isLimited: true,
            retryAfterSeconds: 125,
            dimension: "email",
          });
          return current;
        },
        expectedStatus: 429,
        expectedCode: "RATE_LIMIT_EXCEEDED",
      },
      {
        name: "CAPTCHA no disponible 503",
        arrange: () => {
          const current = createStubApp();
          current.loginExecute.mockRejectedValue(
            new CaptchaProviderUnavailableError(),
          );
          return current;
        },
        expectedStatus: 503,
        expectedCode: "CAPTCHA_UNAVAILABLE",
      },
      {
        name: "error interno 500",
        arrange: () => {
          const current = createStubApp();
          current.loginExecute.mockRejectedValue(new Error("boom interno"));
          return current;
        },
        expectedStatus: 500,
        expectedCode: "INTERNAL_ERROR",
      },
      {
        name: "JSON mal formado 400",
        arrange: () => createStubApp(),
        expectedStatus: 400,
        expectedCode: "BAD_REQUEST",
      },
    ];

    for (const scenario of failingScenarios) {
      const current = scenario.arrange();
      const response =
        scenario.expectedStatus === 400
          ? await request(current.app)
              .post("/api/v1/auth/login")
              .set("Content-Type", "application/json")
              .send('{"email":')
          : await request(current.app)
              .post("/api/v1/auth/login")
              .set("Cookie", "dcs_session=session-token")
              .set(CSRF_HEADER_NAME, "csrf-token")
              .send(loginBody());
      expect(response.status, scenario.name).toBe(scenario.expectedStatus);
      expectDocumentedStatus("/api/v1/auth/login", "post", response.status);
      expectErrorEnvelope(response.body, scenario.expectedCode);
      expect(response.headers["set-cookie"], scenario.name).toBeUndefined();
      expect(response.headers["cache-control"], scenario.name).toBe("no-store");
      if (scenario.expectedStatus === 429) {
        expect(response.headers["retry-after"]).toBe("125");
      }
    }

    const logoutCsrf = createStubApp();
    logoutCsrf.logoutExecute.mockRejectedValue(new CsrfTokenInvalidError());
    const logoutForbidden = await request(logoutCsrf.app)
      .post("/api/v1/auth/logout")
      .set("Cookie", "dcs_session=session-token");
    expect(logoutForbidden.status).toBe(403);
    expectDocumentedStatus("/api/v1/auth/logout", "post", 403);
    expectErrorEnvelope(logoutForbidden.body, "CSRF_INVALID");
    expect(logoutForbidden.headers["set-cookie"]).toBeUndefined();
  });
});
