import { createApp } from "../app.js";
import {
  createWinstonLogger,
  toLoggerPort,
} from "../infrastructure/logging/logger.js";
import type { Env } from "./env.js";

/**
 * Composition root: el único lugar que conoce todas las capas.
 * Construye las dependencias concretas y las entrega a la aplicación.
 */
export const createContainer = (config: Env) => {
  const logger = toLoggerPort(createWinstonLogger(config));
  const app = createApp({ corsOrigin: config.corsOrigin, logger });

  return { app, logger };
};
