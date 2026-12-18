import express from "express";
import request from "supertest";
import { describe, expect, it } from "vitest";

import {
  createHttpsRedirect,
  securityHeaders,
  CONTENT_SECURITY_POLICY,
} from "../../../../../src/interfaces/http/express/middlewares/security.js";
import { createApp } from "../../../../../src/app.js";
import {
  createHttpsServerOptions,
  isTlsVersionSupported,
  MIN_TLS_VERSION,
} from "../../../../../src/interfaces/http/express/security/tls-policy.js";
import { createSilentLogger } from "../../../../doubles/silent-logger.js";

const createSecureApp = () => {
  const app = express();
  app.use(securityHeaders);
  app.get("/", (_req, res) => {
    res.json({ ok: true });
  });
  return app;
};

describe("transporte seguro y cabeceras", () => {
  it("incluye HSTS, nosniff, frame, referrer y CSP con reCAPTCHA", async () => {
    const response = await request(createSecureApp()).get("/");

    expect(response.headers["strict-transport-security"]).toContain(
      "max-age=31536000",
    );
    expect(response.headers["x-content-type-options"]).toBe("nosniff");
    expect(response.headers["x-frame-options"]).toBe("DENY");
    expect(response.headers["referrer-policy"]).toBe(
      "strict-origin-when-cross-origin",
    );
    expect(response.headers["content-security-policy"]).toBe(
      CONTENT_SECURITY_POLICY,
    );
    expect(response.headers["content-security-policy"]).toContain(
      "https://www.google.com",
    );
  });

  it("redirige HTTP a HTTPS fuera de local sin exponer cookies", async () => {
    const app = express();
    app.use(createHttpsRedirect({ nodeEnv: "production" }));
    app.get("/api/v1/registrations", (_req, res) => {
      res.json({ ok: true });
    });

    const response = await request(app)
      .post("/api/v1/registrations")
      .set("Host", "api.example.test");

    expect(response.status).toBe(301);
    expect(response.headers.location).toBe(
      "https://api.example.test/api/v1/registrations",
    );
  });

  it("no redirige cuando la petición ya es HTTPS con trust proxy explícito", async () => {
    const app = createApp({
      corsOrigin: "https://app.example.test",
      logger: createSilentLogger(),
      nodeEnv: "production",
      trustProxy: "loopback",
    });

    const response = await request(app)
      .get("/api/v1/health")
      .set("X-Forwarded-Proto", "https");

    expect(response.status).toBe(200);
  });

  it("CORS restringe el origen configurado y el cuerpo tiene límite", async () => {
    const app = createApp({
      corsOrigin: "https://app.example.test",
      logger: createSilentLogger(),
      nodeEnv: "test",
    });

    const allowed = await request(app)
      .get("/api/v1/health")
      .set("Origin", "https://app.example.test");
    expect(allowed.headers["access-control-allow-origin"]).toBe(
      "https://app.example.test",
    );
    // La cookie de sesión viaja con credenciales desde el origen permitido.
    expect(allowed.headers["access-control-allow-credentials"]).toBe("true");

    const rejected = await request(app)
      .get("/api/v1/health")
      .set("Origin", "https://evil.example.test");
    expect(rejected.headers["access-control-allow-origin"]).toBeUndefined();

    const tooLarge = await request(app)
      .post("/api/v1/registrations")
      .set("Content-Type", "application/json")
      .send(JSON.stringify({ email: "a".repeat(120_000) }));
    expect(tooLarge.status).toBe(413);
    expect(tooLarge.body.error.code).toBe("PAYLOAD_TOO_LARGE");
    expect(tooLarge.headers["set-cookie"]).toBeUndefined();
  });

  it("TLS inferior a 1.2 se rechaza según la política versionada", () => {
    expect(MIN_TLS_VERSION).toBe("TLSv1.2");
    expect(isTlsVersionSupported("TLSv1")).toBe(false);
    expect(isTlsVersionSupported("TLSv1.1")).toBe(false);
    expect(isTlsVersionSupported("TLSv1.2")).toBe(true);
    expect(isTlsVersionSupported("TLSv1.3")).toBe(true);
    expect(isTlsVersionSupported(undefined)).toBe(false);

    const options = createHttpsServerOptions({
      cert: "cert",
      key: "key",
    });
    expect(options.minVersion).toBe("TLSv1.2");
    expect(options.maxVersion).toBe("TLSv1.3");
  });
});
