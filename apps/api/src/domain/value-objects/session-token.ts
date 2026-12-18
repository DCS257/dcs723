import { isOpaqueToken } from "@dcs723/contracts/registration-validation";

import { LoginValidationError } from "../errors/auth-errors.js";

/** Token opaco de sesión: 32 bytes aleatorios en `base64url` (43 caracteres). */
export class SessionToken {
  readonly value: string;

  private constructor(value: string) {
    this.value = value;
  }

  static from(value: unknown): SessionToken {
    if (!isOpaqueToken(value)) {
      throw new LoginValidationError();
    }
    return new SessionToken(value);
  }

  toString(): string {
    return this.value;
  }
}

/** Token CSRF de sincronización: 32 bytes aleatorios en `base64url`. */
export class CsrfToken {
  readonly value: string;

  private constructor(value: string) {
    this.value = value;
  }

  static from(value: unknown): CsrfToken {
    if (!isOpaqueToken(value)) {
      throw new LoginValidationError();
    }
    return new CsrfToken(value);
  }

  toString(): string {
    return this.value;
  }
}
