import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { LoginPage } from "../../../../src/features/login/pages/LoginPage";
import { I18nProvider } from "../../../../src/i18n/LanguageContext";
import {
  AuthRequestError,
  type AuthRequestOptions,
  type AuthService,
  type LoginRequest,
  type LoginResponse,
} from "../../../../src/services/auth-service";
import { createFakeRecaptchaRuntime } from "../../../doubles/fake-recaptcha-runtime";

afterEach(() => {
  cleanup();
  window.history.pushState({}, "", "/");
});

interface HarnessOptions {
  getSession?: AuthService["getSession"];
  login?: AuthService["login"];
  logout?: AuthService["logout"];
  language?: "es" | "en";
  siteKey?: string;
  captchaRuntime?: ReturnType<typeof createFakeRecaptchaRuntime>;
  navigate?: (path: string, state?: { loggedOut?: boolean }) => void;
}

const createService = (
  overrides: {
    getSession?: AuthService["getSession"];
    login?: AuthService["login"];
    logout?: AuthService["logout"];
  } = {},
): AuthService => ({
  getSession:
    overrides.getSession ??
    vi.fn().mockResolvedValue({ authenticated: false, csrfToken: "csrf-1" }),
  login:
    overrides.login ??
    vi.fn().mockResolvedValue({ status: "authenticated", csrfToken: "csrf-2" }),
  logout: overrides.logout ?? vi.fn().mockResolvedValue(undefined),
});

const renderLogin = (options: HarnessOptions = {}) => {
  const service = createService({
    getSession: options.getSession,
    login: options.login,
    logout: options.logout,
  });
  const runtime = options.captchaRuntime ?? createFakeRecaptchaRuntime();
  const navigate = options.navigate ?? vi.fn();
  const result = render(
    <I18nProvider initialLanguage={options.language ?? "es"}>
      <LoginPage
        service={service}
        captchaRuntime={runtime}
        siteKey={options.siteKey ?? "site-key-test"}
        navigate={navigate}
      />
    </I18nProvider>,
  );
  return { ...result, service, runtime, navigate };
};

const waitForInitial = async (
  name = "Iniciar sesión",
): Promise<void> => {
  await waitFor(() => {
    expect(screen.getByRole("button", { name })).toBeEnabled();
  });
};

const fillCredentials = (email = "Usuario@Example.com", password = "Clave#2026"): void => {
  fireEvent.change(document.getElementById("email") as HTMLInputElement, {
    target: { value: email },
  });
  fireEvent.change(document.getElementById("password") as HTMLInputElement, {
    target: { value: password },
  });
};

