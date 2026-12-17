import { afterEach, describe, expect, it, vi } from "vitest";

import { GraylogTransport } from "../../../src/infrastructure/logging/transports/graylog.js";

const createTransport = (maxPending?: number) =>
  new GraylogTransport({
    host: "localhost",
    port: 12201,
    protocol: "http",
    path: "/gelf",
    appName: "api",
    timeoutMs: 1000,
    maxPending,
  });

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("GraylogTransport", () => {
  it("envía el log a Graylog y emite logged", async () => {
    const fetchMock = vi.fn().mockResolvedValue({ ok: true, status: 202 });
    vi.stubGlobal("fetch", fetchMock);

    const transport = createTransport();
    const logged = new Promise((resolve) => transport.on("logged", resolve));

    transport.log(
      {
        level: "info",
        message: "hola",
        timestamp: new Date().toISOString(),
      },
      () => {},
    );

    await logged;
    await vi.waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(1));

    const [, init] = fetchMock.mock.calls[0] as [
      URL,
      { method: string; body: Buffer },
    ];
    expect(init.method).toBe("POST");
    expect(init.body.length).toBeGreaterThan(0);

    transport.close();
  });

  it("no tumba la API si Graylog responde con error", async () => {
    const stderr = vi
      .spyOn(process.stderr, "write")
      .mockImplementation(() => true);
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue({ ok: false, status: 500 }),
    );

    const transport = createTransport();
    transport.log({ level: "error", message: "fallo" }, () => {});

    await vi.waitFor(() => expect(stderr).toHaveBeenCalled());
    expect(String(stderr.mock.calls[0]?.[0])).toContain("Graylog");

    transport.close();
  });

  it("descarta logs cuando se supera el máximo de envíos pendientes", async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);

    const transport = createTransport(0);
    const callback = vi.fn();

    transport.log({ level: "info", message: "descartado" }, callback);

    expect(callback).toHaveBeenCalled();
    expect(fetchMock).not.toHaveBeenCalled();

    transport.close();
  });
});
