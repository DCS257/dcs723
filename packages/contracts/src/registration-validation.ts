/**
 * Reglas puras compartidas entre API y frontend (ADR-0012, SPEC-001 y
 * SPEC-002). No dependen de framework ni de transporte.
 *
 * Además de la validación del registro (MOD-001), este módulo expone las
 * constantes y utilidades puras del Módulo de Login (MOD-002, TASK-001) para
 * que API y frontend las consuman sin duplicar literales. El subpath
 * `@dcs723/contracts/auth` reexporta las mismas constantes.
 */

export const EMAIL_MIN_LENGTH = 3;
export const EMAIL_MAX_LENGTH = 254;
export const PASSWORD_MIN_LENGTH = 8;
export const PASSWORD_MAX_LENGTH = 15;

export const REGISTRATION_LANGUAGES = ["es", "en"] as const;
export type RegistrationLanguage = (typeof REGISTRATION_LANGUAGES)[number];

/**
 * Expresión regular canónica del contrato OpenAPI (ADR-0012).
 * No normaliza: espacios, mayúsculas y longitudes se evalúan tal cual.
 */
export const EMAIL_PATTERN =
  /^(?=.{3,254}(?![\s\S]))(?=[^@]{1,64}@)(?=[^@]+@[^@]{1,253}(?![\s\S]))[A-Za-z0-9_%+-]+(?:\.[A-Za-z0-9_%+-]+)*@(?:[A-Za-z0-9](?:[A-Za-z0-9-]{0,61}[A-Za-z0-9])?\.)+[A-Za-z]{2,63}(?![\s\S])/;

const ASCII_SYMBOL_PATTERN = /[\x21-\x2F\x3A-\x40\x5B-\x60\x7B-\x7E]/;

export const isValidEmail = (value: unknown): value is string =>
  typeof value === "string" && EMAIL_PATTERN.test(value);

export const isValidPassword = (value: unknown): value is string => {
  if (typeof value !== "string") {
    return false;
  }

  const length = Array.from(value).length;
  if (length < PASSWORD_MIN_LENGTH || length > PASSWORD_MAX_LENGTH) {
    return false;
  }

  return (
    /[A-Z]/.test(value) &&
    /[a-z]/.test(value) &&
    /[0-9]/.test(value) &&
    ASCII_SYMBOL_PATTERN.test(value)
  );
};

export const isValidLanguage = (value: unknown): value is RegistrationLanguage =>
  value === "es" || value === "en";

export const SESSION_COOKIE_NAME = "dcs_session";
export const CSRF_HEADER_NAME = "X-CSRF-Token";
export const SESSION_COOKIE_MAX_AGE_SECONDS = 34560000;

export const FRONTEND_ROOT_ROUTE = "/";
export const FRONTEND_LOGIN_ROUTE = "/login";
export const FRONTEND_FORGOT_PASSWORD_ROUTE = "/forgot-password";

export const LOGIN_FAILED = "LOGIN_FAILED";
export const CSRF_INVALID = "CSRF_INVALID";

export const AUTH_ERROR_CODES = {
  LOGIN_FAILED,
  CSRF_INVALID,
} as const;

export const OPAQUE_TOKEN_BYTE_LENGTH = 32;
export const OPAQUE_TOKEN_LENGTH = 43;

const BASE64URL_PATTERN = /^[A-Za-z0-9_-]+$/;
const BASE64URL_ALPHABET =
  "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_";

const encodeBase64Url = (bytes: Uint8Array): string => {
  let output = "";
  for (let index = 0; index < bytes.length; index += 3) {
    const first = bytes[index] ?? 0;
    const second = bytes[index + 1];
    const third = bytes[index + 2];
    const hasSecond = second !== undefined;
    const hasThird = third !== undefined;

    output += BASE64URL_ALPHABET[first >> 2] ?? "";
    output +=
      BASE64URL_ALPHABET[((first & 0x03) << 4) | ((second ?? 0) >> 4)] ?? "";
    if (hasSecond) {
      output +=
        BASE64URL_ALPHABET[((((second ?? 0) & 0x0f) << 2) | ((third ?? 0) >> 6))] ??
        "";
    }
    if (hasThird) {
      output += BASE64URL_ALPHABET[(third ?? 0) & 0x3f] ?? "";
    }
  }
  return output;
};

