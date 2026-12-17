import express from "express";
import request from "supertest";
import { describe, expect, it } from "vitest";

import { createErrorHandler } from "../../../../../src/interfaces/http/express/middlewares/error-handler.js";
import { createSilentLogger } from "../../../../doubles/silent-logger.js";
import { notFound } from "../../../../../src/interfaces/http/express/middlewares/not-found.js";

const createApp = () => {
  const app = express();
  app.get("/existe", (_req, res) => {
    res.status(200).json({ ok: true });
  });
  app.use(notFound);
  app.use(createErrorHandler(createSilentLogger()));
  return app;
};

describe("notFound", () => {
  it("devuelve 404 con el formato de error unificado", async () => {
    const response = await request(createApp()).get("/no-existe");

    expect(response.status).toBe(404);
    expect(response.body.error.code).toBe("NOT_FOUND");
    expect(response.body.error.message).toContain("/no-existe");
  });

  it("no intercepta las rutas existentes", async () => {
    const response = await request(createApp()).get("/existe");

    expect(response.status).toBe(200);
    expect(response.body).toEqual({ ok: true });
  });
});
