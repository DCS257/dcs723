import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { RegisterPage } from "../../../../src/features/registration/pages/RegisterPage";
import { I18nProvider } from "../../../../src/i18n/LanguageContext";
import type { UiLanguage } from "../../../../src/i18n/messages";
import {
  RegistrationRequestError,
  type RegistrationService,
} from "../../../../src/services/registration-service";
import { createFakeRecaptchaRuntime } from "../../../doubles/fake-recaptcha-runtime";

afterEach(() => {
  cleanup();
  vi.unstubAllEnvs();
});

const createFakeService = (): RegistrationService & {
  register: ReturnType<typeof vi.fn>;
  confirm: ReturnType<typeof vi.fn>;
} => ({
  register: vi.fn().mockResolvedValue({ status: "pending" }),
  confirm: vi.fn().mockResolvedValue({ status: "active" }),
});

const renderPage = async (options: {
  language?: UiLanguage;
  service?: RegistrationService;
  runtime?: ReturnType<typeof createFakeRecaptchaRuntime>;
  siteKey?: string;
  waitForWidget?: boolean;
} = {}) => {
  const service = (options.service ??
    createFakeService()) as RegistrationService & {
    register: ReturnType<typeof vi.fn>;
  };
  const runtime = options.runtime ?? createFakeRecaptchaRuntime();
  const result = render(
    <I18nProvider initialLanguage={options.language ?? "es"}>
      <RegisterPage
        service={service}
        captchaRuntime={runtime}
        siteKey={options.siteKey ?? "site-key-test"}
      />
    </I18nProvider>,
  );
  if (options.waitForWidget !== false) {
    await waitFor(() => {
      expect(runtime.render).toHaveBeenCalled();
    });
  }
  return { ...result, service, runtime };
};

const field = (id: string): HTMLElement => {
  const element = document.getElementById(id);
  if (element === null) {
    throw new Error(`No existe el campo ${id}`);
  }
  return element;
};

const fillValidForm = (
  runtime: ReturnType<typeof createFakeRecaptchaRuntime>,
  language = "es",
): void => {
  fireEvent.change(field("email"), {
    target: { value: "Usuario@Example.com" },
  });
  fireEvent.change(field("password"), { target: { value: "Clave#2026" } });
  fireEvent.change(field("password-confirmation"), {
    target: { value: "Clave#2026" },
  });
  fireEvent.change(field("language"), { target: { value: language } });
  act(() => {
    runtime.options()?.callback("captcha-token");
  });
};

