import { randomUUID } from "node:crypto";

import type { RequestHandler } from "express";

import type { Logger } from "../../../../application/ports/logger.js";

const REQUEST_ID_PATTERN = /^[A-Za-z0-9._-]{1,128}$/;

/**
 * Asigna un requestId a cada petición, expone la cabecera X-Request-Id y
 * registra la petición al terminar (constitución §11).
 */
export const createRequestLogger =
  (logger: Logger): RequestHandler =>
  (req, res, next) => {
    const incomingRequestId = req.header("x-request-id");
    const requestId =
      incomingRequestId && REQUEST_ID_PATTERN.test(incomingRequestId)
        ? incomingRequestId
        : randomUUID();

    const startedAt = process.hrtime.bigint();

    req.id = requestId;
    req.log = logger.child({ requestId });
    res.setHeader("X-Request-Id", requestId);

    res.on("finish", () => {
      const durationMs =
        Number(process.hrtime.bigint() - startedAt) / 1_000_000;
      const details = {
        method: req.method,
        url: req.originalUrl,
        status: res.statusCode,
        durationMs: Number(durationMs.toFixed(2)),
      };

      if (req.originalUrl.startsWith("/api/v1/health")) {
        req.log.debug("request completed", details);
      } else {
        req.log.info("request completed", details);
      }
    });

    next();
  };
