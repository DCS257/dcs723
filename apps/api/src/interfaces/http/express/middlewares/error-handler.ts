import type { ErrorRequestHandler } from "express";

import type { Logger } from "../../../../application/ports/logger.js";
import { AppError } from "../errors/app-error.js";
import { toAppError } from "../mappers/to-app-error.js";

const serializeError = (error: unknown): Record<string, unknown> => {
  if (error instanceof AppError) {
    return {
      name: error.name,
      message: error.message,
      code: error.code,
      statusCode: error.statusCode,
      details: error.details,
    };
  }

  if (error instanceof Error) {
    return {
      name: error.name,
      message: error.message,
      stack: error.stack,
    };
  }

  return { message: String(error) };
};

/**
 * Manejador de errores centralizado (constitución §11).
 * Devuelve siempre el mismo formato de error y nunca expone trazas internas.
 */
export const createErrorHandler =
  (logger: Logger): ErrorRequestHandler =>
  (err, req, res, _next) => {
    const appError = toAppError(err);

    const log = req.log ?? logger;

    if (appError.statusCode >= 500) {
      log.error("Error no controlado", { err: serializeError(err) });
    } else {
      log.warn("Error de cliente", { err: serializeError(appError) });
    }

    for (const [name, value] of Object.entries(appError.headers)) {
      res.setHeader(name, value);
    }

    res.status(appError.statusCode).json({
      error: {
        code: appError.code,
        message: appError.expose
          ? appError.message
          : "Error interno del servidor",
        details: appError.details,
      },
    });
  };
