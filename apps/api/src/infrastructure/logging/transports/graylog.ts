import os from "node:os";
import { gzip } from "node:zlib";

import TransportStream from "winston-transport";

const SYSLOG_LEVELS: Record<string, number> = {
  error: 3,
  warn: 4,
  info: 6,
  http: 6,
  verbose: 7,
  debug: 7,
  silly: 7,
};

const IGNORED_FIELDS = new Set([
  "level",
  "message",
  "service",
  "timestamp",
  "stack",
  "splat",
]);

const gzipAsync = (input: Buffer): Promise<Buffer> =>
  new Promise((resolve, reject) => {
    gzip(input, (error, result) => {
      if (error) {
        reject(error);
      } else {
        resolve(result);
      }
    });
  });

const toGelfValue = (value: unknown): string | number => {
  if (typeof value === "number" && Number.isFinite(value)) {
    return value;
  }
  if (typeof value === "string") {
    return value;
  }
  if (typeof value === "boolean") {
    return String(value);
  }
  if (value === null || value === undefined) {
    return "";
  }

  try {
    return JSON.stringify(value);
  } catch {
    return String(value);
  }
};

export interface GelfPayload {
  version: string;
  host: string;
  short_message: string;
  full_message: string;
  timestamp: number;
  level: number;
  [key: string]: string | number;
}

/** Convierte una entrada de Winston al formato GELF 1.1. */
export const toGelfPayload = (
  info: Record<string, unknown>,
  hostname: string,
  appName: string,
): GelfPayload => {
  const message =
    typeof info.message === "string" ? info.message : String(info.message ?? "");
  const stack = typeof info.stack === "string" ? info.stack : undefined;
  const level = typeof info.level === "string" ? info.level : "info";
  const parsedTimestamp =
    typeof info.timestamp === "string" ? Date.parse(info.timestamp) : Number.NaN;

  const payload: GelfPayload = {
    version: "1.1",
    host: hostname,
    short_message: message.slice(0, 64),
    full_message: stack ?? message,
    timestamp: Number.isNaN(parsedTimestamp)
      ? Date.now() / 1000
      : parsedTimestamp / 1000,
    level: SYSLOG_LEVELS[level] ?? 6,
    _app: appName,
    _service: typeof info.service === "string" ? info.service : appName,
  };

  for (const [key, value] of Object.entries(info)) {
    if (IGNORED_FIELDS.has(key)) {
      continue;
    }
    payload[key.startsWith("_") ? key : `_${key}`] = toGelfValue(value);
  }

  return payload;
};

export interface GraylogTransportOptions
  extends TransportStream.TransportStreamOptions {
  host: string;
  port: number;
  protocol: "http" | "https";
  path: string;
  appName: string;
  timeoutMs: number;
  maxPending?: number;
}

/**
 * Transporte GELF HTTP para Graylog.
 * Es fail-open: un fallo de Graylog nunca bloquea ni tumba la API.
 */
export class GraylogTransport extends TransportStream {
  private readonly url: URL;
  private readonly appName: string;
  private readonly timeoutMs: number;
  private readonly maxPending: number;
  private pending = 0;
  private dropped = 0;

  constructor(options: GraylogTransportOptions) {
    super(options);
    this.url = new URL(
      options.path,
      `${options.protocol}://${options.host}:${options.port}`,
    );
    this.appName = options.appName;
    this.timeoutMs = options.timeoutMs;
    this.maxPending = options.maxPending ?? 500;
  }

  override log(info: Record<string, unknown>, callback: () => void): void {
    setImmediate(() => this.emit("logged", info));

    if (this.pending >= this.maxPending) {
      this.dropped += 1;
      callback();
      return;
    }

    this.pending += 1;
    void this.send(info)
      .catch((error: unknown) => {
        process.stderr.write(
          `[graylog] No se pudo enviar el log: ${
            error instanceof Error ? error.message : String(error)
          }\n`,
        );
      })
      .finally(() => {
        this.pending -= 1;
      });

    callback();
  }

  override close(): void {
    super.close?.();
  }

  private async send(info: Record<string, unknown>): Promise<void> {
    const payload = toGelfPayload(info, os.hostname(), this.appName);
    const body = await gzipAsync(
      Buffer.from(JSON.stringify(payload), "utf8"),
    );

    const response = await fetch(this.url, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "Content-Encoding": "gzip",
      },
      body,
      signal: AbortSignal.timeout(this.timeoutMs),
    });

    if (!response.ok) {
      throw new Error(`Graylog respondió con estado ${response.status}`);
    }
  }
}
