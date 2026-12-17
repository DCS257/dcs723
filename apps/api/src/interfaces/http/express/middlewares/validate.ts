import type { RequestHandler } from "express";
import type { ZodType } from "zod";

import { AppError } from "../errors/app-error.js";

export interface ValidationSchemas {
  body?: ZodType;
  query?: ZodType;
  params?: ZodType;
}

interface ValidationDetail {
  field: string;
  message: string;
}

/**
 * Valida body, query y params con esquemas Zod.
 * Devuelve 422 con el formato de error unificado de la constitución §11.
 */
export const validate =
  (schemas: ValidationSchemas): RequestHandler =>
  (req, _res, next) => {
    const details: ValidationDetail[] = [];

    for (const part of ["body", "query", "params"] as const) {
      const schema = schemas[part];
      if (!schema) {
        continue;
      }

      const result = schema.safeParse(req[part]);
      if (!result.success) {
        for (const issue of result.error.issues) {
          details.push({
            field: [part, ...issue.path.map(String)].join("."),
            message: issue.message,
          });
        }
        continue;
      }

      if (part === "query") {
        // req.query es un getter en Express; se define una propiedad propia
        // para exponer los valores ya coercionados por Zod.
        Object.defineProperty(req, "query", {
          value: result.data,
          configurable: true,
          enumerable: true,
          writable: true,
        });
      } else {
        req[part] = result.data;
      }
    }

    if (details.length > 0) {
      next(
        new AppError(
          422,
          "VALIDATION_ERROR",
          "La petición no es válida",
          details,
        ),
      );
      return;
    }

    next();
  };
