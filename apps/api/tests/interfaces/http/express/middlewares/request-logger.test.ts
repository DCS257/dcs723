import express from "express";
import request from "supertest";
import { describe, expect, it } from "vitest";

import { createRequestLogger } from "../../../../../src/interfaces/http/express/middlewares/request-logger.js";
import { createSilentLogger } from "../../../../doubles/silent-logger.js";

const createApp = () => {
  const app = express();
  app.use(createRequestLogger(createSilentLogger()));
  app.get("/ping", (req, res) => {
    res.json({ id: req.id });
  });
  return app;
};

describe("requestLogger", () => {
  it("genera un requestId y lo devuelve en la cabecera", async () => {
    const response = await request(createApp()).get("/ping");

    expect(response.status).toBe(200);
    expect(response.headers["x-request-id"]).toMatch(
      /^[0-9a-f-]{36}$/,
    );
    expect(response.body.id).toBe(response.headers["x-request-id"]);
  });

  it("respeta un X-Request-Id entrante válido", async () => {
    const response = await request(createApp())
      .get("/ping")
      .set("X-Request-Id", "peticion-123");

    expect(response.headers["x-request-id"]).toBe("peticion-123");
    expect(response.body.id).toBe("peticion-123");
  });

  it("ignora un X-Request-Id con caracteres no permitidos", async () => {
    const response = await request(createApp())
      .get("/ping")
      .set("X-Request-Id", "no valido!");

    expect(response.headers["x-request-id"]).not.toBe("no valido!");
  });
});
