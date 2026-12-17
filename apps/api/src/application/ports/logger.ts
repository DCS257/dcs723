export type LogMeta = Record<string, unknown>;

/**
 * Puerto de logging. Las capas internas dependen de esta interfaz y no de Winston.
 * La implementación concreta vive en `infrastructure/logging/`.
 */
export interface Logger {
  debug(message: string, meta?: LogMeta): void;
  info(message: string, meta?: LogMeta): void;
  warn(message: string, meta?: LogMeta): void;
  error(message: string, meta?: LogMeta): void;
  child(bindings: LogMeta): Logger;
  /** Vacía los logs pendientes antes del apagado. */
  flush(): Promise<void>;
}
