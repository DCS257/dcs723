import { readFileSync } from "node:fs";
import path from "node:path";

import request from "supertest";
import { parse as parseYaml } from "yaml";
import { describe, expect, it, vi } from "vitest";

import {
  CaptchaProviderUnavailableError,
  CaptchaVerificationFailedError,
  EmailDeliveryFailedError,
  RateLimitExceededError,
} from "../../../../../src/application/errors/registration-errors.js";
import type { ConfirmEmail } from "../../../../../src/application/use-cases/confirm-email.js";
import type { RegisterUser } from "../../../../../src/application/use-cases/register-user.js";
import {
  ConfirmationTokenAlreadyUsedError,
  ConfirmationTokenInvalidError,
  EmailAlreadyRegisteredError,
  InvalidLanguageError,
} from "../../../../../src/domain/errors/registration-errors.js";
import { createApp } from "../../../../../src/app.js";
import { createSilentLogger } from "../../../../doubles/silent-logger.js";

const validBody = () => ({
  email: "Usuario@Example.com",
  password: "Clave#2026",
  passwordConfirmation: "Clave#2026",
  language: "es",
  captchaToken: "captcha-token",
});

const createTestApp = () => {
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

describe("POST /api/v1/registrations", () => {
  it("devuelve 201 pending, no define Set-Cookie y pasa los datos literales al caso de uso", async () => {
    const { app, registerExecute, consume } = createTestApp();

    const response = await request(app)
      .post("/api/v1/registrations")
      .send(validBody());

    expect(response.status).toBe(201);
    expect(response.body).toEqual({ status: "pending" });
    expect(response.headers["set-cookie"]).toBeUndefined();
    expect(consume).toHaveBeenCalledWith({
      ipAddress: expect.any(String),
      email: "Usuario@Example.com",
    });
    expect(registerExecute).toHaveBeenCalledWith(
      expect.objectContaining({
        email: "Usuario@Example.com",
        password: "Clave#2026",
        passwordConfirmation: "Clave#2026",
        language: "es",
        captchaToken: "captcha-token",
        ipAddress: expect.any(String),
        requestId: expect.any(String),
      }),
    );
  });

  it("devuelve 422 con códigos estables por campo y no llama al caso de uso", async () => {
    const { app, registerExecute } = createTestApp();

    const empty = await request(app).post("/api/v1/registrations").send({});
    expect(empty.status).toBe(422);
    expect(empty.body.error.code).toBe("VALIDATION_ERROR");
    expect(empty.body.error.details).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          field: "body.email",
          code: "REQUIRED_FIELD",
        }),
        expect.objectContaining({
          field: "body.password",
          code: "REQUIRED_FIELD",
        }),
        expect.objectContaining({
          field: "body.passwordConfirmation",
          code: "REQUIRED_FIELD",
        }),
        expect.objectContaining({
          field: "body.language",
          code: "LANGUAGE_INVALID",
        }),
        expect.objectContaining({
          field: "body.captchaToken",
          code: "CAPTCHA_INVALID",
        }),
      ]),
    );

    const invalid = await request(app)
      .post("/api/v1/registrations")
      .send({
        email: "ana ruiz@example.com",
        password: "debil",
        passwordConfirmation: "otraCosa1#",
        language: "fr",
        captchaToken: "",
      });
    expect(invalid.status).toBe(422);
    expect(invalid.body.error.details).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          field: "body.email",
          code: "INVALID_EMAIL_FORMAT",
        }),
        expect.objectContaining({
          field: "body.password",
          code: "PASSWORD_POLICY",
        }),
        expect.objectContaining({
          field: "body.passwordConfirmation",
          code: "PASSWORD_CONFIRMATION_MISMATCH",
        }),
        expect.objectContaining({
          field: "body.language",
          code: "LANGUAGE_INVALID",
        }),
        expect.objectContaining({
          field: "body.captchaToken",
          code: "CAPTCHA_INVALID",
        }),
      ]),
    );

    const unexpected = await request(app)
      .post("/api/v1/registrations")
      .send({ ...validBody(), extra: true });
    expect(unexpected.status).toBe(422);
    expect(unexpected.body.error.details).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          field: "body.extra",
          code: "UNEXPECTED_FIELD",
        }),
      ]),
    );

    expect(registerExecute).not.toHaveBeenCalled();
  });

  it("el rate limit cuenta intentos antes de validar esquema y devuelve 429 con Retry-After", async () => {
    const { app, registerExecute, consume } = createTestApp();
    consume.mockRejectedValue(new RateLimitExceededError(125));

    const response = await request(app)
      .post("/api/v1/registrations")
      .send({ email: "no-valido", language: "fr" });

    expect(response.status).toBe(429);
    expect(response.headers["retry-after"]).toBe("125");
    expect(response.body.error.code).toBe("RATE_LIMIT_EXCEEDED");
    expect(response.body.error.details).toEqual([]);
    expect(consume).toHaveBeenCalledWith({
      ipAddress: expect.any(String),
      email: "no-valido",
    });
    expect(registerExecute).not.toHaveBeenCalled();
  });

  it("devuelve 409 genérico idéntico para correo pendiente y activo", async () => {
    const first = createTestApp();
    first.registerExecute.mockRejectedValue(new EmailAlreadyRegisteredError());
    const second = createTestApp();
    second.registerExecute.mockRejectedValue(new EmailAlreadyRegisteredError());

    const responseA = await request(first.app)
      .post("/api/v1/registrations")
      .send(validBody());
    const responseB = await request(second.app)
      .post("/api/v1/registrations")
      .send(validBody());

    expect(responseA.status).toBe(409);
    expect(responseA.body).toEqual({
      error: {
        code: "REGISTRATION_REJECTED",
        message: "No se pudo completar el registro",
        details: [],
      },
    });
    expect(responseB.body).toEqual(responseA.body);
  });

  it.each([
    [
      new CaptchaVerificationFailedError(),
      422,
      "VALIDATION_ERROR",
      "body.captchaToken",
      "CAPTCHA_INVALID",
    ],
    [
      new InvalidLanguageError(),
      422,
      "VALIDATION_ERROR",
      "body.language",
      "LANGUAGE_INVALID",
    ],
    [
      new EmailDeliveryFailedError(),
      503,
      "EMAIL_DELIVERY_FAILED",
      undefined,
      undefined,
    ],
    [
      new CaptchaProviderUnavailableError(),
      503,
      "CAPTCHA_UNAVAILABLE",
      undefined,
      undefined,
    ],
  ])(
    "mapea %s a %i %s",
    async (error, status, code, field, detailCode) => {
      const { app, registerExecute } = createTestApp();
      registerExecute.mockRejectedValue(error);

      const response = await request(app)
        .post("/api/v1/registrations")
        .send(validBody());

      expect(response.status).toBe(status);
      expect(response.body.error.code).toBe(code);
      if (field !== undefined && detailCode !== undefined) {
        expect(response.body.error.details).toEqual([
          expect.objectContaining({ field, code: detailCode }),
        ]);
      } else {
        expect(response.body.error.details).toEqual([]);
      }
    },
  );

  it("devuelve 400 BAD_REQUEST ante JSON mal formado", async () => {
    const { app } = createTestApp();

    const response = await request(app)
      .post("/api/v1/registrations")
      .set("Content-Type", "application/json")
      .send('{"email":');

    expect(response.status).toBe(400);
    expect(response.body).toEqual({
      error: {
        code: "BAD_REQUEST",
        message: "La petición no es válida",
        details: [],
      },
    });
  });
});

