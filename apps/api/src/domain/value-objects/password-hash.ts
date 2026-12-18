import { DomainError } from "../errors/domain-error.js";

/** Hash opaco de contraseña ya derivado (ADR-0006). */
export class PasswordHash {
  readonly value: string;

  private constructor(value: string) {
    this.value = value;
  }

  static fromStored(value: unknown): PasswordHash {
    if (typeof value !== "string" || value.length === 0) {
      throw new DomainError(
        "VALIDATION_ERROR",
        "El hash de la contraseña no es válido",
      );
    }
    return new PasswordHash(value);
  }

  toString(): string {
    return this.value;
  }
}
