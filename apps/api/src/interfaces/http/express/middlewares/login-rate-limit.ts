import type { RequestHandler } from "express";

import { LoginRateLimitExceededError } from "../../../../application/errors/auth-errors.js";
import type { LoginRateLimiter } from "../../../../application/ports/login-rate-limiter.js";

/**
 * Rate limit de login antes de validar el cuerpo (arquitectura §4.2): usa la IP
 * de `req.ip` y el correo literal crudo si el cuerpo trae una cadena no vacía.
 * Al superar el límite emite `auth_rate_limit_exceeded` y responde 429 con
 * `Retry-After` mediante el mapeo de errores.
 */
export const createLoginRateLimit =
  (rateLimiter: LoginRateLimiter): RequestHandler =>
  async (req, _res, next) => {
    const body = req.body as { email?: unknown } | undefined;
    const email =
      typeof body?.email === "string" && body.email.length > 0
        ? body.email
        : null;
    const ipAddress = req.ip ?? req.socket.remoteAddress ?? "0.0.0.0";

    try {
      const result = await rateLimiter.check({ ipAddress, email });
      if (!result.isLimited) {
        next();
        return;
      }

      const log = req.log;
      log?.warn("auth_rate_limit_exceeded", {
        dimension: result.dimension ?? "ip",
        retryAfterSeconds: result.retryAfterSeconds,
        ipAddress,
        requestId: req.id,
      });
      next(
        new LoginRateLimitExceededError(
          result.retryAfterSeconds,
          result.dimension,
        ),
      );
    } catch (error) {
      next(error);
    }
  };
