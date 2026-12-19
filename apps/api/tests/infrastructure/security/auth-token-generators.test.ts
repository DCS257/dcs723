import { createHash } from "node:crypto";

import { describe, expect, it } from "vitest";

import { NodeCsrfTokenGenerator } from "../../../src/infrastructure/security/node-csrf-token-generator.js";
import { NodeSessionTokenGenerator } from "../../../src/infrastructure/security/node-session-token-generator.js";
import { ScryptPasswordHasher } from "../../../src/infrastructure/security/scrypt-password-hasher.js";

describe("generadores de tokens de autenticación (TASK-010)", () => {
  it("genera tokens de sesión distintos de 43 caracteres base64url y su hash SHA-256", () => {
    const generator = new NodeSessionTokenGenerator();
    const first = generator.generate();
    const second = generator.generate();

    expect(first.token).not.toBe(second.token);
    expect(first.token).toHaveLength(43);
    expect(first.token).toMatch(/^[A-Za-z0-9_-]{43}$/);
    expect(first.tokenHash).toHaveLength(64);
    expect(first.tokenHash).toBe(
      createHash("sha256").update(first.token, "utf8").digest("hex"),
    );
    expect(generator.hashToken(first.token)).toBe(first.tokenHash);
    expect(first.tokenHash).not.toBe(second.tokenHash);
  });

  it("genera tokens CSRF distintos de 43 caracteres base64url", () => {
    const generator = new NodeCsrfTokenGenerator();
    const tokens = new Set<string>();
    for (let index = 0; index < 50; index += 1) {
      const token = generator.generate();
      expect(token).toHaveLength(43);
      expect(token).toMatch(/^[A-Za-z0-9_-]{43}$/);
      tokens.add(token);
    }
    expect(tokens.size).toBe(50);
  });

  it("la verificación ficticia de scrypt no lanza y mantiene la verificación real", async () => {
    const hasher = new ScryptPasswordHasher();
    await expect(hasher.verifyDummy("Clave#2026")).resolves.toBeUndefined();
    const stored = await hasher.hash("Clave#2026");
    await expect(hasher.verify("Clave#2026", stored)).resolves.toBe(true);
    await expect(hasher.verify("Otra#2026", stored)).resolves.toBe(false);
  });
});
