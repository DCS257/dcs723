
import { describe, it, expect } from "vitest";
import request from "supertest";
import { createApp } from "../../../../../src/app.js";
import { createSilentLogger } from "../../../../doubles/silent-logger.js";

describe("Health endpoint", () => {
  const app = createApp({ corsOrigin: "*", logger: createSilentLogger() });

  it("debe devolver estado 200", async () => {
    const response = await request(app)
      .get("/api/v1/health");

    expect(response.status).toBe(200);
  });

  it("debe devolver status ok", async () => {
    const response = await request(app)
      .get("/api/v1/health");

    expect(response.body).toEqual({
      status: "ok",
    });
  });
});