describe("P-01 LoginPage (TASK-021)", () => {
  it("muestra bootstrap con región viva, campos, CAPTCHA, enlace y sin «recordarme»", async () => {
    const { runtime } = renderLogin();
    // Antes de resolver el bootstrap el botón está deshabilitado.
    expect(screen.getByRole("button", { name: "Iniciar sesión" })).toBeDisabled();
    expect(document.getElementById("bootstrap-status")).toHaveTextContent(
      "Comprobando la sesión…",
    );

    await waitForInitial();
    expect(screen.getByRole("heading", { name: "Iniciar sesión" })).toBeInTheDocument();
    expect(
      screen.getByText("Accede con tu correo electrónico y tu contraseña."),
    ).toBeInTheDocument();
    expect(screen.getByLabelText(/Correo electrónico/)).toBeInTheDocument();
    expect(
      screen.getByText(
        "Se usa tal cual lo escribes: sin espacios y distinguiendo mayúsculas y minúsculas.",
      ),
    ).toBeInTheDocument();
    const password = screen.getByLabelText(/^Contraseña/) as HTMLInputElement;
    expect(password).toHaveAttribute("type", "password");

    const toggle = screen.getByRole("button", { name: "Mostrar contraseña" });
    expect(toggle).toHaveAttribute("aria-pressed", "false");
    fireEvent.click(toggle);
    expect(screen.getByRole("button", { name: "Ocultar contraseña" })).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    expect(password).toHaveAttribute("type", "text");

    await waitFor(() => expect(runtime.render).toHaveBeenCalled());
    expect(screen.getByText("Verificación de seguridad")).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "Verificación por audio" }),
    ).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "¿Has olvidado tu contraseña?" })).toHaveAttribute(
      "href",
      "/forgot-password",
    );
    expect(screen.queryByText(/recordar|remember me/i)).toBeNull();
    expect(screen.queryByText(/caduc|expir/i)).toBeNull();
  });

  it("envía el correo literal sin normalizar, vacía contraseña y reinicia CAPTCHA en 401", async () => {
    const login = vi
      .fn()
      .mockRejectedValue(new AuthRequestError({ status: 401, code: "LOGIN_FAILED" }));
    const { runtime } = renderLogin({ login });
    await waitForInitial();
    await waitFor(() => expect(runtime.options()).not.toBeNull());
    runtime.options()?.callback("captcha-token");
    fillCredentials(" Usuario@Example.com ", "Clave#2026");

    fireEvent.click(screen.getByRole("button", { name: "Iniciar sesión" }));

    const alert = await screen.findByRole("alert");
    expect(alert).toHaveTextContent(
      "No se pudo iniciar sesión. Comprueba tus datos e inténtalo de nuevo.",
    );
    expect(alert).toHaveFocus();
    expect(login).toHaveBeenCalledWith(
      {
        email: " Usuario@Example.com ",
        password: "Clave#2026",
        captchaToken: "captcha-token",
      },
      expect.anything(),
    );
    const requestOptions = login.mock.calls[0]?.[1] as
      | AuthRequestOptions
      | undefined;
    expect(requestOptions?.signal).toBeDefined();
    expect(typeof requestOptions?.signal?.aborted).toBe("boolean");
    expect((screen.getByLabelText(/Correo electrónico/) as HTMLInputElement).value).toBe(
      " Usuario@Example.com ",
    );
    expect((screen.getByLabelText(/^Contraseña/) as HTMLInputElement).value).toBe("");
    await waitFor(() => expect(runtime.reset).toHaveBeenCalledWith(1));
    expect(
      screen.getByRole("link", { name: "¿Has olvidado tu contraseña?" }),
    ).toHaveAttribute("href", "/forgot-password");
  });

  it("envío vacío y sin CAPTCHA envía cadenas vacías y muestra el mismo error genérico", async () => {
    const login = vi
      .fn()
      .mockRejectedValue(new AuthRequestError({ status: 401, code: "LOGIN_FAILED" }));
    renderLogin({ login });
    await waitForInitial();

    fireEvent.click(screen.getByRole("button", { name: "Iniciar sesión" }));

    const alert = await screen.findByRole("alert");
    expect(alert).toHaveTextContent(
      "No se pudo iniciar sesión. Comprueba tus datos e inténtalo de nuevo.",
    );
    expect(login).toHaveBeenCalledWith(
      { email: "", password: "", captchaToken: "" },
      expect.anything(),
    );
  });

  const errorCases: [Error, string][] = [
    [
      new AuthRequestError({ status: 429, code: "RATE_LIMIT_EXCEEDED" }),
      "Demasiados intentos. Inténtalo de nuevo más tarde.",
    ],
    [
      new AuthRequestError({ status: 503, code: "CAPTCHA_UNAVAILABLE" }),
      "No se pudo verificar el CAPTCHA. Inténtalo de nuevo.",
    ],
    [
      new AuthRequestError({ status: 403, code: "CSRF_INVALID" }),
      "No se pudo completar el inicio de sesión. Recarga la página e inténtalo de nuevo.",
    ],
    [
      AuthRequestError.network(),
      "No se pudo conectar con el servidor. Comprueba tu conexión e inténtalo de nuevo.",
    ],
    [
      new AuthRequestError({ status: 400, code: "BAD_REQUEST" }),
      "Ha ocurrido un error inesperado. Inténtalo de nuevo más tarde.",
    ],
    [
      new AuthRequestError({ status: 413, code: "PAYLOAD_TOO_LARGE" }),
      "Ha ocurrido un error inesperado. Inténtalo de nuevo más tarde.",
    ],
    [
      new AuthRequestError({ status: 500, code: "INTERNAL_ERROR" }),
      "Ha ocurrido un error inesperado. Inténtalo de nuevo más tarde.",
    ],
  ];

  it.each(errorCases)("mapea el error de login al mensaje general correcto", async (error, expectedText) => {
    const login = vi.fn().mockRejectedValue(error);
    renderLogin({ login });
    await waitForInitial();
    fillCredentials();
    fireEvent.click(screen.getByRole("button", { name: "Iniciar sesión" }));

    const alert = await screen.findByRole("alert");
    expect(alert).toHaveTextContent(expectedText);
    expect(alert).toHaveFocus();
    expect((screen.getByLabelText(/Correo electrónico/) as HTMLInputElement).value).toBe(
      "Usuario@Example.com",
    );
    expect((screen.getByLabelText(/^Contraseña/) as HTMLInputElement).value).toBe("");
  });

  it("en éxito navega a / y llama al servicio con los datos del formulario", async () => {
    const { runtime, navigate, service } = renderLogin();
    await waitForInitial();
    await waitFor(() => expect(runtime.options()).not.toBeNull());
    runtime.options()?.callback("captcha-ok");
    fillCredentials();

    fireEvent.click(screen.getByRole("button", { name: "Iniciar sesión" }));

    await waitFor(() => {
      expect(navigate).toHaveBeenCalledWith("/");
    });
    expect(service.login).toHaveBeenCalledWith(
      {
        email: "Usuario@Example.com",
        password: "Clave#2026",
        captchaToken: "captcha-ok",
      },
      expect.anything(),
    );
    expect(document.getElementById("login-form")).toBeNull();
  });

  it("muestra carga con controles no editables y región viva durante el envío", async () => {
    let rejectLogin: (error: unknown) => void = () => undefined;
    const login = vi.fn(
      (
        _input: LoginRequest,
        _options?: AuthRequestOptions,
      ) =>
        new Promise<LoginResponse>((_resolve, reject) => {
          rejectLogin = reject;
        }),
    );
    renderLogin({ login });
    await waitForInitial();
    fillCredentials();

    fireEvent.click(screen.getByRole("button", { name: "Iniciar sesión" }));

    expect(screen.getByRole("button", { name: "Iniciando sesión…" })).toBeDisabled();
    expect((screen.getByLabelText(/Correo electrónico/) as HTMLInputElement).readOnly).toBe(
      true,
    );
    expect((screen.getByLabelText(/^Contraseña/) as HTMLInputElement).readOnly).toBe(true);
    expect(document.getElementById("form-status")).toHaveTextContent("Iniciando sesión…");

    rejectLogin(new AuthRequestError({ status: 401, code: "LOGIN_FAILED" }));
    await screen.findByRole("alert");
  });

  it("muestra login-captcha-load-error si el script de reCAPTCHA no carga y no bloquea el envío", async () => {
    const runtime = createFakeRecaptchaRuntime({ loadError: new Error("caído") });
    const login = vi
      .fn()
      .mockRejectedValue(new AuthRequestError({ status: 401, code: "LOGIN_FAILED" }));
    renderLogin({ captchaRuntime: runtime, login });
    await waitForInitial();

    expect(
      await screen.findByText(
        "No se pudo cargar el CAPTCHA. Recarga la página o inténtalo de nuevo más tarde.",
      ),
    ).toBeInTheDocument();
    const submit = screen.getByRole("button", { name: "Iniciar sesión" });
    expect(submit).toBeEnabled();
    fireEvent.click(submit);
    await waitFor(() => expect(login).toHaveBeenCalled());
  });

  it("se muestra en inglés con lang y document.title correctos", async () => {
    renderLogin({ language: "en" });
    await waitForInitial("Log in");

    expect(document.documentElement.lang).toBe("en");
    expect(document.title).toBe("DCSTrader — Log in");
    expect(screen.getByRole("heading", { name: "Log in" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Show password" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Forgot your password?" })).toHaveAttribute(
      "href",
      "/forgot-password",
    );
  });
});

