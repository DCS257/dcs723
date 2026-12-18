import { describe, expect, it, vi } from "vitest";

import {
  createRegistrationService,
  RegistrationRequestError,
} from "../../src/services/registration-service";

const apiResponse = (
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

describe("registrationService", () => {
  it("expone register tipado, envía JSON sin normalizar y respeta la señal de aborto", async () => {
    const fetchImpl = vi.fn().mockResolvedValue(apiResponse({ status: "pending" }, { status: 201 }));
    const service = createRegistrationService({
      baseUrl: "https://api.example.test/api/v1/",
      fetchImpl: fetchImpl as unknown as typeof fetch,
    });
    const controller = new AbortController();

    const result = await service.register(
      {
        email: " Usuario@Example.com ",
        password: "Clave#2026",
        passwordConfirmation: "Clave#2026",
        language: "en",
        captchaToken: "captcha-token",
      },
      { signal: controller.signal },
    );

    expect(result).toEqual({ status: "pending" });
    const [url, init] = fetchImpl.mock.calls[0] as [string, RequestInit];
    expect(url).toBe("https://api.example.test/api/v1/registrations");
    expect(init.method).toBe("POST");
    expect(init.signal).toBe(controller.signal);
    expect(init.headers).toEqual({ "Content-Type": "application/json" });
    expect(JSON.parse(init.body as string)).toEqual({
      email: " Usuario@Example.com ",
      password: "Clave#2026",
      passwordConfirmation: "Clave#2026",
      language: "en",
      captchaToken: "captcha-token",
    });
  });

  it("expone confirm tipado contra el endpoint de confirmaciones", async () => {
    const fetchImpl = vi
      .fn()
      .mockResolvedValue(apiResponse({ status: "active" }));
    const service = createRegistrationService({
      baseUrl: "https://api.example.test/api/v1",
      fetchImpl: fetchImpl as unknown as typeof fetch,
    });

    const result = await service.confirm("token-opaco");

    expect(result).toEqual({ status: "active" });
    const [url, init] = fetchImpl.mock.calls[0] as [string, RequestInit];
    expect(url).toBe(
      "https://api.example.test/api/v1/registrations/confirmations",
    );
    expect(JSON.parse(init.body as string)).toEqual({ token: "token-opaco" });
  });

  it("tipifica errores del contrato con code, details y Retry-After", async () => {
    const fetchImpl = vi.fn().mockResolvedValue(
      apiResponse(
        {
          error: {
            code: "RATE_LIMIT_EXCEEDED",
            message: "Demasiados intentos",
            details: [],
          },
        },
        { status: 429, headers: { "Retry-After": "120" } },
      ),
    );
    const service = createRegistrationService({
      baseUrl: "https://api.example.test/api/v1",
      fetchImpl: fetchImpl as unknown as typeof fetch,
    });

    const error = await service
      .register({
        email: "usuario@example.com",
        password: "Clave#2026",
        passwordConfirmation: "Clave#2026",
        language: "es",
        captchaToken: "token",
      })
      .catch((caught: unknown) => caught);

    expect(error).toBeInstanceOf(RegistrationRequestError);
    expect(error).toMatchObject({
      status: 429,
      code: "RATE_LIMIT_EXCEEDED",
      retryAfterSeconds: 120,
      details: [],
    });
  });

  it("conserva field, code y message en cada detalle de validación", async () => {
    const fetchImpl = vi.fn().mockResolvedValue(
      apiResponse(
        {
          error: {
            code: "VALIDATION_ERROR",
            message: "La petición no es válida",
            details: [
              {
                field: "body.email",
                code: "INVALID_EMAIL_FORMAT",
                message: "El formato del correo no es válido",
              },
            ],
          },
        },
        { status: 422 },
      ),
    );
    const service = createRegistrationService({
      baseUrl: "https://api.example.test/api/v1",
      fetchImpl: fetchImpl as unknown as typeof fetch,
    });

    const error = (await service
      .confirm("token")
      .catch((caught: unknown) => caught)) as RegistrationRequestError;

    expect(error.code).toBe("VALIDATION_ERROR");
    expect(error.details).toEqual([
      {
        field: "body.email",
        code: "INVALID_EMAIL_FORMAT",
        message: "El formato del correo no es válido",
      },
    ]);
  });

  it("convierte un fallo de conexión en NETWORK_ERROR", async () => {
    const fetchImpl = vi.fn().mockRejectedValue(new TypeError("fetch failed"));
    const service = createRegistrationService({
      baseUrl: "https://api.example.test/api/v1",
      fetchImpl: fetchImpl as unknown as typeof fetch,
    });

    const error = await service.confirm("token").catch((caught: unknown) => caught);

    expect(error).toBeInstanceOf(RegistrationRequestError);
    expect(error).toMatchObject({ status: null, code: "NETWORK_ERROR" });
  });

  it("propaga AbortError al abortar la petición", async () => {
    const controller = new AbortController();
    const fetchImpl = vi.fn(
      (_url: string, init: RequestInit) =>
        new Promise<Response>((_resolve, reject) => {
          init.signal?.addEventListener("abort", () => {
            reject(new DOMException("Aborted", "AbortError"));
          });
        }),
    );
    const service = createRegistrationService({
      baseUrl: "https://api.example.test/api/v1",
      fetchImpl: fetchImpl as unknown as typeof fetch,
    });

    const pending = service.confirm("token", { signal: controller.signal });
    controller.abort();

    await expect(pending).rejects.toMatchObject({ name: "AbortError" });
  });
});
