import { describe, expect, it } from "vitest";

import { toGelfPayload } from "../../../src/infrastructure/logging/transports/graylog.js";

describe("toGelfPayload", () => {
  it("mapea los campos de Winston a GELF", () => {
    const payload = toGelfPayload(
      {
        level: "warn",
        message: "mensaje de prueba",
        service: "api",
        requestId: "abc-123",
        timestamp: "2026-11-11T10:00:00.000Z",
        extra: { intentos: 2 },
      },
      "host-1",
      "mi-proyecto",
    );

    expect(payload).toMatchObject({
      version: "1.1",
      host: "host-1",
      short_message: "mensaje de prueba",
      full_message: "mensaje de prueba",
      level: 4,
      _app: "mi-proyecto",
      _service: "api",
      _requestId: "abc-123",
    });
    expect(payload.timestamp).toBeCloseTo(
      Date.parse("2026-11-11T10:00:00.000Z") / 1000,
    );
    expect(payload._extra).toBe('{"intentos":2}');
  });

  it("trunca short_message a 64 caracteres y conserva el mensaje completo", () => {
    const payload = toGelfPayload(
      { level: "info", message: "x".repeat(100) },
      "host-1",
      "mi-proyecto",
    );

    expect(payload.short_message).toHaveLength(64);
    expect(payload.full_message).toHaveLength(100);
  });

  it("usa el stack como full_message cuando existe", () => {
    const payload = toGelfPayload(
      {
        level: "error",
        message: "fallo",
        stack: "Error: fallo\n    at prueba",
      },
      "host-1",
      "mi-proyecto",
    );

    expect(payload.level).toBe(3);
    expect(payload.full_message).toContain("at prueba");
  });
});
