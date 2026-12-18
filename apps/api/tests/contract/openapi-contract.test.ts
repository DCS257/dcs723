import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import {
  EMAIL_PATTERN,
  PASSWORD_MAX_LENGTH,
  PASSWORD_MIN_LENGTH,
  REGISTRATION_LANGUAGES,
} from "@dcs723/contracts/registration-validation";
import request from "supertest";
import { parse as parseYaml } from "yaml";
import { describe, expect, it, vi } from "vitest";

import { createApp } from "../../src/app.js";
import {
  CaptchaProviderUnavailableError,
  EmailDeliveryFailedError,
  RateLimitExceededError,
} from "../../src/application/errors/registration-errors.js";
import type { ConfirmEmail } from "../../src/application/use-cases/confirm-email.js";
import type { RegisterUser } from "../../src/application/use-cases/register-user.js";
import {
  ConfirmationTokenAlreadyUsedError,
  ConfirmationTokenInvalidError,
  EmailAlreadyRegisteredError,
} from "../../src/domain/errors/registration-errors.js";
import { createSilentLogger } from "../doubles/silent-logger.js";

interface SchemaProperty {
  enum?: string[];
  pattern?: string;
  minLength?: number;
  maxLength?: number;
  $ref?: string;
  const?: string;
}

interface SchemaDefinition {
  type?: string;
  required?: string[];
  properties?: Record<string, SchemaProperty>;
  enum?: string[];
  additionalProperties?: boolean;
  pattern?: string;
  minLength?: number;
  maxLength?: number;
}

interface OperationDefinition {
  responses?: Record<string, { headers?: Record<string, unknown> }>;
}

interface OpenApiDocument {
  openapi: string;
  servers?: { url: string }[];
  paths: Record<string, Record<string, OperationDefinition>>;
  components: { schemas: Record<string, SchemaDefinition | undefined> };
}

const openApiPath = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  "../../../../packages/contracts/openapi.yaml",
);
const document = parseYaml(readFileSync(openApiPath, "utf8")) as OpenApiDocument;

const EXPECTED_PATHS = [
  "/api/v1/registrations",
  "/api/v1/registrations/confirmations",
  "/api/v1/health",
  "/openapi.json",
  "/reference",
];

const EXPECTED_DETAIL_CODES = [
  "INVALID_EMAIL_FORMAT",
  "PASSWORD_POLICY",
  "PASSWORD_CONFIRMATION_MISMATCH",
  "CAPTCHA_INVALID",
  "LANGUAGE_INVALID",
  "REQUIRED_FIELD",
  "INVALID_FIELD",
  "UNEXPECTED_FIELD",
];

const createStubApp = () => {
  const registerExecute = vi.fn().mockResolvedValue({ status: "pending" });
  const confirmExecute = vi.fn().mockResolvedValue({ status: "active" });
  const consume = vi.fn().mockResolvedValue(undefined);
  const app = createApp({
    corsOrigin: "https://app.example.test",
    logger: createSilentLogger(),
    nodeEnv: "test",
    registrations: {
      registerUser: { execute: registerExecute } as unknown as RegisterUser,
      confirmEmail: { execute: confirmExecute } as unknown as ConfirmEmail,
      rateLimiter: { consume },
    },
  });
  return { app, registerExecute, confirmExecute, consume };
};

const validBody = () => ({
  email: "usuario@example.com",
  password: "Clave#2026",
  passwordConfirmation: "Clave#2026",
  language: "es",
  captchaToken: "captcha-token",
});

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

const expectErrorEnvelope = (
  body: unknown,
  expectedCode: string,
): void => {
  const envelope = body as {
    error?: { code?: unknown; message?: unknown; details?: unknown };
  };
  expect(envelope.error?.code).toBe(expectedCode);
  expect(typeof envelope.error?.message).toBe("string");
  expect(Array.isArray(envelope.error?.details)).toBe(true);
  const details = (envelope.error?.details ?? []) as unknown[];
  for (const detail of details) {
    expect(Object.keys(detail as Record<string, unknown>).sort()).toEqual([
      "code",
      "field",
      "message",
    ]);
  }
};

