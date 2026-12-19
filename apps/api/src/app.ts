import { apiReference } from "@scalar/express-api-reference";
import cors from "cors";
import express from "express";

import { CSRF_HEADER_NAME } from "@dcs723/contracts/registration-validation";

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
  createAuthRouter,
  type AuthRouterDependencies,
} from "./interfaces/http/express/routes/auth.js";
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
  auth?: AuthRouterDependencies;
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
  auth,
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
      credentials: true,
      methods: ["GET", "POST", "OPTIONS"],
      allowedHeaders: ["Content-Type", "X-Request-Id", CSRF_HEADER_NAME],
      maxAge: 600,
    }),
  );
  // Las respuestas de autenticación nunca se cachean, incluso si el JSON es
  // inválido o demasiado grande y falla antes de entrar al router.
  app.use((req, res, next) => {
    if (req.path.startsWith("/api/v1/auth")) {
      res.setHeader("Cache-Control", "no-store");
    }
    next();
  });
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

  if (auth !== undefined) {
    app.use("/api/v1/auth", createAuthRouter(auth));
  }

  // 404 unificado y, siempre al final, el manejador de errores.
  app.use(notFound);
  app.use(createErrorHandler(logger));

  return app;
};