/**
 * Codificación UTF-8 manual para no depender de `TextEncoder`, que no existe
 * en la librería `ES2022` del paquete de contratos (build sin DOM ni Node).
 */
const utf8Bytes = (value: string): Uint8Array => {
  const bytes: number[] = [];
  for (let index = 0; index < value.length; index += 1) {
    let codePoint = value.charCodeAt(index);
    if (
      codePoint >= 0xd800 &&
      codePoint <= 0xdbff &&
      index + 1 < value.length
    ) {
      const next = value.charCodeAt(index + 1);
      if (next >= 0xdc00 && next <= 0xdfff) {
        codePoint =
          0x10000 + ((codePoint - 0xd800) << 10) + (next - 0xdc00);
        index += 1;
      }
    }
    if (codePoint <= 0x7f) {
      bytes.push(codePoint);
    } else if (codePoint <= 0x7ff) {
      bytes.push(0xc0 | (codePoint >> 6), 0x80 | (codePoint & 0x3f));
    } else if (codePoint <= 0xffff) {
      bytes.push(
        0xe0 | (codePoint >> 12),
        0x80 | ((codePoint >> 6) & 0x3f),
        0x80 | (codePoint & 0x3f),
      );
    } else {
      bytes.push(
        0xf0 | (codePoint >> 18),
        0x80 | ((codePoint >> 12) & 0x3f),
        0x80 | ((codePoint >> 6) & 0x3f),
        0x80 | (codePoint & 0x3f),
      );
    }
  }
  return Uint8Array.from(bytes);
};

/**
 * SHA-256 puro (FIPS 180-4) en hexadecimal. Se implementa sin `node:crypto`
 * para que el módulo compartido se pueda cargar en el navegador.
 */
