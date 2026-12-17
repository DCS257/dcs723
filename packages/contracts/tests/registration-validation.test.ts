import { describe, expect, it } from "vitest";

import {
  EMAIL_MAX_LENGTH,
  EMAIL_MIN_LENGTH,
  PASSWORD_MAX_LENGTH,
  PASSWORD_MIN_LENGTH,
  REGISTRATION_LANGUAGES,
  isValidEmail,
  isValidLanguage,
  isValidPassword,
} from "../src/registration-validation.ts";

describe("isValidEmail", () => {
  it("acepta correos con la forma pragmática del contrato", () => {
    expect(isValidEmail("usuario@example.com")).toBe(true);
    expect(isValidEmail("Usuario@example.com")).toBe(true);
    expect(isValidEmail("a.b_c%+d-e@sub.dominio.example")).toBe(true);
  });

  it("rechaza espacios sin recortar", () => {
    expect(isValidEmail(" usuario@example.com")).toBe(false);
    expect(isValidEmail("usuario@example.com ")).toBe(false);
    expect(isValidEmail("usu ario@example.com")).toBe(false);
  });

  it("exige exactamente una arroba", () => {
    expect(isValidEmail("usuario.example.com")).toBe(false);
    expect(isValidEmail("usuario@@example.com")).toBe(false);
    expect(isValidEmail("usuario@sub@example.com")).toBe(false);
  });

  it("limita la parte local a 64 caracteres y rechaza puntos mal formados", () => {
    const local64 = "a".repeat(64);
    const local65 = "a".repeat(65);
    expect(isValidEmail(`${local64}@example.com`)).toBe(true);
    expect(isValidEmail(`${local65}@example.com`)).toBe(false);
    expect(isValidEmail(".usuario@example.com")).toBe(false);
    expect(isValidEmail("usuario.@example.com")).toBe(false);
    expect(isValidEmail("us..uario@example.com")).toBe(false);
  });

  it("valida dominio y TLD", () => {
    expect(isValidEmail("usuario@example")).toBe(false);
    expect(isValidEmail("usuario@-example.com")).toBe(false);
    expect(isValidEmail("usuario@example-.com")).toBe(false);
    expect(isValidEmail("usuario@example.c0m")).toBe(false);
    expect(isValidEmail("usuario@example.c")).toBe(false);
  });

  it("limita la longitud total a 254 caracteres", () => {
    expect(EMAIL_MIN_LENGTH).toBe(3);
    expect(EMAIL_MAX_LENGTH).toBe(254);
    const local = "a".repeat(64);
    const email254 = `${local}@${"b".repeat(63)}.${"c".repeat(63)}.${"d".repeat(61)}`;
    const email255 = `${local}@${"b".repeat(63)}.${"c".repeat(63)}.${"d".repeat(62)}`;
    expect(email254.length).toBe(254);
    expect(email255.length).toBe(255);
    expect(isValidEmail(email254)).toBe(true);
    expect(isValidEmail(email255)).toBe(false);
  });

  it("rechaza valores no textuales", () => {
    expect(isValidEmail(undefined)).toBe(false);
    expect(isValidEmail(null)).toBe(false);
    expect(isValidEmail(123)).toBe(false);
  });
});

describe("isValidPassword", () => {
  it("acepta 8 y 15 caracteres con las cuatro clases", () => {
    expect(PASSWORD_MIN_LENGTH).toBe(8);
    expect(PASSWORD_MAX_LENGTH).toBe(15);
    expect(isValidPassword("Clave#1a")).toBe(true);
    expect(isValidPassword("Clave#2026Segur")).toBe(true);
  });

  it("rechaza 7 y 16 caracteres", () => {
    expect(isValidPassword("Clave#1")).toBe(false);
    expect(isValidPassword("Clave#2026Segura")).toBe(false);
  });

  it.each([
    ["sin mayúscula", "clave#2026"],
    ["sin minúscula", "CLAVE#2026"],
    ["sin número", "Clave#Segura"],
    ["sin símbolo", "ClaveSegura1"],
    ["con espacio en lugar de símbolo", "Clave Segur1"],
  ])("rechaza contraseña %s", (_label, password) => {
    expect(isValidPassword(password)).toBe(false);
  });

  it("admite como símbolo cualquier ASCII imprimible no alfanumérico", () => {
    const symbols = "!\"#$%&'()*+,-./:;<=>?@[\\]^_`{|}~";
    for (const symbol of symbols) {
      expect(isValidPassword(`Clave1a${symbol}`)).toBe(true);
    }
  });

  it("cuenta puntos de código Unicode para la longitud", () => {
    expect(isValidPassword("Clave#1😀")).toBe(true);
    expect(isValidPassword("Clave#😀😀😀😀😀")).toBe(false);
  });

  it("rechaza valores no textuales", () => {
    expect(isValidPassword(undefined)).toBe(false);
    expect(isValidPassword(12345678)).toBe(false);
  });
});

describe("isValidLanguage", () => {
  it("acepta solo es y en", () => {
    expect(REGISTRATION_LANGUAGES).toEqual(["es", "en"]);
    expect(isValidLanguage("es")).toBe(true);
    expect(isValidLanguage("en")).toBe(true);
  });

  it.each([undefined, null, "", "fr", "ES", "EN", "es-ES", 1])(
    "rechaza %p",
    (value) => {
      expect(isValidLanguage(value)).toBe(false);
    },
  );
});
