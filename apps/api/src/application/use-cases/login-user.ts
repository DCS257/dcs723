import { tokensEqual } from "@dcs723/contracts/registration-validation";

import { Session } from "../../domain/aggregates/session.js";
import {
  AccountNotActiveError,
  CsrfTokenInvalidError,
  InvalidCredentialsError,
} from "../../domain/errors/auth-errors.js";
import type { SessionRepository } from "../../domain/ports/session-repository.js";
import type { UserRepository } from "../../domain/ports/user-repository.js";
import type { CaptchaVerifier } from "../ports/captcha-verifier.js";
import type { Clock } from "../ports/clock.js";
import type { CsrfTokenGenerator } from "../ports/csrf-token-generator.js";
import type { Logger } from "../ports/logger.js";
import type { LoginRateLimiter } from "../ports/login-rate-limiter.js";
import type { PasswordHasher } from "../ports/password-hasher.js";
import type { SessionTokenGenerator } from "../ports/session-token-generator.js";

export const LOGIN_MAX_EMAIL_LENGTH = 254;
export const LOGIN_MAX_PASSWORD_LENGTH = 256;
export const LOGIN_MAX_CAPTCHA_TOKEN_LENGTH = 4096;

/**
 * Hash ficticio con los parámetros de ADR-0006 para igualar el coste de una
 * verificación scrypt real cuando la cuenta no existe o no está activa.
 */
export const DUMMY_SCRYPT_HASH =
  "$scrypt$N=32768,r=8,p=3$AAAAAAAAAAAAAAAAAAAAAA$AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA";

export type LoginFailureReason =
  | "INVALID_CREDENTIALS"
  | "ACCOUNT_NOT_ACTIVE"
  | "CAPTCHA_INVALID"
  | "MISSING_FIELDS";

export interface LoginUserInput {
  email: unknown;
  password: unknown;
  captchaToken: unknown;
  sessionToken: string | null;
  csrfToken: string | null;
  ipAddress: string;
  requestId: string;
}

export interface LoginUserOutput {
  status: "authenticated";
  csrfToken: string;
  /** Identificador de sesión regenerado para emitir la cookie persistente. */
  sessionToken: string;
}

export interface LoginUserDependencies {
  sessionRepository: SessionRepository;
  userRepository: UserRepository;
  passwordHasher: PasswordHasher;
  captchaVerifier: CaptchaVerifier;
  sessionTokenGenerator: SessionTokenGenerator;
  csrfTokenGenerator: CsrfTokenGenerator;
  rateLimiter: LoginRateLimiter;
  clock: Clock;
  logger: Logger;
}

interface ValidatedFields {
  email: string;
  password: string;
  captchaToken: string;
}

const isUsableString = (
  value: unknown,
  maxLength: number,
): value is string =>
  typeof value === "string" && value.length > 0 && value.length <= maxLength;

/**
 * Caso de uso `LoginUser` (arquitectura §4.2, ADR-0013/0015/0016/0017/0018).
 *
 * Orden: CSRF → forma mínima → CAPTCHA en servidor → búsqueda literal →
 * estado `activo` → verificación de contraseña → regeneración de sesión.
 * Cualquier fallo de autenticación produce el mismo error genérico externo y
 * consume un intento; CSRF inválido y CAPTCHA no disponible no lo consumen.
 */
export class LoginUser {
  private readonly deps: LoginUserDependencies;

  constructor(deps: LoginUserDependencies) {
    this.deps = deps;
  }

