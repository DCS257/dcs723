import http from "node:http";
import type { AddressInfo } from "node:net";

import { afterEach, describe, expect, it, vi } from "vitest";

import { CaptchaProviderUnavailableError } from "../../../src/application/errors/registration-errors.js";
import { GoogleRecaptchaVerifier } from "../../../src/infrastructure/captcha/google-recaptcha-verifier.js";
import { createCapturingLogger } from "../../doubles/capturing-logger.js";

const servers: http.Server[] = [];

const startServer = (
  handler: http.RequestListener,
): Promise<{ url: string; server: http.Server }> =>
  new Promise((resolve) => {
    const server = http.createServer(handler);
    servers.push(server);
    server.listen(0, "127.0.0.1", () => {
      const address = server.address() as AddressInfo;
      resolve({ url: `http://127.0.0.1:${address.port}/siteverify`, server });
    });
  });

afterEach(async () => {
  await Promise.all(
    servers
      .splice(0)
      .map(
        (server) =>
          new Promise<void>((resolve) => {
            server.closeAllConnections?.();
            server.close(() => resolve());
          }),
      ),
  );
});

describe("GoogleRecaptchaVerifier", () => {
  it("acepta un token válido y envía secret, response y remoteip", async () => {
    let body = "";
    const { url } = await startServer((req, res) => {
      req.setEncoding("utf8");
      req.on("data", (chunk: string) => {
        body += chunk;
      });
      req.on("end", () => {
        res.writeHead(200, { "Content-Type": "application/json" });
        res.end(JSON.stringify({ success: true }));
      });
    });
    const verifier = new GoogleRecaptchaVerifier({
      secretKey: "secreto-no-log",
      verifyUrl: url,
      timeoutMs: 1000,
    });

    const result = await verifier.verify({
      token: "token-captcha",
      remoteIp: "192.0.2.10",
    });

    expect(result).toEqual({ isValid: true });
    const params = new URLSearchParams(body);
    expect(params.get("secret")).toBe("secreto-no-log");
    expect(params.get("response")).toBe("token-captcha");
    expect(params.get("remoteip")).toBe("192.0.2.10");
  });

  it.each([
    ["timeout-or-duplicate"],
    ["invalid-input-response"],
    ["missing-input-response"],
  ])("rechaza token inválido/expirado/usado (%s)", async (errorCode) => {
    const { url } = await startServer((_req, res) => {
      res.writeHead(200, { "Content-Type": "application/json" });
      res.end(
        JSON.stringify({ success: false, "error-codes": [errorCode] }),
      );
    });
    const verifier = new GoogleRecaptchaVerifier({
      secretKey: "secreto",
      verifyUrl: url,
      timeoutMs: 1000,
    });

    await expect(verifier.verify({ token: "token-malo" })).resolves.toEqual({
      isValid: false,
      errorCodes: [errorCode],
    });
  });

  it("falla como CAPTCHA_UNAVAILABLE ante 5xx", async () => {
    const { url } = await startServer((_req, res) => {
      res.writeHead(503, { "Content-Type": "application/json" });
      res.end("{}");
    });
    const verifier = new GoogleRecaptchaVerifier({
      secretKey: "secreto",
      verifyUrl: url,
      timeoutMs: 1000,
    });

    await expect(verifier.verify({ token: "token" })).rejects.toBeInstanceOf(
      CaptchaProviderUnavailableError,
    );
  });

  it("falla cerrado por timeout", async () => {
    const { url } = await startServer((_req, _res) => {
      // No responde.
    });
    const verifier = new GoogleRecaptchaVerifier({
      secretKey: "secreto",
      verifyUrl: url,
      timeoutMs: 30,
    });

    await expect(verifier.verify({ token: "token" })).rejects.toBeInstanceOf(
      CaptchaProviderUnavailableError,
    );
  });

  it("rechaza sin token vacío y no registra secreto ni token en logs", async () => {
    const fetchImpl = vi.fn();
    const captured = createCapturingLogger();
    const verifier = new GoogleRecaptchaVerifier({
      secretKey: "secreto-super-secreto",
      verifyUrl: "https://example.test/siteverify",
      timeoutMs: 100,
      fetchImpl: fetchImpl as unknown as typeof fetch,
      logger: captured.logger,
    });

    const empty = await verifier.verify({ token: "" });
    expect(empty).toEqual({
      isValid: false,
      errorCodes: ["missing-input-response"],
    });
    expect(fetchImpl).not.toHaveBeenCalled();

    fetchImpl.mockResolvedValue(
      new Response(JSON.stringify({ success: false, "error-codes": ["bad"] }), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      }),
    );
    await verifier.verify({ token: "token-sensible" });

    const logs = JSON.stringify(captured.entries);
    expect(logs).not.toContain("secreto-super-secreto");
    expect(logs).not.toContain("token-sensible");
  });
});
