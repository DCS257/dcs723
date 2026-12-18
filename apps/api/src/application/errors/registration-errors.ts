import { DomainError } from "../../domain/errors/domain-error.js";
import { RegistrationValidationError } from "../../domain/errors/registration-errors.js";

export class CaptchaVerificationFailedError extends RegistrationValidationError {
  constructor() {
    super(
      "captchaToken",
      "CAPTCHA_INVALID",
      "El CAPTCHA no es válido o ha caducado",
    );
    this.name = "CaptchaVerificationFailedError";
  }
}

export class CaptchaProviderUnavailableError extends DomainError {
  constructor() {
    super(
      "SERVICE_UNAVAILABLE",
      "No se pudo verificar el CAPTCHA. Inténtalo de nuevo",
    );
    this.name = "CaptchaProviderUnavailableError";
  }
}

export class EmailDeliveryFailedError extends DomainError {
  constructor() {
    super(
      "SERVICE_UNAVAILABLE",
      "No se pudo completar el registro. Inténtalo de nuevo",
    );
    this.name = "EmailDeliveryFailedError";
  }
}

export class RateLimitExceededError extends DomainError {
  readonly retryAfterSeconds: number;

  constructor(retryAfterSeconds: number) {
    super(
      "TOO_MANY_REQUESTS",
      "Demasiados intentos. Inténtalo de nuevo más tarde",
    );
    this.name = "RateLimitExceededError";
    this.retryAfterSeconds = Math.max(0, Math.ceil(retryAfterSeconds));
  }
}