describe("P-01b estado autenticado en /login (TASK-024)", () => {
  it("muestra el panel autenticado sin formulario, con continuar, logout y enlace", async () => {
    const { service, navigate } = renderLogin({
      getSession: vi.fn().mockResolvedValue({
        authenticated: true,
        csrfToken: "csrf-auth",
      }),
    });

    const heading = await screen.findByRole("heading", {
      name: "Ya has iniciado sesión",
    });
    await waitFor(() => expect(heading).toHaveFocus());
    expect(
      screen.getByText(
        "Tu sesión está activa. Puedes continuar a la plataforma o cerrar la sesión.",
      ),
    ).toBeInTheDocument();
    expect(document.getElementById("login-form")).toBeNull();
    expect(screen.getByRole("link", { name: "Continuar a la plataforma" })).toHaveAttribute(
      "href",
      "/",
    );
    expect(screen.getByRole("link", { name: "¿Has olvidado tu contraseña?" })).toHaveAttribute(
      "href",
      "/forgot-password",
    );
    const logout = screen.getByRole("button", { name: "Cerrar sesión" });

    fireEvent.click(logout);
    await waitFor(() => expect(service.logout).toHaveBeenCalledTimes(1));
    await waitFor(() => expect(navigate).toHaveBeenCalledWith("/login", { loggedOut: true }));
    const infoStatus = await waitFor(() => {
      const element = document.getElementById("info-status");
      expect(element).not.toBeNull();
      return element as HTMLElement;
    });
    expect(infoStatus).toHaveTextContent("Sesión cerrada. Puedes iniciar sesión de nuevo.");
    expect(document.getElementById("login-form")).not.toBeNull();
  });

  it("muestra logout-error si falla el cierre de sesión y no informa de sesión cerrada", async () => {
    const logout = vi.fn().mockRejectedValue(new Error("red"));
    renderLogin({
      getSession: vi.fn().mockResolvedValue({
        authenticated: true,
        csrfToken: "csrf-auth",
      }),
      logout,
    });
    await screen.findByRole("heading", { name: "Ya has iniciado sesión" });

    fireEvent.click(screen.getByRole("button", { name: "Cerrar sesión" }));

    const alert = await screen.findByRole("alert");
    expect(alert).toHaveTextContent(
      "No se pudo cerrar la sesión. Inténtalo de nuevo.",
    );
    expect(alert).toHaveFocus();
    expect(screen.queryByText("Sesión cerrada. Puedes iniciar sesión de nuevo.")).toBeNull();
  });

  it("muestra login-logged-out tras logout previo y enfoca el aviso", async () => {
    window.history.pushState({ loggedOut: true }, "", "/login");
    renderLogin();
    const infoStatus = await waitFor(() => {
      const element = document.getElementById("info-status");
      expect(element).not.toBeNull();
      return element as HTMLElement;
    });
    expect(infoStatus).toHaveTextContent("Sesión cerrada. Puedes iniciar sesión de nuevo.");
    await waitFor(() => expect(infoStatus).toHaveFocus());
    expect(document.getElementById("login-form")).not.toBeNull();
  });
});

