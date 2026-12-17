import { describe, expect, it } from "vitest";

import {
  PasswordConfirmationMismatchError,
  PasswordPolicyViolationError,
} from "../../../src/domain/errors/registration-errors.js";
import { PasswordPolicy } from "../../../src/domain/value-objects/password-policy.js";

describe("PasswordPolicy", () => {
  it.each(["Clave#1a", "Clave#2026Segur"])(
    "acepta %s",
    (password) => {
      expect(PasswordPolicy.isValid(password)).toBe(true);
      expect(() => PasswordPolicy.assertValid(password)).not.toThrow();
    },
  );

  it.each([
    "Clave#1",
    "Clave#2026Segura",
    "clave#2026",
    "CLAVE#2026",
    "Clave#Segura",
    "ClaveSegura1",
    "Clave Segur1",
  ])("rechaza %s", (password) => {
    expect(() => PasswordPolicy.assertValid(password)).toThrow(
      PasswordPolicyViolationError,
    );
  });

  it("valida la coincidencia exacta de la confirmación", () => {
    expect(() =>
      PasswordPolicy.assertConfirmationMatches("Clave#2026", "Clave#2026"),
    ).not.toThrow();
    expect(() =>
      PasswordPolicy.assertConfirmationMatches("Clave#2026", "Clave#2026 "),
    ).toThrow(PasswordConfirmationMismatchError);
  });
});
