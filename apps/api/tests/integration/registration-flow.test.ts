import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import http from "node:http";
import type { AddressInfo } from "node:net";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { isValidEmail } from "@dcs723/contracts/registration-validation";
import { Pool } from "pg";
import request from "supertest";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";

import { createApp } from "../../src/app.js";
import type { CaptchaVerifier } from "../../src/application/ports/captcha-verifier.js";
import type { Clock } from "../../src/application/ports/clock.js";
import type { PasswordHasher } from "../../src/application/ports/password-hasher.js";
import { ConfirmEmail } from "../../src/application/use-cases/confirm-email.js";
import { RegisterUser } from "../../src/application/use-cases/register-user.js";
import { GoogleRecaptchaVerifier } from "../../src/infrastructure/captcha/google-recaptcha-verifier.js";
import {
  NodemailerEmailSender,
  type OutgoingMail,
} from "../../src/infrastructure/email/nodemailer-email-sender.js";
import { PgRegistrationRateLimiter } from "../../src/infrastructure/persistence/pg-registration-rate-limiter.js";
import { PgUserRepository } from "../../src/infrastructure/persistence/pg-user-repository.js";
import { NodeConfirmationTokenGenerator } from "../../src/infrastructure/security/node-confirmation-token-generator.js";
import { ScryptPasswordHasher } from "../../src/infrastructure/security/scrypt-password-hasher.js";
import { createSilentLogger } from "../doubles/silent-logger.js";
import {
  TEST_DATABASE_URL,
  resetAndMigrate,
  truncateRegistrationTables,
} from "./support/integration-database.js";

interface UserRowSnapshot {
  id: string;
  email: string;
  password_hash: string;
  user_type: string;
  status: string;
  confirmation_token_hash: string;
  confirmation_token_used_at: Date | null;
  created_at: Date;
  updated_at: Date;
}

interface HarnessOptions {
  passwordHasher?: PasswordHasher;
  captchaVerifier?: CaptchaVerifier;
  failSmtp?: boolean;
  now?: Date;
  nodeEnv?: "development" | "test" | "staging" | "production";
  trustProxy?: boolean | number | string;
}

const BASE_TIME = new Date("2026-12-17T10:00:00.000Z");
const APP_PUBLIC_URL = "https://app.example.test";

const fastPasswordHasher: PasswordHasher = {
  hash: async () => "$scrypt$N=32768,r=8,p=3$c2FsdA$ZGVyaXZhZG8",
  verify: async () => true,
};

const validBody = (overrides: Record<string, unknown> = {}) => ({
  email: "usuario@example.com",
  password: "Clave#2026",
  passwordConfirmation: "Clave#2026",
  language: "es",
  captchaToken: "captcha-valido",
  ...overrides,
});

const createHarness = (pool: Pool, options: HarnessOptions = {}) => {
  const mailbox: OutgoingMail[] = [];
  let currentTime = (options.now ?? BASE_TIME).getTime();
  const clock: Clock = {
    now: () => new Date(currentTime),
  };
  const emailSender = new NodemailerEmailSender({
    host: "smtp.example.test",
    port: 587,
    secure: false,
    requireTls: true,
    user: "smtp-user",
    password: "smtp-password",
    mailFrom: "no-reply@example.test",
    timeoutMs: 1000,
    logger: createSilentLogger(),
    transport: {
      sendMail: async (message) => {
        if (options.failSmtp === true) {
          throw new Error("SMTP no disponible");
        }
        mailbox.push(message);
        return { messageId: "test-message" };
      },
    },
  });
  const captchaVerifier: CaptchaVerifier = options.captchaVerifier ?? {
    verify: async (input) =>
      input.token === "captcha-invalido"
        ? { isValid: false, errorCodes: ["invalid-input-response"] }
        : { isValid: true },
  };
  const tokenGenerator = new NodeConfirmationTokenGenerator();
  const userRepository = new PgUserRepository(pool);
  const rateLimiter = new PgRegistrationRateLimiter({ pool, clock });
  const logger = createSilentLogger();
  const registerUser = new RegisterUser({
    userRepository,
    passwordHasher: options.passwordHasher ?? fastPasswordHasher,
    captchaVerifier,
    emailSender,
    confirmationTokenGenerator: tokenGenerator,
    clock,
    logger,
    appPublicUrl: APP_PUBLIC_URL,
  });
  const confirmEmail = new ConfirmEmail({
    userRepository,
    confirmationTokenGenerator: tokenGenerator,
    clock,
    logger,
  });
  const app = createApp({
    corsOrigin: APP_PUBLIC_URL,
    logger,
    nodeEnv: options.nodeEnv ?? "test",
    trustProxy: options.trustProxy ?? "loopback",
    registrations: { registerUser, confirmEmail, rateLimiter },
  });
  return {
    app,
    mailbox,
    setNow: (date: Date): void => {
      currentTime = date.getTime();
    },
  };
};

