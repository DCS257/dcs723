import { afterEach, describe, expect, it, vi } from "vitest";

import { createGoogleRecaptchaRuntime } from "../../../../src/features/registration/captcha/recaptcha-runtime";

type Grecaptcha = NonNullable<Window["grecaptcha"]>;

afterEach(() => {
  delete window.grecaptcha;
  document.getElementById("recaptcha-v2-script")?.remove();
});

const installGrecaptcha = (options: { deferReady?: boolean } = {}): {
  grecaptcha: Grecaptcha;
  ready: ReturnType<typeof vi.fn>;
  render: ReturnType<typeof vi.fn>;
  reset: ReturnType<typeof vi.fn>;
  flushReady: () => void;
} => {
  let pendingReady: (() => void) | undefined;
  const ready = vi.fn((callback: () => void) => {
    if (options.deferReady === true) {
      pendingReady = callback;
    } else {
      callback();
    }
  });
  const render = vi.fn(() => 7);
  const reset = vi.fn();
  const grecaptcha: Grecaptcha = {
    ready,
    render: render as unknown as Grecaptcha["render"],
    reset,
  };
  return {
    grecaptcha,
    ready,
    render,
    reset,
    flushReady: () => {
      pendingReady?.();
      pendingReady = undefined;
    },
  };
};

describe("createGoogleRecaptchaRuntime", () => {
  it("espera a grecaptcha.ready antes de resolver cuando el objeto ya existe", async () => {
    const runtime = createGoogleRecaptchaRuntime();
    const { grecaptcha, ready, flushReady } = installGrecaptcha({
      deferReady: true,
    });
    window.grecaptcha = grecaptcha;

    let resolved = false;
    const loading = runtime.load("es").then(() => {
      resolved = true;
    });
    await Promise.resolve();
    expect(ready).toHaveBeenCalledTimes(1);
    expect(resolved).toBe(false);

    flushReady();
    await loading;
    expect(resolved).toBe(true);
  });

  it("inyecta el script de Google con hl y espera ready tras el evento load", async () => {
    const runtime = createGoogleRecaptchaRuntime();
    const loading = runtime.load("en");

    const script = document.getElementById(
      "recaptcha-v2-script",
    ) as HTMLScriptElement | null;
    expect(script).not.toBeNull();
    expect(script?.src).toContain(
      "https://www.google.com/recaptcha/api.js?render=explicit&hl=en",
    );
    expect(script?.async).toBe(true);
    expect(script?.defer).toBe(true);

    const { grecaptcha, ready, flushReady } = installGrecaptcha({
      deferReady: true,
    });
    window.grecaptcha = grecaptcha;

    let resolved = false;
    const outcome = loading.then(() => {
      resolved = true;
    });
    script?.dispatchEvent(new Event("load"));
    await Promise.resolve();
    expect(ready).toHaveBeenCalledTimes(1);
    expect(resolved).toBe(false);

    flushReady();
    await outcome;
    expect(resolved).toBe(true);
  });

  it("reutiliza la carga en curso y rechaza si el script falla, permitiendo reintentar", async () => {
    const runtime = createGoogleRecaptchaRuntime();
    const first = runtime.load("es");
    const second = runtime.load("es");
    expect(first).toBe(second);

    const script = document.getElementById("recaptcha-v2-script");
    script?.dispatchEvent(new Event("error"));
    await expect(first).rejects.toThrow("No se pudo cargar reCAPTCHA");

    document.getElementById("recaptcha-v2-script")?.remove();
    const installed = installGrecaptcha();
    window.grecaptcha = installed.grecaptcha;
    await expect(runtime.load("es")).resolves.toBeUndefined();
    expect(installed.ready).toHaveBeenCalledTimes(1);
  });

  it("resuelve si grecaptcha existe sin función ready", async () => {
    const runtime = createGoogleRecaptchaRuntime();
    window.grecaptcha = {
      render: vi.fn() as unknown as Grecaptcha["render"],
      reset: vi.fn(),
    } as unknown as Grecaptcha;

    await expect(runtime.load("es")).resolves.toBeUndefined();
  });

  it("render delega en grecaptcha.render y reset en grecaptcha.reset; sin objeto falla", () => {
    const runtime = createGoogleRecaptchaRuntime();
    const container = document.createElement("div");
    const options = {
      siteKey: "site-key",
      language: "es" as const,
      callback: vi.fn(),
      expiredCallback: vi.fn(),
      errorCallback: vi.fn(),
    };

    expect(() => runtime.render(container, options)).toThrow(
      "reCAPTCHA no está disponible",
    );

    const installed = installGrecaptcha();
    window.grecaptcha = installed.grecaptcha;

    expect(runtime.render(container, options)).toBe(7);
    expect(installed.render).toHaveBeenCalledWith(container, {
      sitekey: "site-key",
      hl: "es",
      callback: options.callback,
      "expired-callback": options.expiredCallback,
      "error-callback": options.errorCallback,
    });

    runtime.reset(7);
    expect(installed.reset).toHaveBeenCalledWith(7);
  });
});
