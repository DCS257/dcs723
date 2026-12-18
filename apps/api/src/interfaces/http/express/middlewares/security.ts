import type { RequestHandler } from "express";

export interface HttpsRedirectOptions {
  nodeEnv: "development" | "test" | "staging" | "production";
  /** Fuerza la redirección aunque el entorno sea local (pruebas). */
  forceHttps?: boolean;
}

/**
 * Redirige HTTP a HTTPS fuera de local (REQ-016, CA-15). La terminación TLS
 * vive en el proxy/ingress; `req.secure` refleja `X-Forwarded-Proto` solo si
 * `trust proxy` está configurado de forma explícita.
 */
export const createHttpsRedirect =
  (options: HttpsRedirectOptions): RequestHandler =>
  (req, res, next) => {
    const shouldRedirect =
      options.forceHttps === true ||
      options.nodeEnv === "staging" ||
      options.nodeEnv === "production";

    if (!shouldRedirect || req.secure || req.path === "/api/v1/health") {
      next();
      return;
    }

    const host = req.headers.host;
    if (host === undefined || host.length === 0) {
      next();
      return;
    }

    res.redirect(301, `https://${host}${req.originalUrl}`);
  };

export const CONTENT_SECURITY_POLICY = [
  "default-src 'self'",
  "script-src 'self' 'unsafe-inline' https://www.google.com https://www.gstatic.com https://cdn.jsdelivr.net",
  "frame-src https://www.google.com",
  "connect-src 'self' https://www.google.com",
  "img-src 'self' data:",
  "style-src 'self' 'unsafe-inline'",
  "font-src 'self' data: https://cdn.jsdelivr.net",
  "base-uri 'self'",
  "form-action 'self'",
  "frame-ancestors 'none'",
].join("; ");

/** Cabeceras de seguridad y HSTS en todas las respuestas (A02, A04). */
export const securityHeaders: RequestHandler = (_req, res, next) => {
  res.setHeader(
    "Strict-Transport-Security",
    "max-age=31536000; includeSubDomains",
  );
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.setHeader("X-Frame-Options", "DENY");
  res.setHeader("Referrer-Policy", "strict-origin-when-cross-origin");
  res.setHeader("Content-Security-Policy", CONTENT_SECURITY_POLICY);
  next();
};
