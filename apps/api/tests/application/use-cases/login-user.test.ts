import { describe, expect, it, vi } from "vitest";

import { CaptchaProviderUnavailableError } from "../../../src/application/errors/registration-errors.js";
import type { CaptchaVerificationResult } from "../../../src/application/ports/captcha-verifier.js";
import {
  AccountNotActiveError,
  CsrfTokenInvalidError,
  InvalidCredentialsError,
} from "../../../src/domain/errors/auth-errors.js";
import {
  DUMMY_SCRYPT_HASH,
  LoginUser,
  type LoginUserDependencies,
  type LoginUserInput,
} from "../../../src/application/use-cases/login-user.js";
import { User } from "../../../src/domain/aggregates/user.js";
import type { UserRepository } from "../../../src/domain/ports/user-repository.js";
import { createCapturingLogger } from "../../doubles/capturing-logger.js";
import {
  CSRF_TOKEN,
  SESSION_TOKEN,
  anonymousSession,
  createInMemorySessionRepository,
  tokenHashFor,
} from "../../doubles/auth-fakes.js";

const NOW = new Date("2026-12-18T10:00:00.000Z");
const NEW_SESSION_TOKEN = "N".repeat(43);
const NEW_CSRF_TOKEN = "X".repeat(43);
const EMAIL = "Usuario@Example.com";
const PASSWORD = "Clave#2026";
const PASSWORD_HASH = "$scrypt$N=32768,r=8,p=3$sal$hash";
const CAPTCHA_TOKEN = "captcha-token-secreto";

const activeUser = (): User =>
  User.reconstitute({
    id: "user-1",
    email: EMAIL,
    passwordHash: PASSWORD_HASH,
    userType: "trader",
    status: "active",
    confirmationTokenHash: "a".repeat(64),
    confirmationTokenUsedAt: NOW,
    createdAt: NOW,
    updatedAt: NOW,
  });

const pendingUser = (): User =>
  User.reconstitute({
    id: "user-1",
    email: EMAIL,
    passwordHash: PASSWORD_HASH,
    userType: "trader",
    status: "pending",
    confirmationTokenHash: "a".repeat(64),
    confirmationTokenUsedAt: null,
    createdAt: NOW,
    updatedAt: NOW,
  });

const validInput = (overrides: Partial<LoginUserInput> = {}): LoginUserInput => ({
  email: EMAIL,
  password: PASSWORD,
  captchaToken: CAPTCHA_TOKEN,
  sessionToken: SESSION_TOKEN,
  csrfToken: CSRF_TOKEN,
  ipAddress: "192.0.2.10",
  requestId: "req-1",
  ...overrides,
});

interface Harness {
  deps: LoginUserDependencies;
  sessionRepository: ReturnType<typeof createInMemorySessionRepository>;
  userRepository: {
    findByEmail: ReturnType<typeof vi.fn>;
    findById: ReturnType<typeof vi.fn>;
  };
  passwordHasher: {
    hash: ReturnType<typeof vi.fn>;
    verify: ReturnType<typeof vi.fn>;
    verifyDummy: ReturnType<typeof vi.fn>;
  };
  captchaVerifier: { verify: ReturnType<typeof vi.fn> };
  rateLimiter: {
    check: ReturnType<typeof vi.fn>;
    recordFailure: ReturnType<typeof vi.fn>;
  };
  loggerEntries: ReturnType<typeof createCapturingLogger>["entries"];
  calls: string[];
}

