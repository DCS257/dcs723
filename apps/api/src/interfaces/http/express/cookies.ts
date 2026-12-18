import {
  SESSION_COOKIE_MAX_AGE_SECONDS,
  SESSION_COOKIE_NAME,
} from "@dcs723/contracts/registration-validation";

export interface SessionCookieOptions {
  secure: boolean;
  name?: string;
}

const resolveCookieName = (options: SessionCookieOptions): string =>
  options.name !== undefined && options.name.length > 0
    ? options.name
    : SESSION_COOKIE_NAME;

/** Lee una cookie concreta de la cabecera `Cookie` sin dependencias externas. */
export const readCookie = (
  cookieHeader: string | undefined,
  name: string,
): string | null => {
  if (cookieHeader === undefined || cookieHeader.length === 0) {
    return null;
  }
  for (const part of cookieHeader.split(";")) {
    const separator = part.indexOf("=");
    if (separator === -1) {
      continue;
    }
    const key = part.slice(0, separator).trim();
    if (key !== name) {
      continue;
    }
    const rawValue = part.slice(separator + 1).trim();
    try {
      return decodeURIComponent(rawValue);
    } catch {
      return rawValue;
    }
  }
  return null;
};

export const readSessionCookie = (
  cookieHeader: string | undefined,
  options: SessionCookieOptions,
): string | null => readCookie(cookieHeader, resolveCookieName(options));

/**
 * Cookie persistente de sesión (ADR-0013): `Path=/; Max-Age=34560000;
 * Expires=<400 días>; Secure; HttpOnly; SameSite=Lax`.
 */
export const buildSessionCookie = (
  token: string,
  options: SessionCookieOptions,
  now: Date = new Date(),
): string => {
  const expires = new Date(
    now.getTime() + SESSION_COOKIE_MAX_AGE_SECONDS * 1000,
  );
  const parts = [
    `${resolveCookieName(options)}=${encodeURIComponent(token)}`,
    "Path=/",
    `Max-Age=${SESSION_COOKIE_MAX_AGE_SECONDS}`,
    `Expires=${expires.toUTCString()}`,
  ];
  if (options.secure) {
    parts.push("Secure");
  }
  parts.push("HttpOnly", "SameSite=Lax");
  return parts.join("; ");
};

/** Limpia la cookie de sesión: `Max-Age=0; Expires=Thu, 01 Jan 1970...`. */
export const buildClearSessionCookie = (
  options: SessionCookieOptions,
): string => {
  const parts = [
    `${resolveCookieName(options)}=`,
    "Path=/",
    "Max-Age=0",
    "Expires=Thu, 01 Jan 1970 00:00:00 GMT",
  ];
  if (options.secure) {
    parts.push("Secure");
  }
  parts.push("HttpOnly", "SameSite=Lax");
  return parts.join("; ");
};
