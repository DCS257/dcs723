import express from "express";
import request from "supertest";
import { describe, expect, it } from "vitest";

import { AppError } from "../../../../../src/interfaces/http/express/errors/app-error.js";
import { createErrorHandler } from "../../../../../src/interfaces/http/express/middlewares/error-handler.js";
import { createCapturingLogger } from "../../../../doubles/capturing-logger.js";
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

  it("registra 4xx como warn y 5xx como error sin incluir el cuerpo", async () => {
    const captured = createCapturingLogger();
    const app = express();
    app.use(express.json());
    app.use((req, _res, next) => {
      req.log = captured.logger.child({ requestId: "req-obs" });
      next();
    });
    app.post("/validacion", (_req, _res, next) => {
      next(
        new AppError(422, "VALIDATION_ERROR", "La petición no es válida", [
          { field: "body.email", code: "INVALID_EMAIL_FORMAT", message: "x" },
        ]),
      );
    });
    app.post("/interno", (_req, _res, next) => {
      next(new Error("fallo interno"));
    });
    app.use(createErrorHandler(captured.logger));

    await request(app)
      .post("/validacion")
      .send({ email: "no-valido", password: "Clave#2026" });
    await request(app).post("/interno").send({ password: "Clave#2026" });

    const validationLog = captured.entries.find(
      (entry) => entry.level === "warn",
    );
    const internalLog = captured.entries.find(
      (entry) => entry.level === "error",
    );
    expect(validationLog?.meta?.requestId).toBe("req-obs");
    expect(internalLog?.meta?.requestId).toBe("req-obs");
    const serialized = JSON.stringify(captured.entries);
    expect(serialized).not.toContain("Clave#2026");
    expect(serialized).not.toContain("no-valido");
  });
});
