import { describe, expect, it } from "vitest";

import { buildLogFilename } from "../../../src/infrastructure/logging/logger.js";

describe("buildLogFilename", () => {
  it("genera YYYYMMDD_servicio.log en UTC", () => {
    const date = new Date("2026-11-11T23:30:00.000Z");

    expect(buildLogFilename(date, "mi-proyecto", true)).toBe(
      "20261111_mi-proyecto.log",
    );
  });

  it("usa la fecha local cuando utc es false", () => {
    const date = new Date(2026, 10, 11, 12, 0, 0);

    expect(buildLogFilename(date, "mi-proyecto", false)).toBe(
      "20261111_mi-proyecto.log",
    );
  });
});
