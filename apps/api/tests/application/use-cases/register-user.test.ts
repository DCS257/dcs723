import { describe, expect, it, vi } from "vitest";

import {
  CaptchaProviderUnavailableError,
  CaptchaVerificationFailedError,
  EmailDeliveryFailedError,
} from "../../../src/application/errors/registration-errors.js";
import {
  buildConfirmationUrl,
  RegisterUser,
  type RegisterUserDependencies,
  type RegisterUserInput,
} from "../../../src/application/use-cases/register-user.js";
import { User } from "../../../src/domain/aggregates/user.js";
import {
  EmailAlreadyRegisteredError,
  InvalidEmailError,
  InvalidLanguageError,
  PasswordConfirmationMismatchError,
  PasswordPolicyViolationError,
} from "../../../src/domain/errors/registration-errors.js";
import type { UserRepository } from "../../../src/domain/ports/user-repository.js";
import { createCapturingLogger } from "../../doubles/capturing-logger.js";

const NOW = new Date("2026-12-17T10:00:00.000Z");
const TOKEN = "token-secreto/1+a";
const TOKEN_HASH = "0123456789abcdef".repeat(4);

const validInput = (): RegisterUserInput => ({
  email: "Usuario@Example.com",
  password: "Clave#2026",
  passwordConfirmation: "Clave#2026",
  language: "en",
  captchaToken: "captcha-token",
  ipAddress: "192.0.2.10",
  requestId: "req-1",
});

interface Harness {
  deps: RegisterUserDependencies;
  loggerEntries: ReturnType<typeof createCapturingLogger>["entries"];
  repository: {
    findByEmail: ReturnType<typeof vi.fn>;
    findByConfirmationTokenHash: ReturnType<typeof vi.fn>;
    save: ReturnType<typeof vi.fn>;
    deletePendingById: ReturnType<typeof vi.fn>;
    confirmById: ReturnType<typeof vi.fn>;
  };
  passwordHasher: {
    hash: ReturnType<typeof vi.fn>;
    verify: ReturnType<typeof vi.fn>;
  };
  captchaVerifier: { verify: ReturnType<typeof vi.fn> };
  emailSender: { sendConfirmationEmail: ReturnType<typeof vi.fn> };
  tokenGenerator: {
    generate: ReturnType<typeof vi.fn>;
    hashToken: ReturnType<typeof vi.fn>;
  };
}

const createHarness = (
  overrides: Partial<RegisterUserDependencies> = {},
): Harness => {
  const captured = createCapturingLogger();
  const repository: Harness["repository"] = {
    findByEmail: vi.fn().mockResolvedValue(null),
    findByConfirmationTokenHash: vi.fn().mockResolvedValue(null),
    save: vi.fn(async (user: User) =>
      User.reconstitute({
        ...user.toSnapshot(),
        id: "user-id-1",
      }),
    ),
    deletePendingById: vi.fn().mockResolvedValue(true),
    confirmById: vi.fn().mockResolvedValue(true),
  };
  const passwordHasher = {
    hash: vi.fn().mockResolvedValue("$scrypt$stored-hash"),
    verify: vi.fn().mockResolvedValue(true),
  };
  const captchaVerifier = {
    verify: vi.fn().mockResolvedValue({ isValid: true }),
  };
  const emailSender = {
    sendConfirmationEmail: vi.fn().mockResolvedValue(undefined),
  };
  const tokenGenerator = {
    generate: vi.fn().mockReturnValue({
      token: TOKEN,
      tokenHash: TOKEN_HASH,
    }),
    hashToken: vi.fn().mockReturnValue(TOKEN_HASH),
  };

  const deps: RegisterUserDependencies = {
    userRepository: repository as unknown as UserRepository,
    passwordHasher,
    captchaVerifier,
    emailSender,
    confirmationTokenGenerator: tokenGenerator,
    clock: { now: () => NOW },
    logger: captured.logger,
    appPublicUrl: "https://app.example.test/",
    ...overrides,
  };

  return {
    deps,
    loggerEntries: captured.entries,
    repository,
    passwordHasher,
    captchaVerifier,
    emailSender,
    tokenGenerator,
  };
};

