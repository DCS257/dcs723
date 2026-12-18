import { randomBytes, scrypt, timingSafeEqual } from "node:crypto";

import type { PasswordHasher } from "../../application/ports/password-hasher.js";

export interface ScryptParams {
  N: number;
  r: number;
  p: number;
  keyLength: number;
}

export const DEFAULT_SCRYPT_PARAMS: ScryptParams = {
  N: 32768,
  r: 8,
  p: 3,
  keyLength: 32,
};

const SALT_LENGTH_BYTES = 16;
const MAX_MEMORY_BYTES = 64 * 1024 * 1024;
const MAX_ALLOWED_N = 1 << 20;
const MAX_ALLOWED_R = 32;
const MAX_ALLOWED_P = 10;
const STORED_HASH_PATTERN =
  /^\$scrypt\$N=(\d+),r=(\d+),p=(\d+)\$([A-Za-z0-9_-]+)\$([A-Za-z0-9_-]+)$/;

const deriveKey = (
  plain: string,
  salt: Buffer,
  keyLength: number,
  params: Pick<ScryptParams, "N" | "r" | "p">,
): Promise<Buffer> =>
  new Promise((resolve, reject) => {
    scrypt(
      plain,
      salt,
      keyLength,
      {
        N: params.N,
        r: params.r,
        p: params.p,
        maxmem: MAX_MEMORY_BYTES,
      },
      (error, derivedKey) => {
        if (error) {
          reject(error);
          return;
        }
        resolve(derivedKey);
      },
    );
  });

/** Hash scrypt nativo con sal única y parámetros almacenados (ADR-0006). */
export class ScryptPasswordHasher implements PasswordHasher {
  private readonly params: ScryptParams;

  constructor(params: ScryptParams = DEFAULT_SCRYPT_PARAMS) {
    this.params = params;
  }

  async hash(plain: string): Promise<string> {
    const salt = randomBytes(SALT_LENGTH_BYTES);
    const derivedKey = await deriveKey(
      plain,
      salt,
      this.params.keyLength,
      this.params,
    );
    return `$scrypt$N=${this.params.N},r=${this.params.r},p=${this.params.p}$${salt.toString("base64url")}$${derivedKey.toString("base64url")}`;
  }

  /**
   * Verificación ficticia con los mismos parámetros (ADR-0018): se ejecuta
   * scrypt contra un hash ficticio para igualar tiempos cuando la cuenta no
   * existe o no está activa. Nunca lanza.
   */
  async verifyDummy(plain: string): Promise<void> {
    const salt = Buffer.alloc(SALT_LENGTH_BYTES, 0);
    try {
      await deriveKey(plain, salt, this.params.keyLength, this.params);
    } catch {
      // Best-effort: la igualación de tiempos no debe romper el flujo.
    }
  }

  async verify(plain: string, stored: string): Promise<boolean> {
    const match = STORED_HASH_PATTERN.exec(stored);
    if (match === null) {
      return false;
    }

    const N = Number(match[1]);
    const r = Number(match[2]);
    const p = Number(match[3]);
    const saltEncoded = match[4] ?? "";
    const hashEncoded = match[5] ?? "";

    if (
      !Number.isInteger(N) ||
      !Number.isInteger(r) ||
      !Number.isInteger(p) ||
      N <= 0 ||
      r <= 0 ||
      p <= 0 ||
      N > MAX_ALLOWED_N ||
      r > MAX_ALLOWED_R ||
      p > MAX_ALLOWED_P
    ) {
      return false;
    }

    const salt = Buffer.from(saltEncoded, "base64url");
    const expected = Buffer.from(hashEncoded, "base64url");
    if (salt.length === 0 || expected.length === 0) {
      return false;
    }

    try {
      const derived = await deriveKey(plain, salt, expected.length, {
        N,
        r,
        p,
      });
      if (derived.length !== expected.length) {
        return false;
      }
      return timingSafeEqual(derived, expected);
    } catch {
      return false;
    }
  }
}
