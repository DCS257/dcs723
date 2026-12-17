import type { RequestHandler } from "express";

import { AppError } from "../errors/app-error.js";

/**
 * Convierte cualquier ruta no registrada en un 404 con el formato de error
 * unificado. Debe montarse después de las rutas y antes del errorHandler.
 */
export const notFound: RequestHandler = (req, _res, next) => {
  next(
    new AppError(
      404,
      "NOT_FOUND",
      `No existe la ruta ${req.method} ${req.originalUrl}`,
    ),
  );
};
