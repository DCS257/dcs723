import type { RequestHandler } from "express";
import type { ZodType } from "zod";

import { AppError } from "../errors/app-error.js";

export interface ValidationSchemas {
  body?: ZodType;
  query?: ZodType;
  params?: ZodType;
}

export interface ValidationDetail {
  field: string;
  code: string;
  message: string;
}

interface ZodIssueLike {
  code?: string;
  path?: PropertyKey[];
  message?: string;
  keys?: string[];
  params?: Record<string, unknown>;
}

const resolveDetailCode = (issue: ZodIssueLike): string => {
  const fromParams = issue.params?.["detailCode"];
  if (typeof fromParams === "string") {
    return fromParams;
  }
  switch (issue.code) {
    case "unrecognized_keys":
      return "UNEXPECTED_FIELD";
    case "invalid_type":
      return "REQUIRED_FIELD";
    case "too_small":
    case "too_big":
    case "invalid_format":
    case "custom":
      return "INVALID_FIELD";
    default:
      return "INVALID_FIELD";
  }
};

const toDetails = (part: string, issue: ZodIssueLike): ValidationDetail[] => {
  const code = resolveDetailCode(issue);
  const message = issue.message ?? "Valor no válido";

  if (
    issue.code === "unrecognized_keys" &&
    Array.isArray(issue.keys) &&
    issue.keys.length > 0
  ) {
    return issue.keys.map((key) => ({
      field: `${part}.${key}`,
      code: "UNEXPECTED_FIELD",
      message,
    }));
  }

  const field = [part, ...(issue.path ?? []).map(String)].join(".");
  return [{ field, code, message }];
};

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
        for (const issue of result.error.issues as ZodIssueLike[]) {
          details.push(...toDetails(part, issue));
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
