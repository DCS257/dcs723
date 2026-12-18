import { DomainError } from "./domain-error.js";

/**
 * Errores de dominio del Módulo de Login. No conocen HTTP: el mapeo a códigos
 * HTTP y al mensaje genérico `401 LOGIN_FAILED` vive en `interfaces/http/`
 * (ADR-0018).
 */

/** Fallo genérico de login (no revela el motivo real al cliente). */
export class InvalidCredentialsError extends DomainError {
  constructor() {
    super("UNAUTHENTICATED", "No se pudo iniciar sesión");
    this.name = "InvalidCredentialsError";
  }
}

/** Cuenta existente pero no `activo`; externamente igual que un fallo genérico. */
export class AccountNotActiveError extends InvalidCredentialsError {
  constructor() {
    super();
    this.name = "AccountNotActiveError";
  }
}

/** Falta algún campo o su forma no es válida en el login; fallo genérico. */
export class LoginValidationError extends InvalidCredentialsError {
  constructor() {
    super();
    this.name = "LoginValidationError";
  }
}

/** Token CSRF ausente o no coincidente; no consume intento de login. */
export class CsrfTokenInvalidError extends DomainError {
  constructor() {
    super("FORBIDDEN", "La petición no es válida");
    this.name = "CsrfTokenInvalidError";
  }
}

/** No existe la sesión referenciada por la cookie. */
export class SessionNotFoundError extends DomainError {
  constructor() {
    super("UNAUTHENTICATED", "No autenticado");
    this.name = "SessionNotFoundError";
  }
}
