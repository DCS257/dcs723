import { createHash } from "node:crypto";

import { describe, expect, it } from "vitest";

import { NodeConfirmationTokenGenerator } from "../../../src/infrastructure/security/node-confirmation-token-generator.js";

describe("NodeConfirmationTokenGenerator", () => {
  it("genera tokens base64url de 43 caracteres (32 bytes) únicos y su hash SHA-256", () => {
    const generator = new NodeConfirmationTokenGenerator();
    const first = generator.generate();
    const second = generator.generate();

    expect(first.token).toMatch(/^[A-Za-z0-9_-]{43}$/);
    expect(first.token).not.toBe(second.token);
    expect(first.tokenHash).toMatch(/^[a-f0-9]{64}$/);
    expect(first.tokenHash).toBe(
      createHash("sha256").update(first.token).digest("hex"),
    );
    expect(first.tokenHash).not.toContain(first.token);
  });

  it("hashToken es determinista y coincide con SHA-256 hexadecimal", () => {
    const generator = new NodeConfirmationTokenGenerator();
    const token = "token-de-prueba";

    expect(generator.hashToken(token)).toBe(
      createHash("sha256").update(token).digest("hex"),
    );
    expect(generator.hashToken(token)).toBe(generator.hashToken(token));
  });
});
