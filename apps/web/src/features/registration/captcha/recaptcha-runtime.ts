import type { UiLanguage } from "../../../i18n/messages";

export interface RecaptchaRenderOptions {
  siteKey: string;
  language: UiLanguage;
  callback: (token: string) => void;
  expiredCallback: () => void;
  errorCallback: () => void;
}

export interface RecaptchaRuntime {
  load(language: UiLanguage): Promise<void>;
  render(container: HTMLElement, options: RecaptchaRenderOptions): number;
  reset(widgetId: number): void;
}

interface GrecaptchaApi {
  ready(callback: () => void): void;
  render(container: HTMLElement, parameters: Record<string, unknown>): number;
  reset(widgetId?: number): void;
}

declare global {
  interface Window {
    grecaptcha?: GrecaptchaApi;
  }
}

const SCRIPT_ID = "recaptcha-v2-script";

export const createGoogleRecaptchaRuntime = (): RecaptchaRuntime => {
  let loadingPromise: Promise<void> | null = null;

  // El evento `load` del script solo garantiza que el objeto `grecaptcha`
  // existe; `render` no está disponible hasta que Google completa su
  // inicialización y dispara el callback de `ready`.
  const waitUntilReady = (): Promise<void> => {
    const grecaptcha = window.grecaptcha;
    if (grecaptcha === undefined) {
      return Promise.reject(new Error("reCAPTCHA no está disponible"));
    }
    if (typeof grecaptcha.ready !== "function") {
      return Promise.resolve();
    }
    return new Promise<void>((resolve) => {
      grecaptcha.ready(() => resolve());
    });
  };

  const load = (language: UiLanguage): Promise<void> => {
    if (typeof window === "undefined") {
      return Promise.reject(new Error("No window"));
    }
    if (window.grecaptcha !== undefined) {
      return waitUntilReady();
    }
    if (loadingPromise !== null) {
      return loadingPromise;
    }

    loadingPromise = new Promise<void>((resolve, reject) => {
      const onLoad = (): void => {
        waitUntilReady().then(resolve, reject);
      };
      const existing = document.getElementById(SCRIPT_ID);
      if (existing !== null) {
        existing.addEventListener("load", onLoad, { once: true });
        existing.addEventListener(
          "error",
          () => reject(new Error("No se pudo cargar reCAPTCHA")),
          { once: true },
        );
        return;
      }

      const script = document.createElement("script");
      script.id = SCRIPT_ID;
      script.src = `https://www.google.com/recaptcha/api.js?render=explicit&hl=${language}`;
      script.async = true;
      script.defer = true;
      script.addEventListener("load", onLoad, { once: true });
      script.addEventListener(
        "error",
        () => reject(new Error("No se pudo cargar reCAPTCHA")),
        { once: true },
      );
      document.head.appendChild(script);
    }).catch((error: unknown) => {
      loadingPromise = null;
      throw error;
    });

    return loadingPromise;
  };

  return {
    load,
    render: (container, options) => {
      if (window.grecaptcha === undefined) {
        throw new Error("reCAPTCHA no está disponible");
      }
      return window.grecaptcha.render(container, {
        sitekey: options.siteKey,
        hl: options.language,
        callback: options.callback,
        "expired-callback": options.expiredCallback,
        "error-callback": options.errorCallback,
      });
    },
    reset: (widgetId) => {
      window.grecaptcha?.reset(widgetId);
    },
  };
};