const createHarness = (
  options: {
    user?: User | null;
    captchaResult?: CaptchaVerificationResult;
    passwordMatches?: boolean;
    csrfToken?: string | null;
    sessionToken?: string | null;
    sessions?: ReturnType<typeof createInMemorySessionRepository>;
  } = {},
): Harness => {
  const captured = createCapturingLogger();
  const calls: string[] = [];
  const sessionRepository =
    options.sessions ??
    createInMemorySessionRepository([
      anonymousSession(SESSION_TOKEN, CSRF_TOKEN, NOW),
    ]);
  const userRepository = {
    findByEmail: vi.fn(async () => {
      calls.push("findByEmail");
      return options.user === undefined ? activeUser() : options.user;
    }),
    findById: vi.fn().mockResolvedValue(null),
  };
  const passwordHasher = {
    hash: vi.fn(async () => PASSWORD_HASH),
    verify: vi.fn(async () => options.passwordMatches ?? true),
    verifyDummy: vi.fn(async () => undefined),
  };
  const captchaVerifier = {
    verify: vi.fn(async (): Promise<CaptchaVerificationResult> => {
      calls.push("captchaVerify");
      return options.captchaResult ?? { isValid: true };
    }),
  };
  const rateLimiter = {
    check: vi.fn(),
    recordFailure: vi.fn(async () => undefined),
  };
  const deps: LoginUserDependencies = {
    sessionRepository,
    userRepository: userRepository as unknown as UserRepository,
    passwordHasher,
    captchaVerifier,
    sessionTokenGenerator: {
      generate: vi.fn().mockReturnValue({
        token: NEW_SESSION_TOKEN,
        tokenHash: tokenHashFor(NEW_SESSION_TOKEN),
      }),
      hashToken: vi.fn((token: string) => tokenHashFor(token)),
    },
    csrfTokenGenerator: { generate: vi.fn().mockReturnValue(NEW_CSRF_TOKEN) },
    rateLimiter,
    clock: { now: () => NOW },
    logger: captured.logger,
  };
  return {
    deps,
    sessionRepository,
    userRepository,
    passwordHasher,
    captchaVerifier,
    rateLimiter,
    loggerEntries: captured.entries,
    calls,
  };
};

