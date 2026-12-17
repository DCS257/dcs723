import { describe, expect, it } from "vitest";

import { PasswordHash } from "../../../src/domain/value-objects/password-hash.js";
import { ConfirmationToken } from "../../../src/domain/value-objects/confirmation-token.js";

describe("PasswordHash", () => {
  it("expone el hash opaco no vacío", () => {
    const hash = PasswordHash.fromStored("$scrypt$N=1$salt$hash");
    expect(hash.value).toBe("$scrypt$N=1$salt$hash");
  });

  it("rechaza vacío y valores no textuales", () => {
    expect(() => PasswordHash.fromStored("")).toThrow();
    expect(() => PasswordHash.fromStored(undefined)).toThrow();
  });
});

describe("ConfirmationToken", () => {
  it("acepta un hash SHA-256 hexadecimal de 64 caracteres", () => {
    const token = ConfirmationToken.fromHash("0123456789abcdef".repeat(4));
    expect(token.hash).toHaveLength(64);
  });

  it("rechaza un hash no válido y no expone token en claro", () => {
    expect(() => ConfirmationToken.fromHash("token-en-claro")).toThrow();
    expect(() =>
      ConfirmationToken.fromHash("A".repeat(64)),
    ).toThrow();
  });
});