type Harness = ReturnType<typeof createHarness>;

const postRegistration = (
  harness: Harness,
  body: unknown,
  ipAddress: string,
) =>
  request(harness.app)
    .post("/api/v1/registrations")
    .set("X-Forwarded-For", ipAddress)
    .send(body as object);

const postConfirmation = (harness: Harness, token: string) =>
  request(harness.app)
    .post("/api/v1/registrations/confirmations")
    .send({ token });

const extractToken = (message: OutgoingMail): string => {
  const match =
    /https:\/\/app\.example\.test\/confirm-email\?token=([^\s<>"']+)/.exec(
      message.text,
    );
  if (match?.[1] === undefined) {
    throw new Error("El correo capturado no contiene el enlace de confirmación");
  }
  return decodeURIComponent(match[1]);
};

const lastMail = (harness: Harness): OutgoingMail => {
  const message = harness.mailbox.at(-1);
  if (message === undefined) {
    throw new Error("No se envió ningún correo");
  }
  return message;
};

const getUserRow = async (
  pool: Pool,
  email: string,
): Promise<UserRowSnapshot | undefined> => {
  const result = await pool.query<UserRowSnapshot>(
    `SELECT id, email, password_hash, user_type, status,
            confirmation_token_hash, confirmation_token_used_at,
            created_at, updated_at
       FROM users
      WHERE email = $1`,
    [email],
  );
  return result.rows[0];
};

const countUsers = async (pool: Pool): Promise<number> => {
  const result = await pool.query<{ count: number }>(
    "SELECT COUNT(*)::int AS count FROM users",
  );
  return result.rows[0]?.count ?? 0;
};

const registerPending = async (
  harness: Harness,
  email: string,
  ipAddress: string,
  language = "es",
): Promise<string> => {
  const response = await postRegistration(
    harness,
    validBody({ email, language }),
    ipAddress,
  );
  expect(response.status).toBe(201);
  return extractToken(lastMail(harness));
};

const parseStoredHash = (hash: string) => {
  const match =
    /^\$scrypt\$N=(\d+),r=(\d+),p=(\d+)\$([A-Za-z0-9_-]+)\$([A-Za-z0-9_-]+)$/.exec(
      hash,
    );
  if (match === null) {
    throw new Error(`Formato de hash inesperado: ${hash}`);
  }
  return {
    N: Number(match[1]),
    r: Number(match[2]),
    p: Number(match[3]),
    salt: match[4],
    derivedKey: match[5],
  };
};

describe("flujo de registro contra PostgreSQL real y HTTP (SPEC-001)", () => {
  const pool = new Pool({ connectionString: TEST_DATABASE_URL });

  beforeAll(async () => {
    await resetAndMigrate(TEST_DATABASE_URL);
  });

  beforeEach(async () => {
    await truncateRegistrationTables(pool);
  });

  afterAll(async () => {
    await pool.end();
  });

  it("CA-1: alta válida crea la cuenta pending/trader con hash, envía el correo en es/en y no crea sesión", async () => {
    const harness = createHarness(pool, {
      passwordHasher: new ScryptPasswordHasher(),
    });

    const esResponse = await postRegistration(
      harness,
      validBody({ email: "ana@example.com", language: "es" }),
      "192.0.2.10",
    );
    expect(esResponse.status).toBe(201);
    expect(esResponse.body).toEqual({ status: "pending" });
    expect(esResponse.headers["set-cookie"]).toBeUndefined();

    expect(harness.mailbox).toHaveLength(1);
    const esMail = lastMail(harness);
    expect(esMail.to).toBe("ana@example.com");
    expect(esMail.subject).toBe("Confirma tu correo en DCSTrader");
    expect(esMail.text).toContain("Hola:");
    expect(esMail.text).not.toContain("Clave#2026");
    expect(esMail.text.toLowerCase()).not.toContain("reenv");
    expect(esMail.html).toContain(`${APP_PUBLIC_URL}/confirm-email?token=`);

    const token = extractToken(esMail);
    const row = await getUserRow(pool, "ana@example.com");
    expect(row).toBeDefined();
    expect(row?.status).toBe("pending");
    expect(row?.user_type).toBe("trader");
    expect(row?.password_hash).toMatch(/^\$scrypt\$N=32768,r=8,p=3\$/);
    expect(row?.password_hash).not.toContain("Clave#2026");
    expect(row?.confirmation_token_hash).toBe(
      createHash("sha256").update(token).digest("hex"),
    );
    expect(row?.confirmation_token_hash).not.toBe(token);
    expect(row?.confirmation_token_used_at).toBeNull();

    const enResponse = await postRegistration(
      harness,
      validBody({ email: "bob@example.com", language: "en" }),
      "192.0.2.11",
    );
    expect(enResponse.status).toBe(201);
    expect(harness.mailbox).toHaveLength(2);
    const enMail = lastMail(harness);
    expect(enMail.to).toBe("bob@example.com");
    expect(enMail.subject).toBe("Confirm your email on DCSTrader");
    expect(enMail.text).toContain("Hello,");
    expect(enMail.text.toLowerCase()).not.toContain("resend");

    const confirmResponse = await postConfirmation(harness, token);
    expect(confirmResponse.status).toBe(200);
    expect(confirmResponse.body).toEqual({ status: "active" });
    expect(confirmResponse.headers["set-cookie"]).toBeUndefined();
    const confirmed = await getUserRow(pool, "ana@example.com");
    expect(confirmed?.status).toBe("active");
    expect(confirmed?.confirmation_token_used_at).not.toBeNull();
  });

  it("CA-2: rechaza correos fuera de la regla pragmática sin recortar espacios ni crear cuenta", async () => {
    const harness = createHarness(pool);
    const invalidEmails = [
      " ana@example.com",
      "ana@example.com ",
      "ana ruiz@example.com",
      "ana@@example.com",
      "ana@example",
      `${"a".repeat(65)}@example.com`,
      `${"a".repeat(60)}@${"b".repeat(190)}.com`,
    ];
    let index = 0;
    for (const email of invalidEmails) {
      index += 1;
      expect(isValidEmail(email)).toBe(false);
      const response = await postRegistration(
        harness,
        validBody({ email }),
        `192.0.2.${20 + index}`,
      );
      expect(response.status).toBe(422);
      expect(response.body.error.code).toBe("VALIDATION_ERROR");
      expect(response.body.error.details).toEqual(
        expect.arrayContaining([
          expect.objectContaining({
            field: "body.email",
            code: "INVALID_EMAIL_FORMAT",
          }),
        ]),
      );
    }
    expect(await countUsers(pool)).toBe(0);
    expect(harness.mailbox).toHaveLength(0);

    const emailAtLimit = `${"a".repeat(64)}@${"b".repeat(63)}.${"c".repeat(63)}.${"d".repeat(57)}.com`;
    expect(emailAtLimit).toHaveLength(254);
    expect(isValidEmail(emailAtLimit)).toBe(true);
    const accepted = await postRegistration(
      harness,
      validBody({ email: emailAtLimit }),
      "192.0.2.30",
    );
    expect(accepted.status).toBe(201);

    const emailOverLimit = `${"a".repeat(64)}@${"b".repeat(63)}.${"c".repeat(63)}.${"d".repeat(58)}.com`;
    expect(emailOverLimit).toHaveLength(255);
    expect(isValidEmail(emailOverLimit)).toBe(false);
    const rejected = await postRegistration(
      harness,
      validBody({ email: emailOverLimit }),
      "192.0.2.31",
    );
    expect(rejected.status).toBe(422);
    expect(rejected.body.error.details).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          field: "body.email",
          code: "INVALID_EMAIL_FORMAT",
        }),
      ]),
    );
  });

  it("CA-3 y CA-4: correo activo y pendiente producen el mismo 409 genérico, sin crear cuenta ni reenviar", async () => {
    const harness = createHarness(pool);

    const first = await postRegistration(
      harness,
      validBody({ email: "dup@example.com" }),
      "192.0.2.40",
    );
    expect(first.status).toBe(201);

    const pendingDuplicate = await postRegistration(
      harness,
      validBody({ email: "dup@example.com" }),
      "192.0.2.41",
    );
    expect(pendingDuplicate.status).toBe(409);
    expect(pendingDuplicate.headers["set-cookie"]).toBeUndefined();
    expect(pendingDuplicate.body).toEqual({
      error: {
        code: "REGISTRATION_REJECTED",
        message: "No se pudo completar el registro",
        details: [],
      },
    });

    const token = extractToken(lastMail(harness));
    const confirmed = await postConfirmation(harness, token);
    expect(confirmed.status).toBe(200);

    const activeDuplicate = await postRegistration(
      harness,
      validBody({ email: "dup@example.com" }),
      "192.0.2.42",
    );
    expect(activeDuplicate.status).toBe(409);
    expect(activeDuplicate.body).toEqual(pendingDuplicate.body);
    expect(await countUsers(pool)).toBe(1);
    expect(harness.mailbox).toHaveLength(1);
  });

  it("CA-5: la comparación del correo es literal (mayúsculas distintas) y los espacios no se recortan", async () => {
    const harness = createHarness(pool);

    const lower = await postRegistration(
      harness,
      validBody({ email: "usuario@example.com" }),
      "192.0.2.50",
    );
    expect(lower.status).toBe(201);

    const upper = await postRegistration(
      harness,
      validBody({ email: "Usuario@example.com" }),
      "192.0.2.51",
    );
    expect(upper.status).toBe(201);
    expect(await countUsers(pool)).toBe(2);
    expect((await getUserRow(pool, "usuario@example.com"))?.email).toBe(
      "usuario@example.com",
    );
    expect((await getUserRow(pool, "Usuario@example.com"))?.email).toBe(
      "Usuario@example.com",
    );

    const withSpaces = await postRegistration(
      harness,
      validBody({ email: " usuario@example.com " }),
      "192.0.2.52",
    );
    expect(withSpaces.status).toBe(422);
    expect(withSpaces.body.error.details).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          field: "body.email",
          code: "INVALID_EMAIL_FORMAT",
        }),
      ]),
    );
    expect(await countUsers(pool)).toBe(2);
  });

  it("CA-6: rechaza contraseñas de 7/16 o sin alguna clase exigida y acepta los límites 8 y 15", async () => {
    const harness = createHarness(pool);
    const invalidPasswords = [
      "Ab1#567",
      "Ab1#567890123456",
      "ab1#5678",
      "AB1#5678",
      "Abc#defg",
      "Abcdefg1",
      "Abcdef1 ",
    ];
    let port = 60;
    for (const password of invalidPasswords) {
      const response = await postRegistration(
        harness,
        validBody({
          email: `pw${port}@example.com`,
          password,
          passwordConfirmation: password,
        }),
        `192.0.2.${port}`,
      );
      port += 1;
      expect(response.status).toBe(422);
      expect(response.body.error.code).toBe("VALIDATION_ERROR");
      expect(response.body.error.details).toEqual([
        expect.objectContaining({
          field: "body.password",
          code: "PASSWORD_POLICY",
        }),
      ]);
    }
    expect(await countUsers(pool)).toBe(0);

    for (const password of ["Ab1#5678", "Ab1#56789012345"]) {
      const response = await postRegistration(
        harness,
        validBody({
          email: `pw-ok-${port}@example.com`,
          password,
          passwordConfirmation: password,
        }),
        `192.0.2.${port}`,
      );
      port += 1;
      expect(response.status).toBe(201);
    }
    expect(await countUsers(pool)).toBe(2);
  });

  it("CA-7: rechaza la confirmación de contraseña distinta", async () => {
    const harness = createHarness(pool);
    const response = await postRegistration(
      harness,
      validBody({
        email: "mismatch@example.com",
        password: "Clave#2026",
        passwordConfirmation: "Clave#2027",
      }),
      "192.0.2.70",
    );
    expect(response.status).toBe(422);
    expect(response.body.error.code).toBe("VALIDATION_ERROR");
    expect(response.body.error.details).toEqual([
      expect.objectContaining({
        field: "body.passwordConfirmation",
        code: "PASSWORD_CONFIRMATION_MISMATCH",
      }),
    ]);
    expect(await countUsers(pool)).toBe(0);
  });

  it("CA-9: el servidor rechaza CAPTCHA ausente o inválido aunque el cliente lo marque como superado", async () => {
    const harness = createHarness(pool);

    const missing = await postRegistration(
      harness,
      validBody({ email: "captcha0@example.com", captchaToken: "" }),
      "192.0.2.80",
    );
    expect(missing.status).toBe(422);
    expect(missing.body.error.code).toBe("VALIDATION_ERROR");
    expect(missing.body.error.details).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          field: "body.captchaToken",
          code: "CAPTCHA_INVALID",
        }),
      ]),
    );

    const invalid = await postRegistration(
      harness,
      validBody({ email: "captcha1@example.com", captchaToken: "captcha-invalido" }),
      "192.0.2.81",
    );
    expect(invalid.status).toBe(422);
    expect(invalid.body.error.details).toEqual([
      expect.objectContaining({
        field: "body.captchaToken",
        code: "CAPTCHA_INVALID",
      }),
    ]);
    expect(await countUsers(pool)).toBe(0);
    expect(harness.mailbox).toHaveLength(0);
  });

  it("CA-9: GoogleRecaptchaVerifier verificado contra siteverify (stub HTTP) acepta y rechaza en el flujo HTTP", async () => {
    const tokens = new Map<string, { success: boolean; errorCodes?: string[] }>([
      ["captcha-bueno", { success: true }],
      [
        "captcha-malo",
        { success: false, errorCodes: ["timeout-or-duplicate"] },
      ],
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
      const rejected = await postRegistration(
        harness,
        validBody({ email: "captcha-bad@example.com", captchaToken: "captcha-malo" }),
        "192.0.2.82",
      );
      expect(rejected.status).toBe(422);
      expect(rejected.body.error.details).toEqual([
        expect.objectContaining({
          field: "body.captchaToken",
          code: "CAPTCHA_INVALID",
        }),
      ]);

      const accepted = await postRegistration(
        harness,
        validBody({ email: "captcha-good@example.com", captchaToken: "captcha-bueno" }),
        "192.0.2.83",
      );
      expect(accepted.status).toBe(201);

      const unavailable = await postRegistration(
        harness,
        validBody({
          email: "captcha-down@example.com",
          captchaToken: "captcha-proveedor-caido",
        }),
        "192.0.2.84",
      );
      expect(unavailable.status).toBe(503);
      expect(unavailable.body.error.code).toBe("CAPTCHA_UNAVAILABLE");
      expect(unavailable.body.error.details).toEqual([]);
      expect(await countUsers(pool)).toBe(1);
    } finally {
      await new Promise<void>((resolve) => {
        server.closeAllConnections?.();
        server.close(() => resolve());
      });
    }
  });

  it("CA-10: el sexto intento en 15 minutos desde la misma IP se rechaza con 429 y Retry-After", async () => {
    const harness = createHarness(pool);
    const ipAddress = "192.0.2.90";

    for (let index = 0; index < 5; index += 1) {
      const response = await postRegistration(
        harness,
        validBody({ email: `rl-ip-${index}@example.com` }),
        ipAddress,
      );
      expect(response.status).toBe(201);
    }

    const blocked = await postRegistration(
      harness,
      validBody({ email: "rl-ip-5@example.com" }),
      ipAddress,
    );
    expect(blocked.status).toBe(429);
    expect(blocked.body).toEqual({
      error: {
        code: "RATE_LIMIT_EXCEEDED",
        message: "Demasiados intentos. Inténtalo de nuevo más tarde",
        details: [],
      },
    });
    expect(blocked.headers["retry-after"]).toMatch(/^\d+$/);
    expect(Number(blocked.headers["retry-after"])).toBeGreaterThan(0);
    expect(await countUsers(pool)).toBe(5);
    expect(harness.mailbox).toHaveLength(5);
  });

  it("CA-10: el límite se aplica también por correo aunque la IP sea distinta", async () => {
    const harness = createHarness(pool);
    const email = "rl-email@example.com";

    for (let index = 0; index < 5; index += 1) {
      const response = await postRegistration(
        harness,
        validBody({ email }),
        `192.0.2.${100 + index}`,
      );
      expect([201, 409]).toContain(response.status);
    }

    const blocked = await postRegistration(
      harness,
      validBody({ email }),
      "192.0.2.105",
    );
    expect(blocked.status).toBe(429);
    expect(blocked.body.error.code).toBe("RATE_LIMIT_EXCEEDED");
    expect(blocked.body.error.details).toEqual([]);
    expect(await countUsers(pool)).toBe(1);
    expect(harness.mailbox).toHaveLength(1);
  });

  it("CA-10: tras 15 minutos la ventana se renueva y el intento vuelve a permitirse", async () => {
    const harness = createHarness(pool, { now: BASE_TIME });
    const ipAddress = "192.0.2.110";

    for (let index = 0; index < 5; index += 1) {
      const response = await postRegistration(
        harness,
        validBody({ email: `rl-window-${index}@example.com` }),
        ipAddress,
      );
      expect(response.status).toBe(201);
    }
    const blocked = await postRegistration(
      harness,
      validBody({ email: "rl-window-5@example.com" }),
      ipAddress,
    );
    expect(blocked.status).toBe(429);

    harness.setNow(
      new Date(BASE_TIME.getTime() + 15 * 60 * 1000 + 1000),
    );
    const allowedAgain = await postRegistration(
      harness,
      validBody({ email: "rl-window-6@example.com" }),
      ipAddress,
    );
    expect(allowedAgain.status).toBe(201);
  });

  it("CA-11: un token válido activa la cuenta pending->active sin iniciar sesión ni crear cookie", async () => {
    const harness = createHarness(pool);
    const token = await registerPending(
      harness,
      "confirm@example.com",
      "192.0.2.120",
    );

    const response = await postConfirmation(harness, token);
    expect(response.status).toBe(200);
    expect(response.body).toEqual({ status: "active" });
    expect(response.headers["set-cookie"]).toBeUndefined();

    const row = await getUserRow(pool, "confirm@example.com");
    expect(row?.status).toBe("active");
    expect(row?.confirmation_token_used_at).toBeInstanceOf(Date);
    expect(row?.confirmation_token_hash).toBe(
      createHash("sha256").update(token).digest("hex"),
    );
  });

  it("CA-12: un enlace ya utilizado o no válido se rechaza sin cambiar el estado", async () => {
    const harness = createHarness(pool);
    const token = await registerPending(
      harness,
      "reuse@example.com",
      "192.0.2.121",
    );
    expect((await postConfirmation(harness, token)).status).toBe(200);
    const afterFirst = await getUserRow(pool, "reuse@example.com");

    const reused = await postConfirmation(harness, token);
    expect(reused.status).toBe(409);
    expect(reused.body.error.code).toBe("CONFIRMATION_TOKEN_ALREADY_USED");
    expect(reused.body.error.details).toEqual([]);
    const afterReuse = await getUserRow(pool, "reuse@example.com");
    expect(afterReuse?.status).toBe("active");
    expect(afterReuse?.confirmation_token_used_at?.getTime()).toBe(
      afterFirst?.confirmation_token_used_at?.getTime(),
    );

    const invalid = await postConfirmation(harness, "token-inexistente");
    expect(invalid.status).toBe(404);
    expect(invalid.body.error.code).toBe("CONFIRMATION_TOKEN_INVALID");
    const afterInvalid = await getUserRow(pool, "reuse@example.com");
    expect(afterInvalid?.status).toBe("active");
  });

  it("CA-13: un enlace emitido hace mucho tiempo sigue siendo válido la primera vez (sin caducidad)", async () => {
    const harness = createHarness(pool);
    const token = await registerPending(
      harness,
      "old@example.com",
      "192.0.2.122",
    );
    await pool.query(
      "UPDATE users SET created_at = $1, updated_at = $1 WHERE email = $2",
      [new Date("2020-01-01T00:00:00.000Z"), "old@example.com"],
    );
    harness.setNow(new Date("2026-12-17T10:00:00.000Z"));

    const response = await postConfirmation(harness, token);
    expect(response.status).toBe(200);
    expect(response.body).toEqual({ status: "active" });
    expect((await getUserRow(pool, "old@example.com"))?.status).toBe("active");
  });

  it("CA-14: el módulo no expone operación de reenvío del correo de confirmación", async () => {
    const harness = createHarness(pool);
    const resend = await request(harness.app)
      .post("/api/v1/registrations/resend")
      .send({ email: "usuario@example.com" });
    expect(resend.status).toBe(404);
    expect(resend.body.error.code).toBe("NOT_FOUND");

    const confirmResend = await request(harness.app)
      .post("/api/v1/registrations/confirmations/resend")
      .send({ token: "x" });
    expect(confirmResend.status).toBe(404);
  });

  it("CA-15: en producción HTTP redirige a HTTPS y las respuestas incluyen HSTS; la política TLS es >=1.2", async () => {
    const harness = createHarness(pool, {
      nodeEnv: "production",
      trustProxy: "loopback",
    });
    const redirect = await postRegistration(
      harness,
      validBody(),
      "127.0.0.1",
    ).set("Host", "api.example.test");
    expect(redirect.status).toBe(301);
    expect(redirect.headers.location).toBe(
      "https://api.example.test/api/v1/registrations",
    );
    expect(redirect.headers["strict-transport-security"]).toContain(
      "max-age=31536000",
    );

    const secureHealth = await request(harness.app)
      .get("/api/v1/health")
      .set("X-Forwarded-Proto", "https")
      .set("X-Forwarded-For", "127.0.0.1");
    expect(secureHealth.status).toBe(200);
    expect(secureHealth.headers["strict-transport-security"]).toContain(
      "max-age=31536000",
    );
    expect(secureHealth.headers["x-content-type-options"]).toBe("nosniff");
    expect(secureHealth.headers["x-frame-options"]).toBe("DENY");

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

  it("CA-16: almacena scrypt con sal única y parámetros de coste; dos cuentas con la misma contraseña tienen hashes distintos", async () => {
    const harness = createHarness(pool, {
      passwordHasher: new ScryptPasswordHasher(),
    });
    const first = await postRegistration(
      harness,
      validBody({ email: "hash1@example.com" }),
      "192.0.2.130",
    );
    const second = await postRegistration(
      harness,
      validBody({ email: "hash2@example.com" }),
      "192.0.2.131",
    );
    expect(first.status).toBe(201);
    expect(second.status).toBe(201);

    const row1 = await getUserRow(pool, "hash1@example.com");
    const row2 = await getUserRow(pool, "hash2@example.com");
    if (row1 === undefined || row2 === undefined) {
      throw new Error("No se encontraron las cuentas creadas");
    }
    const hash1 = row1.password_hash;
    const hash2 = row2.password_hash;
    expect(hash1).not.toBe(hash2);
    expect(hash1).not.toContain("Clave#2026");
    const parsed1 = parseStoredHash(hash1);
    const parsed2 = parseStoredHash(hash2);
    expect(parsed1).toMatchObject({ N: 32768, r: 8, p: 3 });
    expect(parsed2).toMatchObject({ N: 32768, r: 8, p: 3 });
    expect(parsed1.salt).not.toBe(parsed2.salt);

    const verifier = new ScryptPasswordHasher();
    await expect(verifier.verify("Clave#2026", hash1)).resolves.toBe(true);
  });

  it("CA-18: toda alta pública es de tipo trader y no existe funcionalidad de administrador", async () => {
    const harness = createHarness(pool);
    await registerPending(harness, "trader@example.com", "192.0.2.140");
    const row = await getUserRow(pool, "trader@example.com");
    expect(row?.user_type).toBe("trader");

    const adminList = await request(harness.app).get("/api/v1/admin/users");
    expect(adminList.status).toBe(404);
    expect(adminList.body.error.code).toBe("NOT_FOUND");
  });

  it("CA-20: el módulo no ofrece importación desde brókeres ni gestión de operaciones", async () => {
    const harness = createHarness(pool);
    for (const route of [
      "/api/v1/import",
      "/api/v1/brokers/import",
      "/api/v1/operations",
    ]) {
      const response = await request(harness.app).post(route).send({});
      expect(response.status).toBe(404);
      expect(response.body.error.code).toBe("NOT_FOUND");
    }
  });

  it("CA-21: si el envío del correo falla tras crear la cuenta, se compensa y no queda ninguna cuenta pending", async () => {
    const failingHarness = createHarness(pool, { failSmtp: true });
    const failed = await postRegistration(
      failingHarness,
      validBody({ email: "fallo@example.com" }),
      "192.0.2.150",
    );
    expect(failed.status).toBe(503);
    expect(failed.body).toEqual({
      error: {
        code: "EMAIL_DELIVERY_FAILED",
        message: "No se pudo completar el registro. Inténtalo de nuevo",
        details: [],
      },
    });
    expect(failed.headers["set-cookie"]).toBeUndefined();
    expect(await countUsers(pool)).toBe(0);
    expect(failingHarness.mailbox).toHaveLength(0);

    const workingHarness = createHarness(pool);
    const retried = await postRegistration(
      workingHarness,
      validBody({ email: "fallo@example.com" }),
      "192.0.2.151",
    );
    expect(retried.status).toBe(201);
    expect(await countUsers(pool)).toBe(1);
  });

  it("CA-22: idioma ausente o distinto de es/en da 422 LANGUAGE_INVALID; es y en enrutan el correo a ese idioma", async () => {
    const harness = createHarness(pool);
    const withoutLanguage = {
      email: "lang0@example.com",
      password: "Clave#2026",
      passwordConfirmation: "Clave#2026",
      captchaToken: "captcha-valido",
    };
    const malformedLanguages: unknown[] = [withoutLanguage];
    malformedLanguages.push(validBody({ email: "lang1@example.com", language: "" }));
    malformedLanguages.push(validBody({ email: "lang2@example.com", language: "fr" }));

    let index = 0;
    for (const body of malformedLanguages) {
      index += 1;
      const response = await postRegistration(
        harness,
        body,
        `192.0.2.${160 + index}`,
      );
      expect(response.status).toBe(422);
      expect(response.body.error.code).toBe("VALIDATION_ERROR");
      expect(response.body.error.details).toEqual(
        expect.arrayContaining([
          expect.objectContaining({
            field: "body.language",
            code: "LANGUAGE_INVALID",
          }),
        ]),
      );
    }
    expect(await countUsers(pool)).toBe(0);
    expect(harness.mailbox).toHaveLength(0);

    const esResponse = await postRegistration(
      harness,
      validBody({ email: "lang-es@example.com", language: "es" }),
      "192.0.2.163",
    );
    expect(esResponse.status).toBe(201);
    expect(lastMail(harness).subject).toBe("Confirma tu correo en DCSTrader");

    const enResponse = await postRegistration(
      harness,
      validBody({ email: "lang-en@example.com", language: "en" }),
      "192.0.2.164",
    );
    expect(enResponse.status).toBe(201);
    expect(lastMail(harness).subject).toBe("Confirm your email on DCSTrader");
  });
});
