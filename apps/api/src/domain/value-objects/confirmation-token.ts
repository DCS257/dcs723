import { DomainError } from "../errors/domain-error.js";

const SHA256_HEX_PATTERN = /^[a-f0-9]{64}$/;

/** Hash SHA-256 del token de confirmación; nunca se persiste el token claro. */
export class ConfirmationToken {
  readonly hash: string;

  private constructor(hash: string) {
    this.hash = hash;
  }

  static fromHash(hash: unknown): ConfirmationToken {
    if (typeof hash !== "string" || !SHA256_HEX_PATTERN.test(hash)) {
      throw new DomainError(
        "VALIDATION_ERROR",
        "El hash del token de confirmación no es válido",
      );
    }
    return new ConfirmationToken(hash);
  }

  toString(): string {
    return this.hash;
  }
}
