import type { Logger } from "../../src/application/ports/logger.js";

/** Logger sin salida para pruebas que no verifican logs. */
export const createSilentLogger = (): Logger => {
  const logger: Logger = {
    debug: () => undefined,
    info: () => undefined,
    warn: () => undefined,
    error: () => undefined,
    child: () => logger,
    flush: () => Promise.resolve(),
  };

  return logger;
};
