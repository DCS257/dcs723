import { performance } from "node:perf_hooks";

import { describe, expect, it } from "vitest";

import { ScryptPasswordHasher } from "../../../src/infrastructure/security/scrypt-password-hasher.js";

describe("ScryptPasswordHasher", () => {
  it("genera hashes distintos para la misma contraseña (sal única) con formato ADR-0006", async () => {
    const hasher = new ScryptPasswordHasher();
    const first = await hasher.hash("Clave#2026");
    const second = await hasher.hash("Clave#2026");

    expect(first).not.toBe(second);
    expect(first).toMatch(
      /^\$scrypt\$N=32768,r=8,p=3\$[A-Za-z0-9_-]+\$[A-Za-z0-9_-]+$/,
    );
    expect(first).not.toContain("Clave#2026");
    const parts = first.split("$");
    expect(Buffer.from(parts[3] ?? "", "base64url")).toHaveLength(16);
    expect(Buffer.from(parts[4] ?? "", "base64url")).toHaveLength(32);
  });

  it("verifica la contraseña correcta y rechaza otra o un hash malformado", async () => {
    const hasher = new ScryptPasswordHasher();
    const stored = await hasher.hash("Clave#2026");

    await expect(hasher.verify("Clave#2026", stored)).resolves.toBe(true);
    await expect(hasher.verify("Otra#2026", stored)).resolves.toBe(false);
    await expect(hasher.verify("Clave#2026", "no-es-un-hash")).resolves.toBe(
      false,
    );
    await expect(hasher.verify("Clave#2026", "")).resolves.toBe(false);
  });

  it("mantiene el coste acotado y registra el tiempo medido por hash", async () => {
    const hasher = new ScryptPasswordHasher();
    const startedAt = performance.now();
    await hasher.hash("Clave#2026");
    const elapsedMs = performance.now() - startedAt;

    // El presupuesto de referencia es ≤ 250 ms (plan SPEC-001); en un entorno
    // de referencia la medición reproducible se reporta en la evidencia de
    // TASK-008/TASK-015. Aquí se comprueba que no hay una regresión grave.
    console.log(`scrypt hash ms=${elapsedMs.toFixed(2)}`);
    expect(elapsedMs).toBeLessThanOrEqual(2000);
  });
});
