import { describe, expect, it } from "vitest";

import {
  CSRF_HEADER_NAME,
  FRONTEND_FORGOT_PASSWORD_ROUTE,
  FRONTEND_LOGIN_ROUTE,
  FRONTEND_ROOT_ROUTE,
  LOGIN_FAILED,
  CSRF_INVALID,
  SESSION_COOKIE_MAX_AGE_SECONDS,
  SESSION_COOKIE_NAME,
  generateOpaqueToken,
  hashTokenSha256,
  isOpaqueToken,
  tokensEqual,
} from "../src/registration-validation.ts";

describe("constantes de autenticación (TASK-001)", () => {
  it("expone los nombres y valores del contrato", () => {
    expect(SESSION_COOKIE_NAME).toBe("dcs_session");
    expect(CSRF_HEADER_NAME).toBe("X-CSRF-Token");
    expect(SESSION_COOKIE_MAX_AGE_SECONDS).toBe(34560000);
    expect(FRONTEND_ROOT_ROUTE).toBe("/");
    expect(FRONTEND_LOGIN_ROUTE).toBe("/login");
    expect(FRONTEND_FORGOT_PASSWORD_ROUTE).toBe("/forgot-password");
    expect(LOGIN_FAILED).toBe("LOGIN_FAILED");
    expect(CSRF_INVALID).toBe("CSRF_INVALID");
  });

  it("genera tokens opacos de 32 bytes en base64url, únicos y con el alfabeto correcto", () => {
    const tokens = new Set<string>();
    for (let index = 0; index < 200; index += 1) {
      const token = generateOpaqueToken();
      expect(token).toHaveLength(43);
      expect(token).toMatch(/^[A-Za-z0-9_-]{43}$/);
      expect(isOpaqueToken(token)).toBe(true);
      tokens.add(token);
    }
    expect(tokens.size).toBe(200);
    expect(isOpaqueToken("no-es-un-token")).toBe(false);
    expect(isOpaqueToken(`${"a".repeat(42)}+`)).toBe(false);
  });

  it("calcula SHA-256 hexadecimal determinista", () => {
    expect(hashTokenSha256("")).toBe(
      "e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855",
    );
    expect(hashTokenSha256("abc")).toBe(
      "ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad",
    );
    expect(hashTokenSha256("token")).toBe(hashTokenSha256("token"));
    expect(hashTokenSha256("token")).toHaveLength(64);
    expect(hashTokenSha256("token")).not.toBe(hashTokenSha256("Token"));
  });

  it("compara tokens en tiempo constante", () => {
    expect(tokensEqual("abc", "abc")).toBe(true);
    expect(tokensEqual("abc", "abd")).toBe(false);
    expect(tokensEqual("abc", "abcd")).toBe(false);
    expect(tokensEqual("", "")).toBe(true);
  });
});
