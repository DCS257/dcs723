import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { CaptchaWidget } from "../../../../src/features/registration/components/CaptchaWidget";
import { I18nProvider } from "../../../../src/i18n/LanguageContext";
import type { UiLanguage } from "../../../../src/i18n/messages";
import { createFakeRecaptchaRuntime } from "../../../doubles/fake-recaptcha-runtime";

afterEach(() => {
  cleanup();
});

const renderWidget = (
  props: Partial<Parameters<typeof CaptchaWidget>[0]> = {},
  language: UiLanguage = "es",
) => {
  const runtime = createFakeRecaptchaRuntime();
  const onTokenChange = vi.fn();
  const onAvailabilityChange = vi.fn();
  const result = render(
    <I18nProvider initialLanguage={language}>
      <CaptchaWidget
        siteKey="site-key-test"
        language={language}
        onTokenChange={onTokenChange}
        onAvailabilityChange={onAvailabilityChange}
        runtime={runtime}
        {...props}
      />
    </I18nProvider>,
  );
  return { ...result, runtime, onTokenChange, onAvailabilityChange };
};

describe("CaptchaWidget", () => {
  it("muestra la etiqueta, la alternativa de audio y renderiza el widget", async () => {
    const { runtime, onAvailabilityChange } = renderWidget();

    expect(screen.getByText("Verificación de seguridad")).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "Verificación por audio" }),
    ).toBeInTheDocument();
    expect(screen.getByRole("group", { name: /Verificación de seguridad/ }))
      .toBeInTheDocument();

    await waitFor(() => {
      expect(runtime.render).toHaveBeenCalledTimes(1);
    });
    expect(runtime.load).toHaveBeenCalledWith("es");
    expect(onAvailabilityChange).toHaveBeenCalledWith(true);
  });

  it("pasa de sin resolver a superado en cliente y anuncia el estado", async () => {
    const { runtime, onTokenChange } = renderWidget();
    await waitFor(() => {
      expect(runtime.options()).not.toBeNull();
    });

    runtime.options()?.callback("token-cliente");

    expect(onTokenChange).toHaveBeenCalledWith("token-cliente");
    await waitFor(() => {
      expect(screen.getByRole("status")).toHaveTextContent(
        "CAPTCHA superado en el cliente. El servidor lo validará al enviar.",
      );
    });
  });

  it("se reinicia al expirar o recibir error del widget", async () => {
    const { runtime, onTokenChange } = renderWidget();
    await waitFor(() => {
      expect(runtime.options()).not.toBeNull();
    });

    runtime.options()?.expiredCallback();

    expect(onTokenChange).toHaveBeenLastCalledWith(null);
    expect(runtime.reset).toHaveBeenCalledWith(1);
    await waitFor(() => {
      expect(screen.getByRole("status")).toHaveTextContent(
        "El CAPTCHA se ha reiniciado. Vuelve a marcar la casilla.",
      );
    });
  });

  it("muestra el error CAPTCHA inválido y se reinicia al recibir CAPTCHA_INVALID", async () => {
    const { rerender, runtime, onTokenChange } = renderWidget();
    await waitFor(() => {
      expect(runtime.options()).not.toBeNull();
    });

    rerender(
      <I18nProvider initialLanguage="es">
        <CaptchaWidget
          siteKey="site-key-test"
          language="es"
          onTokenChange={onTokenChange}
          resetKey={1}
          errorKey="err-captcha-invalid"
          runtime={runtime}
        />
      </I18nProvider>,
    );

    expect(runtime.reset).toHaveBeenCalledWith(1);
    expect(onTokenChange).toHaveBeenLastCalledWith(null);
    const group = screen.getByRole("group", { name: /Verificación de seguridad/ });
    expect(group).toHaveAttribute("aria-invalid", "true");
    expect(group).toHaveAttribute("aria-describedby", "captcha-error");
    expect(screen.getByText(
      "El CAPTCHA no es válido o ha caducado. Vuelve a intentarlo.",
    )).toBeInTheDocument();
    await waitFor(() => {
      expect(screen.getByRole("status")).toHaveTextContent(
        "El CAPTCHA se ha reiniciado. Vuelve a marcar la casilla.",
      );
    });
  });

  it("muestra reg-captcha-missing asociado al bloque", async () => {
    const { runtime } = renderWidget({
      errorKey: "reg-captcha-missing",
    });
    await waitFor(() => {
      expect(runtime.render).toHaveBeenCalled();
    });

    expect(screen.getByText(
      "Marca la casilla del CAPTCHA para continuar.",
    )).toBeInTheDocument();
    expect(
      screen.getByRole("group", { name: /Verificación de seguridad/ }),
    ).toHaveAttribute("aria-describedby", "captcha-error");
  });

  it("muestra reg-captcha-load-error si el script no carga y bloquea la disponibilidad", async () => {
    const runtime = createFakeRecaptchaRuntime({
      loadError: new Error("script caído"),
    });
    const onAvailabilityChange = vi.fn();
    render(
      <I18nProvider initialLanguage="es">
        <CaptchaWidget
          siteKey="site-key-test"
          language="es"
          onTokenChange={vi.fn()}
          onAvailabilityChange={onAvailabilityChange}
          runtime={runtime}
        />
      </I18nProvider>,
    );

    expect(await screen.findByText(
      "No se pudo cargar el CAPTCHA. Recarga la página o inténtalo de nuevo más tarde.",
    )).toBeInTheDocument();
    expect(onAvailabilityChange).toHaveBeenCalledWith(false);
    expect(screen.queryByTestId("captcha-widget")).not.toBeInTheDocument();
  });

  it("trata una site key vacía como CAPTCHA no cargado", async () => {
    const runtime = createFakeRecaptchaRuntime();
    const onAvailabilityChange = vi.fn();
    render(
      <I18nProvider initialLanguage="es">
        <CaptchaWidget
          siteKey=""
          language="es"
          onTokenChange={vi.fn()}
          onAvailabilityChange={onAvailabilityChange}
          runtime={runtime}
        />
      </I18nProvider>,
    );

    expect(await screen.findByText(
      "No se pudo cargar el CAPTCHA. Recarga la página o inténtalo de nuevo más tarde.",
    )).toBeInTheDocument();
    expect(onAvailabilityChange).toHaveBeenCalledWith(false);
    expect(runtime.load).not.toHaveBeenCalled();
  });

  it("anuncia el estado no disponible (503) y soporta inglés", async () => {
    const { runtime } = renderWidget(
      { unavailable: true, errorKey: "reg-captcha-missing" },
      "en",
    );
    await waitFor(() => {
      expect(runtime.render).toHaveBeenCalled();
    });

    expect(screen.getByText("Security check")).toBeInTheDocument();
    expect(screen.getByText("Complete the CAPTCHA to continue.")).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "Audio verification" }),
    ).toBeInTheDocument();
    await waitFor(() => {
      expect(screen.getByRole("status")).toHaveTextContent(
        "The CAPTCHA could not be verified. Please try again.",
      );
    });
  });

  it("permite activar la alternativa de audio por teclado", async () => {
    const { runtime } = renderWidget();
    await waitFor(() => {
      expect(runtime.render).toHaveBeenCalled();
    });
    const audioButton = screen.getByRole("button", {
      name: "Verificación por audio",
    });
    audioButton.focus();
    expect(audioButton).toHaveFocus();
    expect(() => fireEvent.click(audioButton)).not.toThrow();
  });
});
