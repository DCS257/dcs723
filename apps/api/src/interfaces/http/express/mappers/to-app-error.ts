import { DomainError, type DomainErrorCode } from "../../../../domain/errors/domain-error.js";
import { AppError } from "../errors/app-error.js";

const HTTP_STATUS_BY_DOMAIN_CODE: Record<DomainErrorCode, number> = {
  NOT_FOUND: 404,
  CONFLICT: 409,
  VALIDATION_ERROR: 422,
};

/**
 * Traduce cualquier error recibido en la capa HTTP a un AppError.
 * Los errores de dominio se mapean a su código HTTP; todo lo demás es un 500.
 */
export const toAppError = (error: unknown): AppError => {
  if (error instanceof AppError) {
    return error;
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
