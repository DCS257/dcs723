import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { ConfirmEmailPage } from "../../../../src/features/registration/pages/ConfirmEmailPage";
import { I18nProvider } from "../../../../src/i18n/LanguageContext";
import type { UiLanguage } from "../../../../src/i18n/messages";
import {
  RegistrationRequestError,
  type RegistrationService,
} from "../../../../src/services/registration-service";

afterEach(() => {
  cleanup();
  window.history.pushState({}, "", "/");
});

const createFakeService = (): RegistrationService & {
  confirm: ReturnType<typeof vi.fn>;
  register: ReturnType<typeof vi.fn>;
} => ({
  register: vi.fn(),
  confirm: vi.fn().mockResolvedValue({ status: "active" }),
});

const renderPage = (options: {
  token?: string | null;
  path?: string;
  service?: RegistrationService;
  language?: UiLanguage;
} = {}) => {
  const path =
    options.path ??
    (options.token === undefined || options.token === null
      ? "/confirm-email"
      : `/confirm-email?token=${encodeURIComponent(options.token)}`);
  window.history.pushState({}, "", path);
  const service = (options.service ??
    createFakeService()) as RegistrationService & {
    confirm: ReturnType<typeof vi.fn>;
  };
  const result = render(
    <I18nProvider initialLanguage={options.language ?? "es"}>
      <ConfirmEmailPage service={service} />
    </I18nProvider>,
  );
  return { ...result, service };
};

