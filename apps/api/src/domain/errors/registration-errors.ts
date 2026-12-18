import { DomainError } from "./domain-error.js";

export type RegistrationField =
  | "email"
  | "password"
  | "passwordConfirmation"
  | "language"
  | "captchaToken";

export type RegistrationDetailCode =
  | "INVALID_EMAIL_FORMAT"
  | "PASSWORD_POLICY"
  | "PASSWORD_CONFIRMATION_MISMATCH"
  | "CAPTCHA_INVALID"
  | "LANGUAGE_INVALID"
  | "REQUIRED_FIELD"
  | "INVALID_FIELD"
  | "UNEXPECTED_FIELD";

/** Error de validación de un campo del alta, con código estable por detalle (D-1). */
export class RegistrationValidationError extends DomainError {
  readonly field: RegistrationField;
  readonly detailCode: RegistrationDetailCode;

  constructor(
    field: RegistrationField,
    detailCode: RegistrationDetailCode,
    message: string,
  ) {
    super("VALIDATION_ERROR", message);
    this.name = "RegistrationValidationError";
    this.field = field;
    this.detailCode = detailCode;
  }
}

export class InvalidEmailError extends RegistrationValidationError {
  constructor() {
    super("email", "INVALID_EMAIL_FORMAT", "El formato del correo no es válido");
    this.name = "InvalidEmailError";
  }
}

export class PasswordPolicyViolationError extends RegistrationValidationError {
  constructor() {
    super("password", "PASSWORD_POLICY", "La contraseña no cumple la política");
    this.name = "PasswordPolicyViolationError";
  }
}

export class PasswordConfirmationMismatchError extends RegistrationValidationError {
  constructor() {
    super(
      "passwordConfirmation",
      "PASSWORD_CONFIRMATION_MISMATCH",
      "La confirmación de contraseña no coincide",
    );
    this.name = "PasswordConfirmationMismatchError";
  }
}

export class InvalidLanguageError extends RegistrationValidationError {
  constructor() {
    super(
      "language",
      "LANGUAGE_INVALID",
      "El idioma es obligatorio y debe ser es o en",
    );
    this.name = "InvalidLanguageError";
  }
}

/** El correo ya existe en estado `pending` o `active`; mensaje genérico. */
export class EmailAlreadyRegisteredError extends DomainError {
  constructor() {
    super("CONFLICT", "No se pudo completar el registro");
    this.name = "EmailAlreadyRegisteredError";
  }
}

export class ConfirmationTokenInvalidError extends DomainError {
  constructor() {
    super("NOT_FOUND", "El enlace de confirmación no es válido");
    this.name = "ConfirmationTokenInvalidError";
  }
}

export class ConfirmationTokenAlreadyUsedError extends DomainError {
  constructor() {
    super("CONFLICT", "El enlace de confirmación ya fue utilizado");
    this.name = "ConfirmationTokenAlreadyUsedError";
  }
}
