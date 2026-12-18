import type { Logger } from "../../../../application/ports/logger.js";

declare global {
  namespace Express {
    interface Request {
      /** Identificador de correlación de la petición. */
      id: string;
      /** Logger hijo con el requestId de la petición. */
      log: Logger;
      /** Contexto de autenticación expuesto por `requireSession` (sin token). */
      auth?: {
        userId: string;
        sessionId: string;
      };
    }
  }
}

export {};