  async execute(input: LoginUserInput): Promise<LoginUserOutput> {
    const {
      sessionRepository,
      userRepository,
      passwordHasher,
      captchaVerifier,
      sessionTokenGenerator,
      csrfTokenGenerator,
      rateLimiter,
      clock,
      logger,
    } = this.deps;

    const rawEmail = input.email;

    // 1. CSRF ligado a una sesión existente (anónima o autenticada).
    const session = await this.requireCsrfSession(input);
    const previousTokenHash = session.tokenHash;

    // 2. Forma mínima: cualquier ausencia o exceso se trata como fallo genérico.
    if (!this.hasValidFields(input)) {
      await this.recordFailure(rateLimiter, input.ipAddress, rawEmail);
      logger.warn("auth_login_failed", {
        reason: "MISSING_FIELDS" satisfies LoginFailureReason,
        ipAddress: input.ipAddress,
        requestId: input.requestId,
      });
      throw new InvalidCredentialsError();
    }

    const fields: ValidatedFields = {
      email: input.email as string,
      password: input.password as string,
      captchaToken: input.captchaToken as string,
    };

    // 3. CAPTCHA verificado obligatoriamente en servidor (RT-4).
    const captchaResult = await captchaVerifier.verify({
      token: fields.captchaToken,
      remoteIp: input.ipAddress,
    });

    if (!captchaResult.isValid) {
      await this.recordFailure(rateLimiter, input.ipAddress, fields.email);
      logger.warn("auth_login_failed", {
        reason: "CAPTCHA_INVALID" satisfies LoginFailureReason,
        ipAddress: input.ipAddress,
        requestId: input.requestId,
      });
      throw new InvalidCredentialsError();
    }

    // 4. Búsqueda literal del correo (RT-9): sin trim ni minúsculas.
    const user = await userRepository.findByEmail(fields.email);

    if (user === null || user.id === null) {
      await this.verifyDummy(passwordHasher, fields.password);
      await this.recordFailure(rateLimiter, input.ipAddress, fields.email);
      logger.warn("auth_login_failed", {
        reason: "INVALID_CREDENTIALS" satisfies LoginFailureReason,
        ipAddress: input.ipAddress,
        requestId: input.requestId,
      });
      throw new InvalidCredentialsError();
    }

    if (user.status !== "active") {
      await this.verifyDummy(passwordHasher, fields.password);
      await this.recordFailure(rateLimiter, input.ipAddress, fields.email);
      logger.warn("auth_login_failed", {
        reason: "ACCOUNT_NOT_ACTIVE" satisfies LoginFailureReason,
        ipAddress: input.ipAddress,
        userId: user.id,
        requestId: input.requestId,
      });
      throw new AccountNotActiveError();
    }

    const passwordMatches = await passwordHasher.verify(
      fields.password,
      user.passwordHash,
    );
    if (!passwordMatches) {
      await this.recordFailure(rateLimiter, input.ipAddress, fields.email);
      logger.warn("auth_login_failed", {
        reason: "INVALID_CREDENTIALS" satisfies LoginFailureReason,
        ipAddress: input.ipAddress,
        userId: user.id,
        requestId: input.requestId,
      });
      throw new InvalidCredentialsError();
    }

    // 5. Éxito: regenerar identificador y CSRF, borrar la anónima y crear la
    // sesión autenticada en la misma transacción. No se resetean los fallos.
    const now = clock.now();
    const newToken = sessionTokenGenerator.generate();
    const newCsrfToken = csrfTokenGenerator.generate();
    const authenticatedSession = session.isAnonymous
      ? session.authenticate({
          tokenHash: newToken.tokenHash,
          csrfToken: newCsrfToken,
          userId: user.id,
          now,
        })
      : Session.createAuthenticated({
          tokenHash: newToken.tokenHash,
          csrfToken: newCsrfToken,
          userId: user.id,
          now,
        });
    await sessionRepository.regenerate(
      previousTokenHash,
      authenticatedSession,
    );

    logger.info("auth_login_succeeded", {
      userId: user.id,
      ipAddress: input.ipAddress,
      requestId: input.requestId,
    });

    return {
      status: "authenticated",
      csrfToken: newCsrfToken,
      sessionToken: newToken.token,
    };
  }

  private async requireCsrfSession(input: LoginUserInput): Promise<Session> {
    const { sessionRepository, sessionTokenGenerator, logger } = this.deps;
    if (
      input.sessionToken === null ||
      input.sessionToken.length === 0 ||
      input.csrfToken === null ||
      input.csrfToken.length === 0
    ) {
      logger.warn("auth_csrf_rejected", {
        requestId: input.requestId,
        ipAddress: input.ipAddress,
      });
      throw new CsrfTokenInvalidError();
    }

    const tokenHash = sessionTokenGenerator.hashToken(input.sessionToken);
    const session = await sessionRepository.findByTokenHash(tokenHash);
    if (session === null || !tokensEqual(session.csrfToken, input.csrfToken)) {
      logger.warn("auth_csrf_rejected", {
        requestId: input.requestId,
        ipAddress: input.ipAddress,
        ...(session?.userId != null ? { userId: session.userId } : {}),
      });
      throw new CsrfTokenInvalidError();
    }

    return session;
  }

  private hasValidFields(input: LoginUserInput): boolean {
    return (
      isUsableString(input.email, LOGIN_MAX_EMAIL_LENGTH) &&
      isUsableString(input.password, LOGIN_MAX_PASSWORD_LENGTH) &&
      isUsableString(input.captchaToken, LOGIN_MAX_CAPTCHA_TOKEN_LENGTH)
    );
  }

  private async verifyDummy(
    passwordHasher: PasswordHasher,
    plain: string,
  ): Promise<void> {
    if (typeof passwordHasher.verifyDummy === "function") {
      await passwordHasher.verifyDummy(plain);
      return;
    }
    await passwordHasher.verify(plain, DUMMY_SCRYPT_HASH);
  }

  private async recordFailure(
    rateLimiter: LoginRateLimiter,
    ipAddress: string,
    rawEmail: unknown,
  ): Promise<void> {
    const email =
      typeof rawEmail === "string" && rawEmail.length > 0 ? rawEmail : null;
    await rateLimiter.recordFailure({ ipAddress, email });
  }
}
