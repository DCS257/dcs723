import { DomainError } from "../../domain/errors/domain-error.js";
import type { RateLimitDimension } from "../ports/login-rate-limiter.js";

export {
  AccountNotActiveError,
  CsrfTokenInvalidError,
  InvalidCredentialsError,
  LoginValidationError,
  SessionNotFoundError,
} from "../../domain/errors/auth-errors.js";

/** Límite de intentos de login superado; externamente genérico y sin enumerar. */
export class LoginRateLimitExceededError extends DomainError {
  readonly retryAfterSeconds: number;
  readonly dimension: RateLimitDimension | null;

  constructor(
    retryAfterSeconds: number,
    dimension: RateLimitDimension | null = null,
  ) {
    super(
      "TOO_MANY_REQUESTS",
      "Demasiados intentos. Inténtalo de nuevo más tarde",
    );
    this.name = "LoginRateLimitExceededError";
    this.retryAfterSeconds = Math.max(0, Math.ceil(retryAfterSeconds));
    this.dimension = dimension;
  }
}