describe("LoginUser (TASK-006)", () => {
  it("autentica una cuenta activo: regenera sesión y CSRF y emite auth_login_succeeded", async () => {
    const harness = createHarness();
    const useCase = new LoginUser(harness.deps);
    const oldHash = tokenHashFor(SESSION_TOKEN);

    const result = await useCase.execute(validInput());

    expect(result).toEqual({
      status: "authenticated",
      csrfToken: NEW_CSRF_TOKEN,
      sessionToken: NEW_SESSION_TOKEN,
    });
    expect(harness.userRepository.findByEmail).toHaveBeenCalledWith(EMAIL);
    expect(harness.passwordHasher.verify).toHaveBeenCalledWith(
      PASSWORD,
      PASSWORD_HASH,
    );
    expect(harness.rateLimiter.recordFailure).not.toHaveBeenCalled();
    // Regeneración: la anónima previa desaparece y queda la autenticada nueva.
    expect(harness.sessionRepository.sessions.has(oldHash)).toBe(false);
    const stored = harness.sessionRepository.sessions.get(
      tokenHashFor(NEW_SESSION_TOKEN),
    );
    expect(stored?.isAuthenticated).toBe(true);
    expect(stored?.userId).toBe("user-1");
    expect(stored?.csrfToken).toBe(NEW_CSRF_TOKEN);
    expect(stored?.tokenHash).not.toBe(oldHash);
    expect(harness.loggerEntries).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          level: "info",
          message: "auth_login_succeeded",
          meta: expect.objectContaining({
            userId: "user-1",
            ipAddress: "192.0.2.10",
            requestId: "req-1",
          }),
        }),
      ]),
    );
  });

  it("verifica el CAPTCHA en servidor antes de consultar la cuenta", async () => {
    const harness = createHarness();
    const useCase = new LoginUser(harness.deps);

    await useCase.execute(validInput());

    expect(harness.calls.indexOf("captchaVerify")).toBeGreaterThanOrEqual(0);
    expect(harness.calls.indexOf("captchaVerify")).toBeLessThan(
      harness.calls.indexOf("findByEmail"),
    );
    expect(harness.captchaVerifier.verify).toHaveBeenCalledWith({
      token: CAPTCHA_TOKEN,
      remoteIp: "192.0.2.10",
    });
  });

  it("contraseña incorrecta falla de forma genérica, registra intento y evento", async () => {
    const harness = createHarness({ passwordMatches: false });
    const useCase = new LoginUser(harness.deps);

    await expect(useCase.execute(validInput())).rejects.toBeInstanceOf(
      InvalidCredentialsError,
    );

    expect(harness.rateLimiter.recordFailure).toHaveBeenCalledWith({
      ipAddress: "192.0.2.10",
      email: EMAIL,
    });
    expect(harness.sessionRepository.sessions.size).toBe(1);
    expect(harness.loggerEntries).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          level: "warn",
          message: "auth_login_failed",
          meta: expect.objectContaining({
            reason: "INVALID_CREDENTIALS",
            ipAddress: "192.0.2.10",
            userId: "user-1",
            requestId: "req-1",
          }),
        }),
      ]),
    );
  });

  it("correo inexistente ejecuta verificación ficticia y no consulta verify real", async () => {
    const harness = createHarness({ user: null });
    const useCase = new LoginUser(harness.deps);

    await expect(useCase.execute(validInput())).rejects.toBeInstanceOf(
      InvalidCredentialsError,
    );

    expect(harness.userRepository.findByEmail).toHaveBeenCalledWith(EMAIL);
    expect(harness.passwordHasher.verifyDummy).toHaveBeenCalledWith(PASSWORD);
    expect(harness.passwordHasher.verify).not.toHaveBeenCalled();
    expect(harness.rateLimiter.recordFailure).toHaveBeenCalled();
    expect(harness.loggerEntries).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          level: "warn",
          message: "auth_login_failed",
          meta: expect.objectContaining({ reason: "INVALID_CREDENTIALS" }),
        }),
      ]),
    );
  });

  it("usa la verificación ficticia de respaldo si el hasher no implementa verifyDummy", async () => {
    const harness = createHarness({ user: null });
    const passwordHasher = {
      hash: harness.passwordHasher.hash,
      verify: harness.passwordHasher.verify,
    };
    const useCase = new LoginUser({
      ...harness.deps,
      passwordHasher,
    });

    await expect(useCase.execute(validInput())).rejects.toBeInstanceOf(
      InvalidCredentialsError,
    );

    expect(harness.passwordHasher.verify).toHaveBeenCalledWith(
      PASSWORD,
      DUMMY_SCRYPT_HASH,
    );
  });

  it("cuenta pending falla con el mismo error genérico y no verifica la contraseña real", async () => {
    const harness = createHarness({ user: pendingUser() });
    const useCase = new LoginUser(harness.deps);

    let captured: unknown;
    try {
      await useCase.execute(validInput());
    } catch (error) {
      captured = error;
    }

    expect(captured).toBeInstanceOf(AccountNotActiveError);
    expect(captured).toBeInstanceOf(InvalidCredentialsError);
    expect((captured as Error).message).toBe("No se pudo iniciar sesión");
    expect(harness.passwordHasher.verifyDummy).toHaveBeenCalledWith(PASSWORD);
    expect(harness.passwordHasher.verify).not.toHaveBeenCalled();
    expect(harness.rateLimiter.recordFailure).toHaveBeenCalled();
    expect(harness.loggerEntries).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          level: "warn",
          message: "auth_login_failed",
          meta: expect.objectContaining({
            reason: "ACCOUNT_NOT_ACTIVE",
            userId: "user-1",
          }),
        }),
      ]),
    );
  });

  it("compara el correo literalmente: pasa mayúsculas y espacios sin normalizar", async () => {
    const harness = createHarness({ user: null });
    const useCase = new LoginUser(harness.deps);

    await expect(
      useCase.execute(validInput({ email: " Usuario@Example.com " })),
    ).rejects.toBeInstanceOf(InvalidCredentialsError);

    expect(harness.userRepository.findByEmail).toHaveBeenCalledWith(
      " Usuario@Example.com ",
    );
    expect(harness.rateLimiter.recordFailure).toHaveBeenCalledWith({
      ipAddress: "192.0.2.10",
      email: " Usuario@Example.com ",
    });
  });

  it("CAPTCHA inválido falla genéricamente, registra intento y no busca la cuenta", async () => {
    const harness = createHarness({
      captchaResult: { isValid: false, errorCodes: ["invalid-input-response"] },
    });
    const useCase = new LoginUser(harness.deps);

    await expect(useCase.execute(validInput())).rejects.toBeInstanceOf(
      InvalidCredentialsError,
    );

    expect(harness.userRepository.findByEmail).not.toHaveBeenCalled();
    expect(harness.rateLimiter.recordFailure).toHaveBeenCalledWith({
      ipAddress: "192.0.2.10",
      email: EMAIL,
    });
    expect(harness.loggerEntries).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          level: "warn",
          message: "auth_login_failed",
          meta: expect.objectContaining({ reason: "CAPTCHA_INVALID" }),
        }),
      ]),
    );
  });

  it("CAPTCHA no disponible (503) no consume intento ni crea sesión", async () => {
    const harness = createHarness();
    harness.captchaVerifier.verify.mockRejectedValue(
      new CaptchaProviderUnavailableError(),
    );
    const useCase = new LoginUser(harness.deps);

    await expect(useCase.execute(validInput())).rejects.toBeInstanceOf(
      CaptchaProviderUnavailableError,
    );

    expect(harness.rateLimiter.recordFailure).not.toHaveBeenCalled();
    expect(harness.userRepository.findByEmail).not.toHaveBeenCalled();
    expect(harness.sessionRepository.sessions.size).toBe(1);
  });

  it.each([
    ["correo ausente", { email: undefined }],
    ["contraseña ausente", { password: undefined }],
    ["CAPTCHA ausente", { captchaToken: undefined }],
    ["correo vacío", { email: "" }],
    ["correo demasiado largo", { email: "a".repeat(255) }],
    ["contraseña demasiado larga", { password: "p".repeat(257) }],
  ])(
    "campos inválidos (%s) producen el fallo genérico MISSING_FIELDS",
    async (_label, override) => {
      const harness = createHarness();
      const useCase = new LoginUser(harness.deps);

      await expect(
        useCase.execute(validInput(override as Partial<LoginUserInput>)),
      ).rejects.toBeInstanceOf(InvalidCredentialsError);

      expect(harness.captchaVerifier.verify).not.toHaveBeenCalled();
      expect(harness.userRepository.findByEmail).not.toHaveBeenCalled();
      expect(harness.rateLimiter.recordFailure).toHaveBeenCalled();
      expect(harness.loggerEntries).toEqual(
        expect.arrayContaining([
          expect.objectContaining({
            level: "warn",
            message: "auth_login_failed",
            meta: expect.objectContaining({ reason: "MISSING_FIELDS" }),
          }),
        ]),
      );
    },
  );

  it.each([
    ["sin cookie de sesión", { sessionToken: null, csrfToken: CSRF_TOKEN }],
    ["sin cabecera CSRF", { sessionToken: SESSION_TOKEN, csrfToken: null }],
    ["CSRF incorrecto", { sessionToken: SESSION_TOKEN, csrfToken: "Y".repeat(43) }],
    ["sesión inexistente", { sessionToken: "Z".repeat(43), csrfToken: CSRF_TOKEN }],
  ])(
    "CSRF inválido (%s) rechaza sin consumir intento ni llamar al CAPTCHA",
    async (_label, override) => {
      const harness = createHarness();
      const useCase = new LoginUser(harness.deps);

      await expect(
        useCase.execute(validInput(override as Partial<LoginUserInput>)),
      ).rejects.toBeInstanceOf(CsrfTokenInvalidError);

      expect(harness.rateLimiter.recordFailure).not.toHaveBeenCalled();
      expect(harness.captchaVerifier.verify).not.toHaveBeenCalled();
      expect(harness.userRepository.findByEmail).not.toHaveBeenCalled();
      expect(harness.loggerEntries).toEqual(
        expect.arrayContaining([
          expect.objectContaining({
            level: "warn",
            message: "auth_csrf_rejected",
          }),
        ]),
      );
    },
  );

  it("ningún log contiene contraseña, hash, token, CSRF, CAPTCHA ni correo completo", async () => {
    const harness = createHarness();
    const useCase = new LoginUser(harness.deps);

    await useCase.execute(validInput());

    const serialized = JSON.stringify(harness.loggerEntries);
    for (const secret of [
      PASSWORD,
      PASSWORD_HASH,
      SESSION_TOKEN,
      NEW_SESSION_TOKEN,
      CSRF_TOKEN,
      NEW_CSRF_TOKEN,
      CAPTCHA_TOKEN,
      EMAIL,
    ]) {
      expect(serialized).not.toContain(secret);
    }
  });
});
