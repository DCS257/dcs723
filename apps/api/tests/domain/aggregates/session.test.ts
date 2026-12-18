import { describe, expect, it } from "vitest";

import { Session } from "../../../src/domain/aggregates/session.js";
import { LoginValidationError } from "../../../src/domain/errors/auth-errors.js";
import { CsrfToken, SessionToken } from "../../../src/domain/value-objects/session-token.js";

const NOW = new Date("2026-12-18T10:00:00.000Z");
const HASH = "a".repeat(64);
const OTHER_HASH = "b".repeat(64);
const CSRF = "C".repeat(43);
const OTHER_CSRF = "D".repeat(43);

describe("Session (TASK-004)", () => {
  it("crea una sesión anónima con userId y authenticatedAt nulos", () => {
    const session = Session.createAnonymous({
      tokenHash: HASH,
      csrfToken: CSRF,
      now: NOW,
    });

    expect(session.isAnonymous).toBe(true);
    expect(session.isAuthenticated).toBe(false);
    expect(session.userId).toBeNull();
    expect(session.authenticatedAt).toBeNull();
    expect(session.tokenHash).toBe(HASH);
    expect(session.csrfToken).toBe(CSRF);
    expect(session.createdAt).toEqual(NOW);
  });

  it("crea una sesión autenticada con userId y authenticatedAt", () => {
    const session = Session.createAuthenticated({
      tokenHash: HASH,
      csrfToken: CSRF,
      userId: "user-1",
      now: NOW,
    });

    expect(session.isAnonymous).toBe(false);
    expect(session.isAuthenticated).toBe(true);
    expect(session.userId).toBe("user-1");
    expect(session.authenticatedAt).toEqual(NOW);
  });

  it.each([
    [
      "usuario sin fecha de autenticación",
      { userId: "user-1", authenticatedAt: null },
    ],
    [
      "fecha de autenticación sin usuario",
      { userId: null, authenticatedAt: NOW },
    ],
  ])("rechaza una mezcla anónima/autenticada (%s)", (_label, override) => {
    expect(() =>
      Session.reconstitute({
        id: "session-1",
        tokenHash: HASH,
        csrfToken: CSRF,
        createdAt: NOW,
        ...override,
      }),
    ).toThrow(LoginValidationError);
  });

  it("rechaza tokenHash y csrfToken con formato inválido", () => {
    expect(() =>
      Session.createAnonymous({ tokenHash: "no-hash", csrfToken: CSRF, now: NOW }),
    ).toThrow(LoginValidationError);
    expect(() =>
      Session.createAnonymous({ tokenHash: HASH, csrfToken: "no-csrf", now: NOW }),
    ).toThrow(LoginValidationError);
  });

  it("autenticar regenera tokenHash y csrfToken y fija authenticatedAt", () => {
    const anonymous = Session.createAnonymous({
      tokenHash: HASH,
      csrfToken: CSRF,
      now: NOW,
    });
    const authenticatedAt = new Date("2026-12-18T11:00:00.000Z");

    const authenticated = anonymous.authenticate({
      tokenHash: OTHER_HASH,
      csrfToken: OTHER_CSRF,
      userId: "user-1",
      now: authenticatedAt,
    });

    expect(authenticated.isAuthenticated).toBe(true);
    expect(authenticated.userId).toBe("user-1");
    expect(authenticated.authenticatedAt).toEqual(authenticatedAt);
    expect(authenticated.tokenHash).not.toBe(anonymous.tokenHash);
    expect(authenticated.csrfToken).not.toBe(anonymous.csrfToken);
    // La sesión anónima original no se muta.
    expect(anonymous.isAnonymous).toBe(true);
  });

  it("no permite autenticar dos veces ni reutilizar el mismo token/CSRF", () => {
    const anonymous = Session.createAnonymous({
      tokenHash: HASH,
      csrfToken: CSRF,
      now: NOW,
    });
    expect(() =>
      anonymous.authenticate({
        tokenHash: HASH,
        csrfToken: OTHER_CSRF,
        userId: "user-1",
        now: NOW,
      }),
    ).toThrow(LoginValidationError);
    expect(() =>
      anonymous.authenticate({
        tokenHash: OTHER_HASH,
        csrfToken: CSRF,
        userId: "user-1",
        now: NOW,
      }),
    ).toThrow(LoginValidationError);

    const authenticated = anonymous.authenticate({
      tokenHash: OTHER_HASH,
      csrfToken: OTHER_CSRF,
      userId: "user-1",
      now: NOW,
    });
    expect(() =>
      authenticated.authenticate({
        tokenHash: HASH,
        csrfToken: CSRF,
        userId: "user-2",
        now: NOW,
      }),
    ).toThrow(LoginValidationError);
  });
});

describe("SessionToken y CsrfToken (TASK-004)", () => {
  it("aceptan tokens opacos base64url de 43 caracteres", () => {
    const sessionToken = SessionToken.from("A".repeat(43));
    const csrfToken = CsrfToken.from("B".repeat(43));
    expect(sessionToken.value).toBe("A".repeat(43));
    expect(csrfToken.value).toBe("B".repeat(43));
  });

  it("rechazan tokens con longitud o alfabeto inválidos", () => {
    expect(() => SessionToken.from("corto")).toThrow(LoginValidationError);
    expect(() => SessionToken.from(`${"A".repeat(42)}+`)).toThrow(
      LoginValidationError,
    );
    expect(() => CsrfToken.from(123)).toThrow(LoginValidationError);
  });
});
