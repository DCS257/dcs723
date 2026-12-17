import { describe, expect, it } from "vitest";

import { InvalidEmailError } from "../../../src/domain/errors/registration-errors.js";
import { Email } from "../../../src/domain/value-objects/email.js";

describe("Email", () => {
  it("conserva el valor literal, incluidas mayúsculas", () => {
    const email = Email.from("Usuario@Example.com");
    expect(email.value).toBe("Usuario@Example.com");
    expect(email.toString()).toBe("Usuario@Example.com");
  });

  it("rechaza espacios y formatos inválidos sin recortar", () => {
    expect(() => Email.from(" usuario@example.com")).toThrow(InvalidEmailError);
    expect(() => Email.from("usuario@example.com ")).toThrow(InvalidEmailError);
    expect(() => Email.from("usuario@example")).toThrow(InvalidEmailError);
    expect(() => Email.from("usuario@@example.com")).toThrow(
      InvalidEmailError,
    );
  });

  it("aplica los límites de longitud compartidos", () => {
    expect(() => Email.from(`${"a".repeat(65)}@example.com`)).toThrow(
      InvalidEmailError,
    );
    expect(() =>
      Email.from(`${"a".repeat(255 - "@example.com".length)}@example.com`),
    ).toThrow(InvalidEmailError);
  });

  it("los errores de dominio no conocen HTTP", () => {
    try {
      Email.from("no-es-correo");
      throw new Error("debía fallar");
    } catch (error) {
      expect(error).toBeInstanceOf(InvalidEmailError);
      expect(Object.keys(error as object)).not.toContain("statusCode");
      expect((error as { detailCode?: string }).detailCode).toBe(
        "INVALID_EMAIL_FORMAT",
      );
    }
  });
});
