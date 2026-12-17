import express from "express";
import request from "supertest";
import { describe, expect, it } from "vitest";

import { AppError } from "../../../../../src/interfaces/http/express/errors/app-error.js";
import { createErrorHandler } from "../../../../../src/interfaces/http/express/middlewares/error-handler.js";
import { createSilentLogger } from "../../../../doubles/silent-logger.js";

const createApp = () => {
  const app = express();

  app.get("/operativo", (_req, _res, next) => {
    next(new AppError(404, "RECURSO_NO_ENCONTRADO", "No existe"));
  });

  app.get("/interno", () => {
    throw new Error("detalle interno que no debe salir");
  });

  app.use(createErrorHandler(createSilentLogger()));
  return app;
};

describe("errorHandler", () => {
  it("expone los errores operativos con su código", async () => {
    const response = await request(createApp()).get("/operativo");

    expect(response.status).toBe(404);
    expect(response.body).toEqual({
      error: {
        code: "RECURSO_NO_ENCONTRADO",
        message: "No existe",
        details: [],
      },
    });
  });

  it("oculta el detalle de los errores internos", async () => {
    const response = await request(createApp()).get("/interno");

    expect(response.status).toBe(500);
    expect(response.body.error.code).toBe("INTERNAL_ERROR");
    expect(response.body.error.message).toBe("Error interno del servidor");
    expect(JSON.stringify(response.body)).not.toContain("detalle interno");
  });
});