describe("P-01 RegisterPage", () => {
  it("muestra el estado inicial, foco en el encabezado y sin errores", async () => {
    await renderPage();

    expect(screen.getByRole("heading", { name: "Crear una cuenta" }))
      .toBeInTheDocument();
    expect(document.getElementById("email")).toHaveValue("");
    expect(document.getElementById("password")).toHaveAttribute(
      "type",
      "password",
    );
    expect(document.getElementById("language")).toHaveValue("");
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Inicia sesión" })).toHaveAttribute(
      "href",
      "/login",
    );
    await waitFor(() => {
      expect(screen.getByRole("heading", { name: "Crear una cuenta" }))
        .toHaveFocus();
    });
  });

  it("valida en cliente al enviar vacío, muestra resumen, no llama a la API y enfoca el primer campo", async () => {
    const { service } = await renderPage();

    fireEvent.click(screen.getByRole("button", { name: "Registrarme" }));

    expect(service.register).not.toHaveBeenCalled();
    const summary = document.getElementById("error-summary");
    expect(summary).toHaveAttribute("role", "alert");
    expect(summary).toHaveTextContent("Revisa los datos del formulario:");
    expect(field("email-error")).toHaveTextContent(
      "Introduce tu correo electrónico",
    );
    expect(field("password-error")).toHaveTextContent(
      "Introduce una contraseña",
    );
    expect(field("confirmation-error")).toHaveTextContent(
      "Confirma tu contraseña",
    );
    expect(field("language-error")).toHaveTextContent(
      "Selecciona un idioma válido (español o inglés)",
    );
    expect(field("captcha-error")).toHaveTextContent(
      "Marca la casilla del CAPTCHA para continuar.",
    );
    expect(field("email")).toHaveAttribute("aria-invalid", "true");
    expect(field("email")).toHaveAttribute(
      "aria-describedby",
      "email-hint email-error",
    );
    await waitFor(() => {
      expect(field("email")).toHaveFocus();
    });
  });

  it("valida formato, política de contraseña y coincidencia sin recortar el correo", async () => {
    const { service, runtime } = await renderPage();

    fireEvent.change(field("email"), {
      target: { value: " ana ruiz@example.com " },
    });
    fireEvent.change(field("password"), { target: { value: "debil" } });
    fireEvent.change(field("password-confirmation"), {
      target: { value: "otraCosa1#" },
    });
    fireEvent.change(field("language"), { target: { value: "fr" } });
    act(() => {
      runtime.options()?.callback("captcha-token");
    });
    fireEvent.click(screen.getByRole("button", { name: "Registrarme" }));

    expect(field("email-error")).toHaveTextContent(
      "El formato del correo no es válido",
    );
    expect(field("password-error")).toHaveTextContent(
      "La contraseña no cumple la política",
    );
    expect(field("confirmation-error")).toHaveTextContent(
      "La confirmación de contraseña no coincide",
    );
    expect(field("language-error")).toHaveTextContent(
      "Selecciona un idioma válido (español o inglés)",
    );
    expect(field("email")).toHaveValue(" ana ruiz@example.com ");
    expect(service.register).not.toHaveBeenCalled();
  });

  it("valida al salir de un campo", async () => {
    await renderPage();

    fireEvent.change(field("email"), { target: { value: "no-es-correo" } });
    fireEvent.blur(field("email"));

    expect(field("email-error")).toHaveTextContent(
      "El formato del correo no es válido",
    );
  });

  it("alterna la visibilidad de contraseña y confirmación con un único control accesible", async () => {
    await renderPage();
    const toggle = screen.getByRole("button", { name: "Mostrar contraseñas" });

    expect(toggle).toHaveAttribute("aria-pressed", "false");
    expect(toggle).toHaveAttribute(
      "aria-controls",
      "password password-confirmation",
    );
    fireEvent.click(toggle);

    expect(field("password")).toHaveAttribute("type", "text");
    expect(field("password-confirmation")).toHaveAttribute("type", "text");
    expect(toggle).toHaveAttribute("aria-pressed", "true");
    expect(toggle).toHaveTextContent("Ocultar contraseñas");

    fireEvent.click(toggle);
    expect(field("password")).toHaveAttribute("type", "password");
    expect(field("password-confirmation")).toHaveAttribute("type", "password");
    expect(toggle).toHaveTextContent("Mostrar contraseñas");
  });

  it("envía el idioma seleccionado literalmente y el correo sin trim", async () => {
    const { service, runtime } = await renderPage();
    fireEvent.change(field("email"), {
      target: { value: "Usuario@Example.com" },
    });
    fireEvent.change(field("password"), { target: { value: "Clave#2026" } });
    fireEvent.change(field("password-confirmation"), {
      target: { value: "Clave#2026" },
    });
    fireEvent.change(field("language"), { target: { value: "en" } });
    act(() => {
      runtime.options()?.callback("captcha-token");
    });
    fireEvent.click(screen.getByRole("button", { name: "Registrarme" }));

    await waitFor(() => {
      expect(service.register).toHaveBeenCalledWith(
        {
          email: "Usuario@Example.com",
          password: "Clave#2026",
          passwordConfirmation: "Clave#2026",
          language: "en",
          captchaToken: "captcha-token",
        },
        { signal: expect.any(AbortSignal) },
      );
    });
  });

  it("muestra el estado de carga y después el panel de éxito sin redirigir ni ofrecer reenvío", async () => {
    let resolveRegister: (value: { status: "pending" }) => void = () => undefined;
    const service = createFakeService();
    service.register.mockImplementation(
      () =>
        new Promise((resolve) => {
          resolveRegister = resolve;
        }),
    );
    const { runtime } = await renderPage({ service });
    fillValidForm(runtime);
    window.history.pushState({}, "", "/register");
    fireEvent.click(screen.getByRole("button", { name: "Registrarme" }));

    const submit = screen.getByRole("button", { name: "Creando cuenta…" });
    expect(submit).toBeDisabled();
    expect(field("email")).toHaveAttribute("readonly");
    expect(field("password")).toHaveAttribute("readonly");
    expect(field("language")).toBeDisabled();
    expect(document.getElementById("form-status")).toHaveTextContent(
      "Creando cuenta…",
    );

    await act(async () => {
      resolveRegister({ status: "pending" });
    });

    await waitFor(() => {
      expect(
        screen.getByRole("heading", { name: "Revisa tu correo" }),
      ).toBeInTheDocument();
    });
    expect(screen.getByText(
      "Te hemos enviado un correo de confirmación en el idioma seleccionado. Abre el enlace para activar tu cuenta. El enlace no caduca y solo puede usarse una vez.",
    )).toBeInTheDocument();
    expect(screen.getByText(
      "Si no lo recibes, revisa tu carpeta de spam. No es posible reenviar el correo de confirmación.",
    )).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /reenviar/i })).not.toBeInTheDocument();
    expect(screen.queryByRole("textbox")).not.toBeInTheDocument();
    expect(window.location.pathname).toBe("/register");
    await waitFor(() => {
      expect(
        screen.getByRole("heading", { name: "Revisa tu correo" }),
      ).toHaveFocus();
    });
  });

  it("traduce errores de campo del servidor, conserva datos y reinicia el CAPTCHA", async () => {
    const service = createFakeService();
    service.register.mockRejectedValue(
      new RegistrationRequestError({
        status: 422,
        code: "VALIDATION_ERROR",
        details: [
          {
            field: "body.email",
            code: "INVALID_EMAIL_FORMAT",
            message: "mensaje servidor 1",
          },
          {
            field: "body.password",
            code: "PASSWORD_POLICY",
            message: "mensaje servidor 2",
          },
          {
            field: "body.passwordConfirmation",
            code: "PASSWORD_CONFIRMATION_MISMATCH",
            message: "mensaje servidor 3",
          },
          {
            field: "body.language",
            code: "LANGUAGE_INVALID",
            message: "mensaje servidor 4",
          },
          {
            field: "body.captchaToken",
            code: "CAPTCHA_INVALID",
            message: "mensaje servidor 5",
          },
        ],
      }),
    );
    const { runtime } = await renderPage({ service });
    fillValidForm(runtime);
    fireEvent.click(screen.getByRole("button", { name: "Registrarme" }));

    await waitFor(() => {
      expect(field("email-error")).toBeInTheDocument();
    });
    expect(field("email-error")).toHaveTextContent(
      "El formato del correo no es válido",
    );
    expect(field("password-error")).toHaveTextContent(
      "La contraseña no cumple la política",
    );
    expect(field("confirmation-error")).toHaveTextContent(
      "La confirmación de contraseña no coincide",
    );
    expect(field("language-error")).toHaveTextContent(
      "Selecciona un idioma válido (español o inglés)",
    );
    expect(field("captcha-error")).toHaveTextContent(
      "El CAPTCHA no es válido o ha caducado. Vuelve a intentarlo.",
    );
    expect(screen.getByText("El CAPTCHA no es válido o ha caducado. Vuelve a intentarlo.", { selector: "#captcha-error span:last-child" })).toBeInTheDocument();
    expect(document.body.textContent).not.toContain("mensaje servidor");
    expect(runtime.reset).toHaveBeenCalled();
    expect(field("email")).toHaveValue("Usuario@Example.com");
    expect(field("language")).toHaveValue("es");
    expect(field("email")).toHaveAttribute("aria-invalid", "true");
    expect(field("email")).toHaveAttribute("aria-describedby", "email-hint email-error");
    await waitFor(() => {
      expect(field("email")).toHaveFocus();
    });
  });

  it("muestra la alerta general 409 genérica sin asociarla al correo", async () => {
    const service = createFakeService();
    service.register.mockRejectedValue(
      new RegistrationRequestError({
        status: 409,
        code: "REGISTRATION_REJECTED",
        details: [],
      }),
    );
    const { runtime } = await renderPage({ service });
    fillValidForm(runtime);
    fireEvent.click(screen.getByRole("button", { name: "Registrarme" }));

    const alert = await screen.findByRole("alert");
    expect(alert).toHaveTextContent("No se pudo completar el registro");
    expect(field("email")).not.toHaveAttribute("aria-invalid");
    expect(document.getElementById("email-error")).toBeNull();
    expect(field("email")).toHaveValue("Usuario@Example.com");
    await waitFor(() => {
      expect(field("general-alert")).toHaveFocus();
    });
  });

  it.each([
    [
      "RATE_LIMIT_EXCEEDED",
      "Demasiados intentos. Inténtalo de nuevo más tarde",
    ],
    [
      "EMAIL_DELIVERY_FAILED",
      "No se pudo completar el registro. No se ha creado ninguna cuenta; inténtalo de nuevo.",
    ],
    [
      "CAPTCHA_UNAVAILABLE",
      "No se pudo verificar el CAPTCHA. Inténtalo de nuevo",
    ],
    ["BAD_REQUEST", "Ha ocurrido un error inesperado. Inténtalo de nuevo más tarde."],
    ["INTERNAL_ERROR", "Ha ocurrido un error inesperado. Inténtalo de nuevo más tarde."],
  ])("muestra la alerta general para %s conservando los datos", async (code, text) => {
    const service = createFakeService();
    service.register.mockRejectedValue(
      new RegistrationRequestError({ status: 503, code, details: [] }),
    );
    const { runtime } = await renderPage({ service });
    fillValidForm(runtime);
    fireEvent.click(screen.getByRole("button", { name: "Registrarme" }));

    expect(await screen.findByRole("alert")).toHaveTextContent(text);
    expect(field("email")).toHaveValue("Usuario@Example.com");
    expect(field("language")).toHaveValue("es");
  });

  it("muestra err-network cuando falla la conexión", async () => {
    const service = createFakeService();
    service.register.mockRejectedValue(RegistrationRequestError.network());
    const { runtime } = await renderPage({ service });
    fillValidForm(runtime);
    fireEvent.click(screen.getByRole("button", { name: "Registrarme" }));

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "No se pudo conectar con el servidor. Comprueba tu conexión e inténtalo de nuevo.",
    );
  });

  it("bloquea el envío si el CAPTCHA no carga en cliente", async () => {
    const runtime = createFakeRecaptchaRuntime({
      loadError: new Error("no carga"),
    });
    await renderPage({ runtime, waitForWidget: false });

    expect(await screen.findByText(
      "No se pudo cargar el CAPTCHA. Recarga la página o inténtalo de nuevo más tarde.",
    )).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Registrarme" })).toBeDisabled();
  });

  it("no envía sin token de CAPTCHA aunque el resto sea válido", async () => {
    const { service } = await renderPage();
    fireEvent.change(field("email"), { target: { value: "usuario@example.com" } });
    fireEvent.change(field("password"), { target: { value: "Clave#2026" } });
    fireEvent.change(field("password-confirmation"), {
      target: { value: "Clave#2026" },
    });
    fireEvent.change(field("language"), { target: { value: "es" } });
    fireEvent.click(screen.getByRole("button", { name: "Registrarme" }));

    expect(field("captcha-error")).toHaveTextContent(
      "Marca la casilla del CAPTCHA para continuar.",
    );
    expect(service.register).not.toHaveBeenCalled();
  });

  it("usa los textos en inglés y sincroniza lang en el documento", async () => {
    await renderPage({ language: "en" });

    expect(screen.getByRole("heading", { name: "Create an account" }))
      .toBeInTheDocument();
    expect(document.documentElement.lang).toBe("en");
    expect(screen.getByRole("button", { name: "Sign up" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Log in" })).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Sign up" }));
    expect(document.getElementById("error-summary")).toHaveTextContent(
      "Check the form data:",
    );
  });

  it("lee VITE_RECAPTCHA_SITE_KEY del entorno cuando no se pasa siteKey", async () => {
    vi.stubEnv("VITE_RECAPTCHA_SITE_KEY", "env-site-key");
    const runtime = createFakeRecaptchaRuntime();
    render(
      <I18nProvider initialLanguage="es">
        <RegisterPage service={createFakeService()} captchaRuntime={runtime} />
      </I18nProvider>,
    );

    await waitFor(() => {
      expect(runtime.render).toHaveBeenCalled();
    });
    expect(runtime.options()?.siteKey).toBe("env-site-key");
  });
});
