import { apiReference } from "@scalar/express-api-reference";
import cors from "cors";
import express from "express";

import type { Logger } from "./application/ports/logger.js";
import { createErrorHandler } from "./interfaces/http/express/middlewares/error-handler.js";
import { notFound } from "./interfaces/http/express/middlewares/not-found.js";
import { createRequestLogger } from "./interfaces/http/express/middlewares/request-logger.js";
import {
  createHttpsRedirect,
  securityHeaders,
} from "./interfaces/http/express/middlewares/security.js";
import { healthRouter } from "./interfaces/http/express/routes/health.js";
import {
  createRegistrationsRouter,
  type RegistrationRouterDependencies,
} from "./interfaces/http/express/routes/registrations.js";
import { openApiDocument } from "./interfaces/http/openapi/document.js";

export interface AppDependencies {
  corsOrigin: string;
  logger: Logger;
  nodeEnv?: "development" | "test" | "staging" | "production";
  trustProxy?: boolean | number | string;
  forceHttps?: boolean;
  registrations?: RegistrationRouterDependencies;
}

/**
 * Construye la aplicación Express sin levantar el servidor.
 * Las dependencias llegan desde `composition/`; este módulo no lee el entorno.
 */
export const createApp = ({
  corsOrigin,
  logger,
  nodeEnv = "development",
  trustProxy = false,
  forceHttps,
  registrations,
}: AppDependencies) => {
  const app = express();

  app.disable("x-powered-by");
  app.set("trust proxy", trustProxy);

  // Antes de express.json() para que los errores de parseo también tengan logger.
  app.use(createRequestLogger(logger));
  app.use(securityHeaders);
  app.use(createHttpsRedirect({ nodeEnv, forceHttps }));
  app.use(
    cors({
      origin: (requestOrigin, callback) => {
        if (requestOrigin === undefined || requestOrigin === corsOrigin) {
          callback(null, true);
          return;
        }
        callback(null, false);
      },
      credentials: false,
      methods: ["GET", "POST", "OPTIONS"],
      allowedHeaders: ["Content-Type", "X-Request-Id"],
      maxAge: 600,
    }),
  );
  app.use(express.json({ limit: "100kb" }));

  // Documento OpenAPI (contratos) y documentación interactiva con Scalar.
  app.get("/openapi.json", (_req, res) => {
    res.json(openApiDocument);
  });
  app.use(
    "/reference",
    apiReference({
      url: "/openapi.json",
      theme: "default",
    }),
  );

  app.use("/api/v1/health", healthRouter);

  if (registrations !== undefined) {
    app.use(
      "/api/v1/registrations",
      createRegistrationsRouter(registrations),
    );
  }

  // 404 unificado y, siempre al final, el manejador de errores.
  app.use(notFound);
  app.use(createErrorHandler(logger));

  return app;
};
