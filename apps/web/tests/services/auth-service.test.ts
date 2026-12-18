import { CSRF_HEADER_NAME } from "@dcs723/contracts/registration-validation";
import { describe, expect, it, vi } from "vitest";

import {
  AuthRequestError,
  createAuthService,
} from "../../src/services/auth-service";

const jsonResponse = (
  body: unknown,
  options: { status?: number; headers?: Record<string, string> } = {},
): Response =>
  new Response(JSON.stringify(body), {
    status: options.status ?? 200,
    headers: {
      "Content-Type": "application/json",
      ...options.headers,
    },
  });

describe("authService (TASK-018)", () => {
  it("getSession usa credentials include y guarda el CSRF en memoria", async () => {
    const fetchImpl = vi.fn().mockResolvedValue(
      jsonResponse({ authenticated: false, csrfToken: "csrf-1" }),
    );
    const service = createAuthService({
      baseUrl: "https://api.example.test/api/v1/",
      fetchImpl: fetchImpl as unknown as typeof fetch,
    });
    const controller = new AbortController();

    const result = await service.getSession({ signal: controller.signal });

    expect(result).toEqual({ authenticated: false, csrfToken: "csrf-1" });
    const [url, init] = fetchImpl.mock.calls[0] as [string, RequestInit];
    expect(url).toBe("https://api.example.test/api/v1/auth/session");
    expect(init.method).toBe("GET");
    expect(init.credentials).toBe("include");
    expect(init.signal).toBe(controller.signal);
  });

  it("login envía cookie/CSRF, conserva el correo literal y actualiza el CSRF", async () => {
    const fetchImpl = vi
      .fn()
      .mockResolvedValueOnce(
        jsonResponse({ authenticated: false, csrfToken: "csrf-1" }),
      )
      .mockResolvedValueOnce(
        jsonResponse(
          { status: "authenticated", csrfToken: "csrf-2" },
          { status: 200 },
        ),
      );
    const service = createAuthService({
      baseUrl: "https://api.example.test/api/v1",
      fetchImpl: fetchImpl as unknown as typeof fetch,
    });

    const result = await service.login({
      email: " Usuario@Example.com ",
      password: "Clave#2026",
      captchaToken: "captcha-token",
    });

    expect(result).toEqual({
      status: "authenticated",
      csrfToken: "csrf-2",
    });
    expect(fetchImpl).toHaveBeenCalledTimes(2);
    const [loginUrl, loginInit] = fetchImpl.mock.calls[1] as [string, RequestInit];
    expect(loginUrl).toBe("https://api.example.test/api/v1/auth/login");
    expect(loginInit.method).toBe("POST");
    expect(loginInit.credentials).toBe("include");
    expect(loginInit.headers).toEqual({
      "Content-Type": "application/json",
      [CSRF_HEADER_NAME]: "csrf-1",
    });
    expect(JSON.parse(loginInit.body as string)).toEqual({
      email: " Usuario@Example.com ",
      password: "Clave#2026",
      captchaToken: "captcha-token",
    });
  });

  it("un login posterior usa el CSRF regenerado tras autenticar", async () => {
    const fetchImpl = vi
      .fn()
      .mockResolvedValueOnce(
        jsonResponse({ authenticated: false, csrfToken: "csrf-1" }),
      )
      .mockResolvedValueOnce(
        jsonResponse({ status: "authenticated", csrfToken: "csrf-2" }),
      )
      .mockResolvedValueOnce(
        jsonResponse({ status: "authenticated", csrfToken: "csrf-3" }),
      );
    const service = createAuthService({
      baseUrl: "https://api.example.test/api/v1",
      fetchImpl: fetchImpl as unknown as typeof fetch,
    });

    await service.login({
      email: "a@example.com",
      password: "Clave#2026",
      captchaToken: "captcha",
    });
    await service.login({
      email: "b@example.com",
      password: "Clave#2026",
      captchaToken: "captcha",
    });

    expect(fetchImpl).toHaveBeenCalledTimes(3);
    const [, secondLoginInit] = fetchImpl.mock.calls[2] as [string, RequestInit];
    expect(
      (secondLoginInit.headers as Record<string, string>)[CSRF_HEADER_NAME],
    ).toBe("csrf-2");
  });

  it("reintenta una vez el login tras 403 CSRF_INVALID reobteniendo el token", async () => {
    const fetchImpl = vi
      .fn()
      .mockResolvedValueOnce(
        jsonResponse({ authenticated: false, csrfToken: "csrf-old" }),
      )
      .mockResolvedValueOnce(
        jsonResponse(
          { error: { code: "CSRF_INVALID", message: "x", details: [] } },
          { status: 403 },
        ),
      )
      .mockResolvedValueOnce(
        jsonResponse({ authenticated: false, csrfToken: "csrf-new" }),
      )
      .mockResolvedValueOnce(
        jsonResponse({ status: "authenticated", csrfToken: "csrf-auth" }),
      );
    const service = createAuthService({
      baseUrl: "https://api.example.test/api/v1",
      fetchImpl: fetchImpl as unknown as typeof fetch,
    });

    const result = await service.login({
      email: "usuario@example.com",
      password: "Clave#2026",
      captchaToken: "captcha",
    });

    expect(result.csrfToken).toBe("csrf-auth");
    expect(fetchImpl).toHaveBeenCalledTimes(4);
    const [retryUrl] = fetchImpl.mock.calls[2] as [string];
    expect(retryUrl).toContain("/auth/session");
    const [, retryInit] = fetchImpl.mock.calls[3] as [string, RequestInit];
    expect(
      (retryInit.headers as Record<string, string>)[CSRF_HEADER_NAME],
    ).toBe("csrf-new");
  });

  it("no reintenta más de una vez si persiste 403 CSRF_INVALID", async () => {
    const forbidden = () =>
      jsonResponse(
        { error: { code: "CSRF_INVALID", message: "x", details: [] } },
        { status: 403 },
      );
    const fetchImpl = vi
      .fn()
      .mockResolvedValueOnce(
        jsonResponse({ authenticated: false, csrfToken: "csrf-1" }),
      )
      .mockResolvedValueOnce(forbidden())
      .mockResolvedValueOnce(
        jsonResponse({ authenticated: false, csrfToken: "csrf-2" }),
      )
      .mockResolvedValueOnce(forbidden());
    const service = createAuthService({
      baseUrl: "https://api.example.test/api/v1",
      fetchImpl: fetchImpl as unknown as typeof fetch,
    });

    await expect(
      service.login({
        email: "usuario@example.com",
        password: "Clave#2026",
        captchaToken: "captcha",
      }),
    ).rejects.toMatchObject({ status: 403, code: "CSRF_INVALID" });
    expect(fetchImpl).toHaveBeenCalledTimes(4);
  });

  it("logout envía CSRF, limpia el token en memoria y reintenta una vez tras 403", async () => {
    const fetchImpl = vi
      .fn()
      .mockResolvedValueOnce(
        jsonResponse({ authenticated: true, csrfToken: "csrf-1" }),
      )
      .mockResolvedValueOnce(
        jsonResponse(
          { error: { code: "CSRF_INVALID", message: "x", details: [] } },
          { status: 403 },
        ),
      )
      .mockResolvedValueOnce(
        jsonResponse({ authenticated: true, csrfToken: "csrf-2" }),
      )
      .mockResolvedValueOnce(new Response(null, { status: 204 }));
    const service = createAuthService({
      baseUrl: "https://api.example.test/api/v1",
      fetchImpl: fetchImpl as unknown as typeof fetch,
    });

    await service.getSession();
    await service.logout();

    expect(fetchImpl).toHaveBeenCalledTimes(4);
    const [logoutUrl, logoutInit] = fetchImpl.mock.calls[1] as [string, RequestInit];
    expect(logoutUrl).toContain("/auth/logout");
    expect(logoutInit.method).toBe("POST");
    expect(logoutInit.credentials).toBe("include");
    expect(
      (logoutInit.headers as Record<string, string>)[CSRF_HEADER_NAME],
    ).toBe("csrf-1");
    const [, retryInit] = fetchImpl.mock.calls[3] as [string, RequestInit];
    expect(
      (retryInit.headers as Record<string, string>)[CSRF_HEADER_NAME],
    ).toBe("csrf-2");
  });

  const errorCases: [number, string, string][] = [
    [401, "LOGIN_FAILED", "LOGIN_FAILED"],
    [429, "RATE_LIMIT_EXCEEDED", "RATE_LIMIT_EXCEEDED"],
    [503, "CAPTCHA_UNAVAILABLE", "CAPTCHA_UNAVAILABLE"],
    [413, "PAYLOAD_TOO_LARGE", "PAYLOAD_TOO_LARGE"],
    [400, "BAD_REQUEST", "BAD_REQUEST"],
    [500, "INTERNAL_ERROR", "INTERNAL_ERROR"],
  ];

  it.each(errorCases)(
    "traduce el estado %i al código %s sin usar error.message",
    async (status, errorCode, expectedCode) => {
      const fetchImpl = vi
        .fn()
        .mockResolvedValueOnce(
          jsonResponse({ authenticated: false, csrfToken: "csrf-1" }),
        )
        .mockResolvedValueOnce(
          jsonResponse(
            {
              error: {
                code: errorCode,
                message: "MENSAJE-INTERNO-QUE-NO-DEBE-USARSE",
                details: [],
              },
            },
            { status, headers: status === 429 ? { "Retry-After": "90" } : {} },
          ),
        );
      const service = createAuthService({
        baseUrl: "https://api.example.test/api/v1",
        fetchImpl: fetchImpl as unknown as typeof fetch,
      });

      const error = (await service
        .login({
          email: "usuario@example.com",
          password: "Clave#2026",
          captchaToken: "captcha",
        })
        .catch((caught: unknown) => caught)) as AuthRequestError;

      expect(error).toBeInstanceOf(AuthRequestError);
      expect(error.code).toBe(expectedCode);
      expect(error.status).toBe(status);
      expect(error.message).not.toContain("MENSAJE-INTERNO");
      if (status === 429) {
        expect(error.retryAfterSeconds).toBe(90);
      }
    },
  );

  it("traduce un fallo de conexión a NETWORK_ERROR y propaga el aborto", async () => {
    const fetchImpl = vi.fn().mockRejectedValue(new TypeError("fetch failed"));
    const service = createAuthService({
      baseUrl: "https://api.example.test/api/v1",
      fetchImpl: fetchImpl as unknown as typeof fetch,
    });

    await expect(service.getSession()).rejects.toMatchObject({
      status: null,
      code: "NETWORK_ERROR",
    });

    const abortError = new DOMException("aborted", "AbortError");
    const abortFetch = vi.fn().mockRejectedValue(abortError);
    const abortService = createAuthService({
      baseUrl: "https://api.example.test/api/v1",
      fetchImpl: abortFetch as unknown as typeof fetch,
    });
    await expect(abortService.getSession()).rejects.toBe(abortError);
  });
});
