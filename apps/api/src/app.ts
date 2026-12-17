import { apiReference } from "@scalar/express-api-reference";
import cors from "cors";
import express from "express";

import type { Logger } from "./application/ports/logger.js";
import { createErrorHandler } from "./interfaces/http/express/middlewares/error-handler.js";
import { notFound } from "./interfaces/http/express/middlewares/not-found.js";
import { createRequestLogger } from "./interfaces/http/express/middlewares/request-logger.js";
import { healthRouter } from "./interfaces/http/express/routes/health.js";
import { openApiDocument } from "./interfaces/http/openapi/document.js";

export interface AppDependencies {
  corsOrigin: string;
  logger: Logger;
}

/**
 * Construye la aplicación Express sin levantar el servidor.
 * Las dependencias llegan desde `composition/`; este módulo no lee el entorno.
 */
export const createApp = ({ corsOrigin, logger }: AppDependencies) => {
  const app = express();

  app.use(cors({ origin: corsOrigin }));
  // Antes de express.json() para que los errores de parseo también tengan logger.
  app.use(createRequestLogger(logger));
  app.use(express.json());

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

  // 404 unificado y, siempre al final, el manejador de errores.
  app.use(notFound);
  app.use(createErrorHandler(logger));

  return app;
};
