/**
 * Reglas puras de validación del registro compartidas entre API y frontend
 * (ADR-0012, SPEC-001). No dependen de framework ni de transporte.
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