describe("POST /api/v1/registrations/confirmations", () => {
  it("devuelve 200 active sin Set-Cookie", async () => {
    const { app, confirmExecute } = createTestApp();

    const response = await request(app)
      .post("/api/v1/registrations/confirmations")
      .send({ token: "token-de-confirmacion" });

    expect(response.status).toBe(200);
    expect(response.body).toEqual({ status: "active" });
    expect(response.headers["set-cookie"]).toBeUndefined();
    expect(confirmExecute).toHaveBeenCalledWith({
      token: "token-de-confirmacion",
      requestId: expect.any(String),
    });
  });

  it.each([
    [new ConfirmationTokenInvalidError(), 404, "CONFIRMATION_TOKEN_INVALID"],
    [
      new ConfirmationTokenAlreadyUsedError(),
      409,
      "CONFIRMATION_TOKEN_ALREADY_USED",
    ],
  ])("mapea %s a %i %s", async (error, status, code) => {
    const { app, confirmExecute } = createTestApp();
    confirmExecute.mockRejectedValue(error);

    const response = await request(app)
      .post("/api/v1/registrations/confirmations")
      .send({ token: "token" });

    expect(response.status).toBe(status);
    expect(response.body.error.code).toBe(code);
    expect(response.body.error.details).toEqual([]);
  });

  it("valida el token requerido y el JSON mal formado", async () => {
    const { app, confirmExecute } = createTestApp();

    const missing = await request(app)
      .post("/api/v1/registrations/confirmations")
      .send({});
    expect(missing.status).toBe(422);
    expect(missing.body.error.details).toEqual([
      expect.objectContaining({ field: "body.token", code: "REQUIRED_FIELD" }),
    ]);

    const malformed = await request(app)
      .post("/api/v1/registrations/confirmations")
      .set("Content-Type", "application/json")
      .send("{");
    expect(malformed.status).toBe(400);
    expect(malformed.body.error.code).toBe("BAD_REQUEST");
    expect(confirmExecute).not.toHaveBeenCalled();
  });
});

describe("documentación OpenAPI", () => {
  it("/openapi.json sirve un documento equivalente a packages/contracts/openapi.yaml", async () => {
    const { app } = createTestApp();
    const yamlPath = path.resolve(
      process.cwd(),
      "../../packages/contracts/openapi.yaml",
    );
    const expected = parseYaml(readFileSync(yamlPath, "utf8")) as unknown;

    const response = await request(app).get("/openapi.json");

    expect(response.status).toBe(200);
    expect(response.body).toEqual(expected);
  });

  it("/reference sirve Scalar fuera de /api/v1", async () => {
    const { app } = createTestApp();

    const response = await request(app).get("/reference");

    expect(response.status).toBe(200);
    expect(response.headers["content-type"]).toContain("text/html");
    expect(response.text.toLowerCase()).toContain("scalar");
  });
});
