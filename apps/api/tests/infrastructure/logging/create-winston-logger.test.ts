import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";

import { afterEach, describe, expect, it, vi } from "vitest";

import {
  createWinstonLogger,
  type LoggerOptions,
} from "../../../src/infrastructure/logging/logger.js";

const baseOptions: LoggerOptions = {
  nodeEnv: "test",
  logLevel: "info",
  logServiceName: "api-test",
  logDir: "logs",
  logToFile: false,
  logFileRetentionDays: 30,
  logFileCompress: false,
  logFileUtc: true,
  graylogEnabled: false,
  graylogHost: "localhost",
  graylogPort: 12201,
  graylogProtocol: "http",
  graylogPath: "/gelf",
  graylogTimeoutMs: 3000,
};

afterEach(() => {
  vi.restoreAllMocks();
});

describe("createWinstonLogger", () => {
  it("configura los transportes de archivo y Graylog cuando están activos", () => {
    const logDir = mkdtempSync(path.join(os.tmpdir(), "api-logs-"));

    const logger = createWinstonLogger({
      ...baseOptions,
      logToFile: true,
      logDir,
      graylogEnabled: true,
    });

    // consola + archivo rotativo + Graylog
    expect(logger.transports).toHaveLength(3);

    // No se elimina logDir: el transporte puede tener escrituras en vuelo.
    logger.close();
  });

  it("registra en stderr si no puede preparar la carpeta de logs", () => {
    const stderr = vi
      .spyOn(process.stderr, "write")
      .mockImplementation(() => true);

    // Un archivo normal no puede usarse como directorio de logs.
    const parent = mkdtempSync(path.join(os.tmpdir(), "api-logs-"));
    const blocker = path.join(parent, "no-es-un-directorio");
    writeFileSync(blocker, "");

    const logger = createWinstonLogger({
      ...baseOptions,
      logToFile: true,
      logDir: blocker,
    });

    expect(logger).toBeDefined();
    logger.close();
    expect(stderr).toHaveBeenCalled();
    stderr.mockRestore();
    rmSync(parent, { recursive: true, force: true });
  });
});
