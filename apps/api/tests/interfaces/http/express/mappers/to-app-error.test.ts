import { describe, expect, it } from "vitest";

import { DomainError } from "../../../../../src/domain/errors/domain-error.js";
import { AppError } from "../../../../../src/interfaces/http/express/errors/app-error.js";
import { toAppError } from "../../../../../src/interfaces/http/express/mappers/to-app-error.js";

describe("toAppError", () => {
  it.each([
    ["NOT_FOUND", 404],
    ["CONFLICT", 409],
    ["VALIDATION_ERROR", 422],
  ] as const)("mapea %s a HTTP %i", (code, statusCode) => {
    const result = toAppError(new DomainError(code, "mensaje de dominio"));

    expect(result).toBeInstanceOf(AppError);
    expect(result.statusCode).toBe(statusCode);
    expect(result.code).toBe(code);
    expect(result.message).toBe("mensaje de dominio");
  });

  it("devuelve el mismo AppError si ya lo es", () => {
    const original = new AppError(404, "NOT_FOUND", "No existe");

    expect(toAppError(original)).toBe(original);
  });

  it("convierte cualquier otro error en un 500 sin exponer el detalle", () => {
    const result = toAppError(new Error("detalle interno"));

    expect(result.statusCode).toBe(500);
    expect(result.code).toBe("INTERNAL_ERROR");
    expect(result.expose).toBe(false);
  });
});
