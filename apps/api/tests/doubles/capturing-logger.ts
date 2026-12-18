import type {
  Logger,
  LogMeta,
} from "../../src/application/ports/logger.js";

export interface LogEntry {
  level: "debug" | "info" | "warn" | "error";
  message: string;
  meta?: LogMeta;
}

export interface CapturingLogger {
  logger: Logger;
  entries: LogEntry[];
  bindings: LogMeta[];
}

export const createCapturingLogger = (): CapturingLogger => {
  const entries: LogEntry[] = [];
  const bindings: LogMeta[] = [];

  const create = (childBindings: LogMeta): Logger => {
    const logger: Logger = {
      debug: (message, meta) => {
        entries.push({
          level: "debug",
          message,
          meta: { ...childBindings, ...meta },
        });
      },
      info: (message, meta) => {
        entries.push({
          level: "info",
          message,
          meta: { ...childBindings, ...meta },
        });
      },
      warn: (message, meta) => {
        entries.push({
          level: "warn",
          message,
          meta: { ...childBindings, ...meta },
        });
      },
      error: (message, meta) => {
        entries.push({
          level: "error",
          message,
          meta: { ...childBindings, ...meta },
        });
      },
      child: (meta) => create({ ...childBindings, ...meta }),
      flush: () => Promise.resolve(),
    };
    return logger;
  };

  return {
    logger: create({}),
    entries,
    bindings,
  };
};
