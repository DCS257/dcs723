import { DomainError, type DomainErrorCode } from "../../../../domain/errors/domain-error.js";
import {
  ConfirmationTokenAlreadyUsedError,
  ConfirmationTokenInvalidError,
  EmailAlreadyRegisteredError,
  RegistrationValidationError,
} from "../../../../domain/errors/registration-errors.js";
import {
  CaptchaProviderUnavailableError,
  EmailDeliveryFailedError,
  RateLimitExceededError,
} from "../../../../application/errors/registration-errors.js";
import {
  CsrfTokenInvalidError,
  InvalidCredentialsError,
  LoginRateLimitExceededError,
  SessionNotFoundError,
} from "../../../../application/errors/auth-errors.js";
import { AppError } from "../errors/app-error.js";

const HTTP_STATUS_BY_DOMAIN_CODE: Record<DomainErrorCode, number> = {
  NOT_FOUND: 404,
  CONFLICT: 409,
  VALIDATION_ERROR: 422,
  SERVICE_UNAVAILABLE: 503,
  TOO_MANY_REQUESTS: 429,
  UNAUTHENTICATED: 401,
  FORBIDDEN: 403,
};

const isJsonParseError = (error: unknown): boolean =>
  error instanceof SyntaxError &&
  (error as { status?: unknown }).status === 400 &&
  (error as { type?: unknown }).type === "entity.parse.failed";

const isPayloadTooLargeError = (error: unknown): boolean =>
  typeof error === "object" &&
  error !== null &&
  (error as { type?: unknown }).type === "entity.too.large";

/**
 * Traduce cualquier error recibido en la capa HTTP a un AppError.
 * Los errores de dominio y aplicación se mapean a su código HTTP y `code`
 * estable del contrato; todo lo demás es un 500.
 */
export const toAppError = (error: unknown): AppError => {
  if (error instanceof AppError) {
    return error;
  }

  if (isJsonParseError(error)) {
    return new AppError(400, "BAD_REQUEST", "La petición no es válida");
  }

  if (isPayloadTooLargeError(error)) {
    return new AppError(
      413,
      "PAYLOAD_TOO_LARGE",
      "La petición es demasiado grande",
      [],
      true,
    );
  }

  if (error instanceof CsrfTokenInvalidError) {
    return new AppError(403, "CSRF_INVALID", "La petición no es válida");
  }

  if (error instanceof LoginRateLimitExceededError) {
    return new AppError(
      429,
      "RATE_LIMIT_EXCEEDED",
      error.message,
      [],
      true,
      { "Retry-After": String(error.retryAfterSeconds) },
    );
  }

  if (error instanceof InvalidCredentialsError) {
    return new AppError(401, "LOGIN_FAILED", "No se pudo iniciar sesión");
  }

  if (error instanceof SessionNotFoundError) {
    return new AppError(401, "UNAUTHENTICATED", error.message);
  }

  if (error instanceof RegistrationValidationError) {
    return new AppError(422, "VALIDATION_ERROR", "La petición no es válida", [
      {
        field: `body.${error.field}`,
        code: error.detailCode,
        message: error.message,
      },
    ]);
  }

  if (error instanceof CaptchaProviderUnavailableError) {
    return new AppError(
      503,
      "CAPTCHA_UNAVAILABLE",
      error.message,
      [],
      true,
    );
  }

  if (error instanceof EmailDeliveryFailedError) {
    return new AppError(
      503,
      "EMAIL_DELIVERY_FAILED",
      error.message,
      [],
      true,
    );
  }

  if (error instanceof RateLimitExceededError) {
    return new AppError(
      429,
      "RATE_LIMIT_EXCEEDED",
      error.message,
      [],
      true,
      { "Retry-After": String(error.retryAfterSeconds) },
    );
  }

  if (error instanceof EmailAlreadyRegisteredError) {
    return new AppError(
      409,
      "REGISTRATION_REJECTED",
      "No se pudo completar el registro",
      [],
    );
  }

  if (error instanceof ConfirmationTokenInvalidError) {
    return new AppError(
      404,
      "CONFIRMATION_TOKEN_INVALID",
      error.message,
      [],
    );
  }

  if (error instanceof ConfirmationTokenAlreadyUsedError) {
    return new AppError(
      409,
      "CONFIRMATION_TOKEN_ALREADY_USED",
      error.message,
      [],
    );
  }

  if (error instanceof DomainError) {
    return new AppError(
      HTTP_STATUS_BY_DOMAIN_CODE[error.code],
      error.code,
      error.message,
    );
  }

  return new AppError(500, "INTERNAL_ERROR", "Error interno del servidor");
};