export const hashTokenSha256 = (token: string): string => {
  const message = utf8Bytes(token);
  const bitLength = message.length * 8;
  const paddedLength = Math.ceil((message.length + 9) / 64) * 64;
  const padded = new Uint8Array(paddedLength);
  padded.set(message);
  padded[message.length] = 0x80;
  for (let index = 0; index < 8; index += 1) {
    padded[paddedLength - 1 - index] =
      Math.floor(bitLength / 2 ** (index * 8)) & 0xff;
  }

  const words = new Uint32Array(64);
  const hash = new Uint32Array([
    0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a, 0x510e527f, 0x9b05688c,
    0x1f83d9ab, 0x5be0cd19,
  ]);

  const roundConstants = new Uint32Array([
    0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1,
    0x923f82a4, 0xab1c5ed5, 0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3,
    0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174, 0xe49b69c1, 0xefbe4786,
    0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
    0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147,
    0x06ca6351, 0x14292967, 0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13,
    0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85, 0xa2bfe8a1, 0xa81a664b,
    0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
    0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a,
    0x5b9cca4f, 0x682e6ff3, 0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208,
    0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2,
  ]);

  const rotr = (value: number, bits: number): number =>
    ((value >>> bits) | (value << (32 - bits))) >>> 0;

  for (let offset = 0; offset < padded.length; offset += 64) {
    for (let index = 0; index < 16; index += 1) {
      const start = offset + index * 4;
      words[index] =
        (((padded[start] ?? 0) << 24) |
          ((padded[start + 1] ?? 0) << 16) |
          ((padded[start + 2] ?? 0) << 8) |
          (padded[start + 3] ?? 0)) >>>
        0;
    }
    for (let index = 16; index < 64; index += 1) {
      const w15 = words[index - 15] ?? 0;
      const w2 = words[index - 2] ?? 0;
      const s0 = (rotr(w15, 7) ^ rotr(w15, 18) ^ (w15 >>> 3)) >>> 0;
      const s1 = (rotr(w2, 17) ^ rotr(w2, 19) ^ (w2 >>> 10)) >>> 0;
      words[index] =
        ((words[index - 16] ?? 0) + s0 + (words[index - 7] ?? 0) + s1) >>> 0;
    }

    let a = hash[0] ?? 0;
    let b = hash[1] ?? 0;
    let c = hash[2] ?? 0;
    let d = hash[3] ?? 0;
    let e = hash[4] ?? 0;
    let f = hash[5] ?? 0;
    let g = hash[6] ?? 0;
    let h = hash[7] ?? 0;

    for (let index = 0; index < 64; index += 1) {
      const s1 = (rotr(e, 6) ^ rotr(e, 11) ^ rotr(e, 25)) >>> 0;
      const ch = ((e & f) ^ (~e & g)) >>> 0;
      const temp1 =
        (h + s1 + ch + (roundConstants[index] ?? 0) + (words[index] ?? 0)) >>> 0;
      const s0 = (rotr(a, 2) ^ rotr(a, 13) ^ rotr(a, 22)) >>> 0;
      const maj = ((a & b) ^ (a & c) ^ (b & c)) >>> 0;
      const temp2 = (s0 + maj) >>> 0;

      h = g;
      g = f;
      f = e;
      e = (d + temp1) >>> 0;
      d = c;
      c = b;
      b = a;
      a = (temp1 + temp2) >>> 0;
    }

    hash[0] = ((hash[0] ?? 0) + a) >>> 0;
    hash[1] = ((hash[1] ?? 0) + b) >>> 0;
    hash[2] = ((hash[2] ?? 0) + c) >>> 0;
    hash[3] = ((hash[3] ?? 0) + d) >>> 0;
    hash[4] = ((hash[4] ?? 0) + e) >>> 0;
    hash[5] = ((hash[5] ?? 0) + f) >>> 0;
    hash[6] = ((hash[6] ?? 0) + g) >>> 0;
    hash[7] = ((hash[7] ?? 0) + h) >>> 0;
  }

  return Array.from(hash)
    .map((word) => word.toString(16).padStart(8, "0"))
    .join("");
};

interface CryptoLike {
  getRandomValues(array: Uint8Array): Uint8Array;
}

/** Genera un token opaco de 32 bytes en `base64url` (43 caracteres). */
export const generateOpaqueToken = (): string => {
  const cryptoApi = (
    globalThis as unknown as { crypto?: CryptoLike }
  ).crypto;
  if (cryptoApi === undefined || typeof cryptoApi.getRandomValues !== "function") {
    throw new Error("No hay fuente criptográfica disponible");
  }
  const bytes = new Uint8Array(OPAQUE_TOKEN_BYTE_LENGTH);
  cryptoApi.getRandomValues(bytes);
  return encodeBase64Url(bytes);
};

/** Comprueba el formato de un token opaco: 43 caracteres `base64url`. */
export const isOpaqueToken = (value: unknown): value is string =>
  typeof value === "string" &&
  value.length === OPAQUE_TOKEN_LENGTH &&
  BASE64URL_PATTERN.test(value);

/** Comparación en tiempo constante de dos cadenas (tokens CSRF). */
export const tokensEqual = (left: string, right: string): boolean => {
  const leftBytes = utf8Bytes(left);
  const rightBytes = utf8Bytes(right);
  const maxLength = Math.max(leftBytes.length, rightBytes.length);
  let difference = leftBytes.length ^ rightBytes.length;
  for (let index = 0; index < maxLength; index += 1) {
    difference |= (leftBytes[index] ?? 0) ^ (rightBytes[index] ?? 0);
  }
  return difference === 0;
};
