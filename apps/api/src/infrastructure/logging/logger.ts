import { mkdirSync } from "node:fs";
import path from "node:path";

import winston from "winston";
import DailyRotateFile from "winston-daily-rotate-file";
import type TransportStream from "winston-transport";

import type { Logger, LogMeta } from "../../application/ports/logger.js";
import { GraylogTransport } from "./transports/graylog.js";

/** Opciones de logging. `composition/` las proporciona desde el entorno validado. */
export interface LoggerOptions {
  nodeEnv: string;
  logLevel: string;
  logServiceName: string;
  logDir: string;
  logToFile: boolean;
  logFileRetentionDays: number;
  logFileCompress: boolean;
  logFileUtc: boolean;
  graylogEnabled: boolean;
  graylogHost: string;
  graylogPort: number;
  graylogProtocol: "http" | "https";
  graylogPath: string;
  graylogTimeoutMs: number;
}

const SENSITIVE_KEYS = new Set([
  "authorization",
  "cookie",
  "set-cookie",
  "password",
  "token",
  "secret",
  "jwt",
]);

const redactValue = (value: unknown, seen: WeakSet<object>): unknown => {
  if (Array.isArray(value)) {
    return value.map((item) => redactValue(item, seen));
  }

  if (value !== null && typeof value === "object") {
    if (seen.has(value)) {
      return "[Circular]";
    }
    seen.add(value);

    const redacted: Record<string, unknown> = {};
    for (const [key, entry] of Object.entries(value)) {
      redacted[key] = SENSITIVE_KEYS.has(key.toLowerCase())
        ? "[redacted]"
        : redactValue(entry, seen);
    }
    return redacted;
  }

  return value;
};

/** Elimina credenciales y secretos antes de que lleguen a cualquier transporte. */
const redact = winston.format((info) => {
  const redacted = redactValue(info, new WeakSet<object>());
  return Object.assign(info, redacted as Record<string, unknown>);
});

/**
 * Formato canónico del archivo diario: YYYYMMDD_<servicio>.log.
 * Se exporta para poder validarlo en pruebas sin tocar el sistema de archivos.
 */
export const buildLogFilename = (
  date: Date,
  serviceName: string,
  utc = true,
): string => {
  const year = utc ? date.getUTCFullYear() : date.getFullYear();
  const month = String((utc ? date.getUTCMonth() : date.getMonth()) + 1).padStart(
    2,
    "0",
  );
  const day = String(utc ? date.getUTCDate() : date.getDate()).padStart(2, "0");
  return `${year}${month}${day}_${serviceName}.log`;
};

/** Crea la instancia Winston con sus transportes. Sin estado global. */
export const createWinstonLogger = (options: LoggerOptions): winston.Logger => {
  const transports: TransportStream[] = [
    new winston.transports.Console({
      format:
        options.nodeEnv === "development"
          ? winston.format.combine(
              winston.format.colorize(),
              winston.format.printf(
                ({ timestamp, level, message }) =>
                  `${String(timestamp)} ${level}: ${String(message)}`,
              ),
            )
          : winston.format.json(),
    }),
  ];

  if (options.logToFile) {
    try {
      mkdirSync(options.logDir, { recursive: true });

      const fileTransport = new DailyRotateFile({
        dirname: options.logDir,
        filename: `%DATE%_${options.logServiceName}.log`,
        datePattern: "YYYYMMDD",
        utc: options.logFileUtc,
        maxFiles: `${options.logFileRetentionDays}d`,
        zippedArchive: options.logFileCompress,
        auditFile: path.join(options.logDir, ".winston-audit.json"),
        format: winston.format.json(),
      });

      fileTransport.on("error", (error: Error) => {
        process.stderr.write(
          `[logger] Error al escribir el archivo de logs: ${error.message}\n`,
        );
      });

      transports.push(fileTransport);
    } catch (error) {
      process.stderr.write(
        `[logger] No se pudo preparar la carpeta de logs "${options.logDir}": ${
          error instanceof Error ? error.message : String(error)
        }\n`,
      );
    }
  }

  if (options.graylogEnabled) {
    transports.push(
      new GraylogTransport({
        host: options.graylogHost,
        port: options.graylogPort,
        protocol: options.graylogProtocol,
        path: options.graylogPath,
        appName: options.logServiceName,
        timeoutMs: options.graylogTimeoutMs,
      }),
    );
  }

  return winston.createLogger({
    level: options.logLevel === "silent" ? "info" : options.logLevel,
    silent: options.logLevel === "silent" || options.nodeEnv === "test",
    defaultMeta: { service: options.logServiceName },
    format: winston.format.combine(
      winston.format.timestamp(),
      winston.format.errors({ stack: true }),
      redact(),
    ),
    transports,
    exitOnError: false,
  });
};

/** Adapta una instancia Winston al puerto `Logger` de la aplicación. */
export const toLoggerPort = (instance: winston.Logger): Logger => ({
  debug: (message: string, meta?: LogMeta) => {
    instance.debug(message, meta);
  },
  info: (message: string, meta?: LogMeta) => {
    instance.info(message, meta);
  },
  warn: (message: string, meta?: LogMeta) => {
    instance.warn(message, meta);
  },
  error: (message: string, meta?: LogMeta) => {
    instance.error(message, meta);
  },
  child: (bindings: LogMeta) => toLoggerPort(instance.child(bindings)),
  flush: () =>
    new Promise<void>((resolve) => {
      instance.on("finish", resolve);
      instance.end();
    }),
});