describe("RegisterUser", () => {
  it("crea una cuenta pending trader, envía el correo en el idioma y no crea sesión", async () => {
    const harness = createHarness();
    const useCase = new RegisterUser(harness.deps);

    const result = await useCase.execute(validInput());

    expect(result).toEqual({ status: "pending" });
    expect(harness.repository.findByEmail).toHaveBeenCalledWith(
      "Usuario@Example.com",
    );
    expect(harness.passwordHasher.hash).toHaveBeenCalledTimes(1);
    expect(harness.passwordHasher.hash).toHaveBeenCalledWith("Clave#2026");
    expect(harness.tokenGenerator.generate).toHaveBeenCalledTimes(1);

    const saved = harness.repository.save.mock.calls[0]?.[0] as User;
    expect(saved.status).toBe("pending");
    expect(saved.userType).toBe("trader");
    expect(saved.email).toBe("Usuario@Example.com");
    expect(saved.passwordHash).toBe("$scrypt$stored-hash");
    expect(saved.confirmationTokenHash).toBe(TOKEN_HASH);
    expect(saved.createdAt).toEqual(NOW);

    expect(harness.emailSender.sendConfirmationEmail).toHaveBeenCalledWith({
      to: "Usuario@Example.com",
      confirmationUrl: `https://app.example.test/confirm-email?token=${encodeURIComponent(TOKEN)}`,
      language: "en",
    });

    const serializedLogs = JSON.stringify(harness.loggerEntries);
    expect(serializedLogs).not.toContain("Clave#2026");
    expect(serializedLogs).not.toContain(TOKEN);
    expect(serializedLogs).not.toContain("Usuario@Example.com");
    expect(harness.loggerEntries).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          level: "info",
          message: "registration_created",
          meta: expect.objectContaining({ requestId: "req-1", id: "user-id-1" }),
        }),
      ]),
    );
    expect(Object.keys(result)).toEqual(["status"]);
  });

  it("envía el correo en español cuando language es es", async () => {
    const harness = createHarness();
    const useCase = new RegisterUser(harness.deps);

    await useCase.execute({ ...validInput(), language: "es" });

    expect(harness.emailSender.sendConfirmationEmail).toHaveBeenCalledWith(
      expect.objectContaining({ language: "es" }),
    );
  });

  it.each(["pending", "active"] as const)(
    "rechaza con el mismo error genérico un correo existente %s",
    async (status) => {
      const harness = createHarness();
      const existing = User.reconstitute({
        id: "existing-id",
        email: "Usuario@Example.com",
        passwordHash: "$scrypt$hash",
        userType: "trader",
        status,
        confirmationTokenHash: TOKEN_HASH,
        confirmationTokenUsedAt: status === "active" ? NOW : null,
        createdAt: NOW,
        updatedAt: NOW,
      });
      harness.repository.findByEmail.mockResolvedValue(existing);
      const useCase = new RegisterUser(harness.deps);

      let capturedError: unknown;
      try {
        await useCase.execute(validInput());
      } catch (error) {
        capturedError = error;
      }

      expect(capturedError).toBeInstanceOf(EmailAlreadyRegisteredError);
      expect((capturedError as Error).message).toBe(
        "No se pudo completar el registro",
      );
      expect(harness.passwordHasher.hash).not.toHaveBeenCalled();
      expect(harness.repository.save).not.toHaveBeenCalled();
      expect(harness.emailSender.sendConfirmationEmail).not.toHaveBeenCalled();
      expect(harness.loggerEntries).toEqual(
        expect.arrayContaining([
          expect.objectContaining({
            level: "warn",
            message: "registration_rejected",
          }),
        ]),
      );
    },
  );

  it("rechaza CAPTCHA inválido sin consultar unicidad ni crear cuenta", async () => {
    const harness = createHarness();
    harness.captchaVerifier.verify.mockResolvedValue({
      isValid: false,
      errorCodes: ["timeout-or-duplicate"],
    });
    const useCase = new RegisterUser(harness.deps);

    await expect(useCase.execute(validInput())).rejects.toBeInstanceOf(
      CaptchaVerificationFailedError,
    );
    expect(harness.repository.findByEmail).not.toHaveBeenCalled();
    expect(harness.repository.save).not.toHaveBeenCalled();
  });

  it("propaga CAPTCHA no disponible (fail-closed) sin crear cuenta", async () => {
    const harness = createHarness();
    harness.captchaVerifier.verify.mockRejectedValue(
      new CaptchaProviderUnavailableError(),
    );
    const useCase = new RegisterUser(harness.deps);

    await expect(useCase.execute(validInput())).rejects.toBeInstanceOf(
      CaptchaProviderUnavailableError,
    );
    expect(harness.repository.findByEmail).not.toHaveBeenCalled();
    expect(harness.repository.save).not.toHaveBeenCalled();
  });

  it.each([undefined, "", "fr", "ES"])(
    "rechaza idioma ausente o inválido %p sin crear cuenta",
    async (language) => {
      const harness = createHarness();
      const useCase = new RegisterUser(harness.deps);

      await expect(
        useCase.execute({ ...validInput(), language }),
      ).rejects.toBeInstanceOf(InvalidLanguageError);
      expect(harness.captchaVerifier.verify).not.toHaveBeenCalled();
      expect(harness.repository.findByEmail).not.toHaveBeenCalled();
      expect(harness.repository.save).not.toHaveBeenCalled();
    },
  );

  it("rechaza correo inválido, contraseña inválida y confirmación distinta", async () => {
    const harness = createHarness();
    const useCase = new RegisterUser(harness.deps);

    await expect(
      useCase.execute({ ...validInput(), email: "no-es-correo" }),
    ).rejects.toBeInstanceOf(InvalidEmailError);
    await expect(
      useCase.execute({ ...validInput(), password: "debil" }),
    ).rejects.toBeInstanceOf(PasswordPolicyViolationError);
    await expect(
      useCase.execute({
        ...validInput(),
        passwordConfirmation: "Otra#2026",
      }),
    ).rejects.toBeInstanceOf(PasswordConfirmationMismatchError);
    expect(harness.repository.save).not.toHaveBeenCalled();
  });

  it("compensa el alta y lanza EmailDeliveryFailedError si falla el envío", async () => {
    const harness = createHarness();
    harness.emailSender.sendConfirmationEmail.mockRejectedValue(
      new Error("SMTP caído"),
    );
    const useCase = new RegisterUser(harness.deps);

    await expect(useCase.execute(validInput())).rejects.toBeInstanceOf(
      EmailDeliveryFailedError,
    );
    expect(harness.repository.deletePendingById).toHaveBeenCalledWith(
      "user-id-1",
    );
    expect(harness.loggerEntries).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          level: "error",
          message: "registration_email_failed",
          meta: expect.objectContaining({
            id: "user-id-1",
            requestId: "req-1",
          }),
        }),
      ]),
    );
    const serializedLogs = JSON.stringify(harness.loggerEntries);
    expect(serializedLogs).not.toContain("Clave#2026");
    expect(serializedLogs).not.toContain(TOKEN);
  });

  it("registra error con id y requestId si falla la compensación", async () => {
    const harness = createHarness();
    harness.emailSender.sendConfirmationEmail.mockRejectedValue(
      new Error("SMTP caído"),
    );
    harness.repository.deletePendingById.mockRejectedValue(
      new Error("BD caída"),
    );
    const useCase = new RegisterUser(harness.deps);

    await expect(useCase.execute(validInput())).rejects.toBeInstanceOf(
      EmailDeliveryFailedError,
    );
    expect(harness.loggerEntries).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          level: "error",
          message: "registration_compensation_failed",
          meta: expect.objectContaining({
            id: "user-id-1",
            requestId: "req-1",
          }),
        }),
      ]),
    );
  });

  it("traduce la violación UNIQUE concurrente a correo ya registrado", async () => {
    const harness = createHarness();
    harness.repository.save.mockRejectedValue(new EmailAlreadyRegisteredError());
    const useCase = new RegisterUser(harness.deps);

    await expect(useCase.execute(validInput())).rejects.toBeInstanceOf(
      EmailAlreadyRegisteredError,
    );
    expect(harness.emailSender.sendConfirmationEmail).not.toHaveBeenCalled();
    expect(harness.loggerEntries).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          level: "warn",
          message: "registration_rejected",
        }),
      ]),
    );
  });

  it("construye confirmationUrl con la base normalizada y token URL-encoded", () => {
    expect(buildConfirmationUrl("https://app.example.test///", "a/b+c?")).toBe(
      "https://app.example.test/confirm-email?token=a%2Fb%2Bc%3F",
    );
  });
});