describe("contrato OpenAPI de SPEC-001", () => {
  it("declara OpenAPI 3.2, los endpoints de SPEC-001 y no incluye reenvío, administración ni importación", () => {
    expect(document.openapi).toBe("3.2.0");
    expect(document.servers?.[0]?.url).toBe("/");

    const paths = Object.keys(document.paths);
    expect(paths).toEqual(expect.arrayContaining(EXPECTED_PATHS));
    for (const pathName of paths) {
      expect(pathName).not.toMatch(/resend|admin|import|operations|broker/i);
    }

    expect(documentedStatuses("/api/v1/registrations", "post")).toEqual(
      expect.arrayContaining([
        "201",
        "400",
        "413",
        "409",
        "422",
        "429",
        "500",
        "503",
      ]),
    );
    expect(
      documentedStatuses("/api/v1/registrations/confirmations", "post"),
    ).toEqual(
      expect.arrayContaining(["200", "400", "413", "404", "409", "422", "500"]),
    );
    expect(documentedStatuses("/api/v1/health", "get")).toEqual(["200"]);
    expect(document.paths["/api/v1/registrations"]?.post?.responses?.["429"]?.headers).toHaveProperty(
      "Retry-After",
    );
  });

  it("las reglas del contrato coinciden con el módulo de validación compartido", () => {
    const schemas = document.components.schemas;
    const email = schemas.Email;
    const password = schemas.Password;
    const language = schemas.Language;
    const requestSchema = schemas.RegisterUserRequest;

    expect(email?.pattern).toBe(EMAIL_PATTERN.source);
    expect(email?.minLength).toBe(3);
    expect(email?.maxLength).toBe(254);
    expect(password?.minLength).toBe(PASSWORD_MIN_LENGTH);
    expect(password?.maxLength).toBe(PASSWORD_MAX_LENGTH);
    expect(language?.enum).toEqual([...REGISTRATION_LANGUAGES]);
    expect(requestSchema?.additionalProperties).toBe(false);
    expect(requestSchema?.required).toEqual([
      "email",
      "password",
      "passwordConfirmation",
      "language",
      "captchaToken",
    ]);
    expect(requestSchema?.properties?.language?.$ref).toBe(
      "#/components/schemas/Language",
    );

    const detailCodes = schemas.ErrorDetail?.properties?.code?.enum ?? [];
    expect(detailCodes).toEqual(expect.arrayContaining(EXPECTED_DETAIL_CODES));
    expect(
      schemas.RegistrationCreatedResponse?.properties?.status?.const,
    ).toBe("pending");
    expect(
      schemas.ConfirmEmailResponse?.properties?.status?.const,
    ).toBe("active");
  });

  it("/openapi.json sirve el mismo documento que openapi.yaml y la app expone las rutas documentadas", async () => {
    const { app } = createStubApp();

    const openApiResponse = await request(app).get("/openapi.json");
    expect(openApiResponse.status).toBe(200);
    expect(openApiResponse.body).toEqual(document);
    expect(openApiResponse.headers["set-cookie"]).toBeUndefined();

    const reference = await request(app).get("/reference");
    expect(reference.status).toBe(200);
    expect(reference.headers["content-type"]).toContain("text/html");
    expect(reference.text.toLowerCase()).toContain("scalar");

    const health = await request(app).get("/api/v1/health");
    expect(health.status).toBe(200);
    expect(health.body).toEqual({ status: "ok" });
  });

  it("traduce cada escenario real a un estado y forma de error documentados", async () => {
    const scenarios: {
      name: string;
      arrange: () => {
        app: ReturnType<typeof createApp>;
        execute: ReturnType<typeof vi.fn>;
      };
      perform: (
        app: ReturnType<typeof createApp>,
      ) => Promise<{ status: number; body: unknown; headers: Record<string, string | undefined> }>;
      expectedStatus: number;
      expectedCode: string;
      documentedPath: string;
      method: "get" | "post";
    }[] = [
      {
        name: "validación 422",
        arrange: () => {
          const stub = createStubApp();
          return { app: stub.app, execute: stub.registerExecute };
        },
        perform: async (app) =>
          request(app).post("/api/v1/registrations").send({}),
        expectedStatus: 422,
        expectedCode: "VALIDATION_ERROR",
        documentedPath: "/api/v1/registrations",
        method: "post",
      },
      {
        name: "correo duplicado 409",
        arrange: () => {
          const stub = createStubApp();
          stub.registerExecute.mockRejectedValue(
            new EmailAlreadyRegisteredError(),
          );
          return { app: stub.app, execute: stub.registerExecute };
        },
        perform: async (app) =>
          request(app).post("/api/v1/registrations").send(validBody()),
        expectedStatus: 409,
        expectedCode: "REGISTRATION_REJECTED",
        documentedPath: "/api/v1/registrations",
        method: "post",
      },
      {
        name: "rate limit 429",
        arrange: () => {
          const stub = createStubApp();
          stub.consume.mockRejectedValue(new RateLimitExceededError(42));
          return { app: stub.app, execute: stub.registerExecute };
        },
        perform: async (app) =>
          request(app).post("/api/v1/registrations").send(validBody()),
        expectedStatus: 429,
        expectedCode: "RATE_LIMIT_EXCEEDED",
        documentedPath: "/api/v1/registrations",
        method: "post",
      },
      {
        name: "fallo de correo 503",
        arrange: () => {
          const stub = createStubApp();
          stub.registerExecute.mockRejectedValue(
            new EmailDeliveryFailedError(),
          );
          return { app: stub.app, execute: stub.registerExecute };
        },
        perform: async (app) =>
          request(app).post("/api/v1/registrations").send(validBody()),
        expectedStatus: 503,
        expectedCode: "EMAIL_DELIVERY_FAILED",
        documentedPath: "/api/v1/registrations",
        method: "post",
      },
      {
        name: "CAPTCHA no disponible 503",
        arrange: () => {
          const stub = createStubApp();
          stub.registerExecute.mockRejectedValue(
            new CaptchaProviderUnavailableError(),
          );
          return { app: stub.app, execute: stub.registerExecute };
        },
        perform: async (app) =>
          request(app).post("/api/v1/registrations").send(validBody()),
        expectedStatus: 503,
        expectedCode: "CAPTCHA_UNAVAILABLE",
        documentedPath: "/api/v1/registrations",
        method: "post",
      },
      {
        name: "error interno 500",
        arrange: () => {
          const stub = createStubApp();
          stub.registerExecute.mockRejectedValue(new Error("boom interno"));
          return { app: stub.app, execute: stub.registerExecute };
        },
        perform: async (app) =>
          request(app).post("/api/v1/registrations").send(validBody()),
        expectedStatus: 500,
        expectedCode: "INTERNAL_ERROR",
        documentedPath: "/api/v1/registrations",
        method: "post",
      },
      {
        name: "JSON mal formado 400",
        arrange: () => {
          const stub = createStubApp();
          return { app: stub.app, execute: stub.registerExecute };
        },
        perform: async (app) =>
          request(app)
            .post("/api/v1/registrations")
            .set("Content-Type", "application/json")
            .send('{"email":'),
        expectedStatus: 400,
        expectedCode: "BAD_REQUEST",
        documentedPath: "/api/v1/registrations",
        method: "post",
      },
      {
        name: "cuerpo demasiado grande 413",
        arrange: () => {
          const stub = createStubApp();
          return { app: stub.app, execute: stub.registerExecute };
        },
        perform: async (app) =>
          request(app)
            .post("/api/v1/registrations")
            .set("Content-Type", "application/json")
            .send(JSON.stringify({ email: "a".repeat(120_000) })),
        expectedStatus: 413,
        expectedCode: "PAYLOAD_TOO_LARGE",
        documentedPath: "/api/v1/registrations",
        method: "post",
      },
      {
        name: "confirmación token inválido 404",
        arrange: () => {
          const stub = createStubApp();
          stub.confirmExecute.mockRejectedValue(
            new ConfirmationTokenInvalidError(),
          );
          return { app: stub.app, execute: stub.confirmExecute };
        },
        perform: async (app) =>
          request(app)
            .post("/api/v1/registrations/confirmations")
            .send({ token: "x" }),
        expectedStatus: 404,
        expectedCode: "CONFIRMATION_TOKEN_INVALID",
        documentedPath: "/api/v1/registrations/confirmations",
        method: "post",
      },
      {
        name: "confirmación token ya usado 409",
        arrange: () => {
          const stub = createStubApp();
          stub.confirmExecute.mockRejectedValue(
            new ConfirmationTokenAlreadyUsedError(),
          );
          return { app: stub.app, execute: stub.confirmExecute };
        },
        perform: async (app) =>
          request(app)
            .post("/api/v1/registrations/confirmations")
            .send({ token: "x" }),
        expectedStatus: 409,
        expectedCode: "CONFIRMATION_TOKEN_ALREADY_USED",
        documentedPath: "/api/v1/registrations/confirmations",
        method: "post",
      },
      {
        name: "confirmación sin token 422",
        arrange: () => {
          const stub = createStubApp();
          return { app: stub.app, execute: stub.confirmExecute };
        },
        perform: async (app) =>
          request(app)
            .post("/api/v1/registrations/confirmations")
            .send({}),
        expectedStatus: 422,
        expectedCode: "VALIDATION_ERROR",
        documentedPath: "/api/v1/registrations/confirmations",
        method: "post",
      },
    ];

    for (const scenario of scenarios) {
      const arranged = scenario.arrange();
      const response = await scenario.perform(arranged.app);
      expect(response.status, scenario.name).toBe(scenario.expectedStatus);
      expectDocumentedStatus(
        scenario.documentedPath,
        scenario.method,
        response.status,
      );
      expectErrorEnvelope(response.body, scenario.expectedCode);
      expect(response.headers["set-cookie"], scenario.name).toBeUndefined();
    }
  });

  it("las respuestas de éxito se ajustan a los esquemas del contrato", async () => {
    const { app } = createStubApp();

    const created = await request(app)
      .post("/api/v1/registrations")
      .send(validBody());
    expect(created.status).toBe(201);
    expect(created.body).toEqual({ status: "pending" });
    expect(Object.keys(created.body as object)).toEqual(["status"]);
    expect(created.headers["set-cookie"]).toBeUndefined();
    expectDocumentedStatus("/api/v1/registrations", "post", created.status);

    const confirmed = await request(app)
      .post("/api/v1/registrations/confirmations")
      .send({ token: "token" });
    expect(confirmed.status).toBe(200);
    expect(confirmed.body).toEqual({ status: "active" });
    expect(Object.keys(confirmed.body as object)).toEqual(["status"]);
    expect(confirmed.headers["set-cookie"]).toBeUndefined();
    expectDocumentedStatus(
      "/api/v1/registrations/confirmations",
      "post",
      confirmed.status,
    );

    const health = await request(app).get("/api/v1/health");
    expect(health.status).toBe(200);
    expect(health.body).toEqual({ status: "ok" });
    expectDocumentedStatus("/api/v1/health", "get", health.status);
  });
});