describe("P-02 ConfirmEmailPage", () => {
  it("muestra el estado inicial sin llamar a la API automáticamente y enfoca el encabezado", async () => {
    const { service } = renderPage({ token: "token-opaco" });

    expect(
      screen.getByRole("heading", { name: "Confirmación de correo" }),
    ).toBeInTheDocument();
    expect(
      screen.getByText(
        "Pulsa el botón para confirmar tu correo y activar tu cuenta.",
      ),
    ).toBeInTheDocument();
    expect(service.confirm).not.toHaveBeenCalled();
    expect(document.getElementById("live-status")).toHaveTextContent("");
    await waitFor(() => {
      expect(
        screen.getByRole("heading", { name: "Confirmación de correo" }),
      ).toHaveFocus();
    });
  });

  it("muestra carga y luego éxito con enlace a /login, sin sesión ni cookie", async () => {
    let resolveConfirm: (value: { status: "active" }) => void = () => undefined;
    const service = createFakeService();
    service.confirm.mockImplementation(
      () =>
        new Promise((resolve) => {
          resolveConfirm = resolve;
        }),
    );
    const cookieBefore = document.cookie;
    renderPage({ token: "token-opaco", service });

    fireEvent.click(screen.getByRole("button", { name: "Confirmar mi correo" }));

    expect(
      screen.getByRole("button", { name: "Confirmando tu correo…" }),
    ).toBeDisabled();
    expect(document.getElementById("live-status")).toHaveTextContent(
      "Confirmando tu correo…",
    );
    expect(service.confirm).toHaveBeenCalledWith("token-opaco", {
      signal: expect.any(AbortSignal),
    });

    await act(async () => {
      resolveConfirm({ status: "active" });
    });

    await waitFor(() => {
      expect(
        screen.getByRole("heading", { name: "Correo confirmado" }),
      ).toBeInTheDocument();
    });
    expect(
      screen.getByText("Tu cuenta está activa. Inicia sesión para continuar."),
    ).toBeInTheDocument();
    const login = screen.getByRole("link", { name: "Ir a iniciar sesión" });
    expect(login).toHaveAttribute("href", "/login");
    expect(document.cookie).toBe(cookieBefore);
    expect(screen.getAllByRole("status").length).toBeGreaterThanOrEqual(1);
    await waitFor(() => {
      expect(
        screen.getByRole("heading", { name: "Correo confirmado" }),
      ).toHaveFocus();
    });
  });

  it("muestra enlace ya utilizado (409) con nota sin reenvío y login", async () => {
    const service = createFakeService();
    service.confirm.mockRejectedValue(
      new RegistrationRequestError({
        status: 409,
        code: "CONFIRMATION_TOKEN_ALREADY_USED",
      }),
    );
    renderPage({ token: "token-usado", service });
    fireEvent.click(screen.getByRole("button", { name: "Confirmar mi correo" }));

    expect(await screen.findByRole("heading", { name: "Enlace ya utilizado" }))
      .toBeInTheDocument();
    expect(screen.getByText(
      "El enlace de confirmación ya fue utilizado. Si ya confirmaste tu cuenta, inicia sesión.",
    )).toBeInTheDocument();
    expect(screen.getByText(
      "No es posible solicitar un nuevo correo de confirmación.",
    )).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Ir a iniciar sesión" }))
      .toHaveAttribute("href", "/login");
    expect(screen.queryByRole("button", { name: /reenviar/i })).not.toBeInTheDocument();
  });

  it("muestra enlace no válido (404) y también cuando falta el token sin llamar a la API", async () => {
    const withInvalid = createFakeService();
    withInvalid.confirm.mockRejectedValue(
      new RegistrationRequestError({
        status: 404,
        code: "CONFIRMATION_TOKEN_INVALID",
      }),
    );
    renderPage({ token: "token-invalido", service: withInvalid });
    fireEvent.click(screen.getByRole("button", { name: "Confirmar mi correo" }));
    expect(await screen.findByRole("heading", { name: "Enlace no válido" }))
      .toBeInTheDocument();
    expect(screen.getByText("El enlace de confirmación no es válido."))
      .toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Inicia sesión" }))
      .toHaveAttribute("href", "/login");
    cleanup();

    const missing = renderPage({ path: "/confirm-email" });
    expect(missing.service.confirm).not.toHaveBeenCalled();
    expect(screen.getByRole("heading", { name: "Enlace no válido" }))
      .toBeInTheDocument();

    missing.service.confirm.mockClear();
    cleanup();
    const tooLong = renderPage({
      token: "a".repeat(257),
      service: missing.service,
    });
    expect(tooLong.service.confirm).not.toHaveBeenCalled();
    expect(screen.getByRole("heading", { name: "Enlace no válido" }))
      .toBeInTheDocument();
  });

  it("muestra error de red con Reintentar y reutiliza el mismo token", async () => {
    const service = createFakeService();
    service.confirm
      .mockRejectedValueOnce(RegistrationRequestError.network())
      .mockResolvedValueOnce({ status: "active" });
    renderPage({ token: "token-opaco", service });
    fireEvent.click(screen.getByRole("button", { name: "Confirmar mi correo" }));

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "No se pudo conectar con el servidor. Comprueba tu conexión e inténtalo de nuevo.",
    );
    fireEvent.click(screen.getByRole("button", { name: "Reintentar" }));

    await waitFor(() => {
      expect(
        screen.getByRole("heading", { name: "Correo confirmado" }),
      ).toBeInTheDocument();
    });
    expect(service.confirm).toHaveBeenCalledTimes(2);
    expect(service.confirm).toHaveBeenLastCalledWith("token-opaco", {
      signal: expect.any(AbortSignal),
    });
  });

  it.each([
    ["BAD_REQUEST", "Ha ocurrido un error inesperado. Inténtalo de nuevo más tarde."],
    ["INTERNAL_ERROR", "Ha ocurrido un error inesperado. Inténtalo de nuevo más tarde."],
  ])("muestra error %s con Reintentar", async (code, text) => {
    const service = createFakeService();
    service.confirm.mockRejectedValue(
      new RegistrationRequestError({ status: 500, code }),
    );
    renderPage({ token: "token-opaco", service });
    fireEvent.click(screen.getByRole("button", { name: "Confirmar mi correo" }));

    expect(await screen.findByRole("alert")).toHaveTextContent(text);
    expect(screen.getByRole("button", { name: "Reintentar" })).toBeInTheDocument();
  });

  it("traduce todo a inglés y actualiza lang", async () => {
    renderPage({ token: "token-opaco", language: "en" });

    expect(
      screen.getByRole("heading", { name: "Email confirmation" }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "Confirm my email" }),
    ).toBeInTheDocument();
    expect(document.documentElement.lang).toBe("en");
  });
});
