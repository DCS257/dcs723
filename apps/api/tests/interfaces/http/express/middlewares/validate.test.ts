import express from "express";
import request from "supertest";
import { describe, expect, it } from "vitest";
import { z } from "zod";

import { createErrorHandler } from "../../../../../src/interfaces/http/express/middlewares/error-handler.js";
import { createSilentLogger } from "../../../../doubles/silent-logger.js";
import { validate } from "../../../../../src/interfaces/http/express/middlewares/validate.js";

const createApp = () => {
  const app = express();
  app.use(express.json());

  app.post(
    "/test",
    validate({ body: z.object({ email: z.email() }) }),
    (_req, res) => {
      res.status(204).end();
    },
  );

  app.get(
    "/query",
    validate({ query: z.object({ page: z.coerce.number().int().positive() }) }),
    (req, res) => {
      res.json({ page: req.query.page });
    },
  );

  app.use(createErrorHandler(createSilentLogger()));
  return app;
};

describe("validate", () => {
  it("deja pasar una petición válida", async () => {
    const response = await request(createApp())
      .post("/test")
      .send({ email: "usuario@example.com" });

    expect(response.status).toBe(204);
  });

  it("devuelve 422 con el detalle del campo inválido", async () => {
    const response = await request(createApp())
      .post("/test")
      .send({ email: "no-es-un-email" });

    expect(response.status).toBe(422);
    expect(response.body.error.code).toBe("VALIDATION_ERROR");
    expect(response.body.error.details).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ field: "body.email" }),
      ]),
    );
  });

  it("expone en req.query los valores coercionados", async () => {
    const response = await request(createApp()).get("/query?page=3");

    expect(response.status).toBe(200);
    expect(response.body).toEqual({ page: 3 });
  });
});