describe("P-03 enlace a recuperación (TASK-025)", () => {
  it("está siempre presente en todos los estados de P-01 y en P-01b y es accesible", async () => {
    const login = vi
      .fn()
      .mockRejectedValue(new AuthRequestError({ status: 401, code: "LOGIN_FAILED" }));
    const { unmount } = renderLogin({ login });
    // Durante bootstrap
    expect(screen.getByRole("link", { name: "¿Has olvidado tu contraseña?" })).toHaveAttribute(
      "href",
      "/forgot-password",
    );
    await waitForInitial();
    const link = screen.getByRole("link", { name: "¿Has olvidado tu contraseña?" });
    link.focus();
    expect(link).toHaveFocus();
    fillCredentials();
    fireEvent.click(screen.getByRole("button", { name: "Iniciar sesión" }));
    await screen.findByRole("alert");
    expect(screen.getByRole("link", { name: "¿Has olvidado tu contraseña?" })).toHaveAttribute(
      "href",
      "/forgot-password",
    );
    unmount();

    renderLogin({
      getSession: vi.fn().mockResolvedValue({ authenticated: true, csrfToken: "c" }),
    });
    await screen.findByRole("heading", { name: "Ya has iniciado sesión" });
    expect(screen.getByRole("link", { name: "¿Has olvidado tu contraseña?" })).toHaveAttribute(
      "href",
      "/forgot-password",
    );
  });
});
