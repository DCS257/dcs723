import type { RequestHandler } from "express";

import { RateLimitExceededError } from "../../../../application/errors/registration-errors.js";
import type { RegistrationRateLimiter } from "../../../../application/ports/registration-rate-limiter.js";

/**
 * Middleware de rate limit del alta: cuenta el intento antes de validar el
 * esquema (TASK-011) usando la IP de `req.ip` y el correo literal si es cadena.
 */
export const createRegistrationRateLimit =
  (rateLimiter: RegistrationRateLimiter): RequestHandler =>
  async (req, res, next) => {
    const body = req.body as { email?: unknown } | undefined;
    const email =
      typeof body?.email === "string" && body.email.length > 0
        ? body.email
        : null;
    const ipAddress =
      req.ip ?? req.socket.remoteAddress ?? "0.0.0.0";

    try {
      await rateLimiter.consume({ ipAddress, email });
      next();
    } catch (error) {
      if (error instanceof RateLimitExceededError) {
        res.setHeader("Retry-After", String(error.retryAfterSeconds));
        req.log?.warn("rate_limit_exceeded", {
          requestId: req.id,
          retryAfterSeconds: error.retryAfterSeconds,
        });
      }
      next(error);
    }
  };
