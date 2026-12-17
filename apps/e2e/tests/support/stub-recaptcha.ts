import type { Page } from "@playwright/test";

/**
 * Stub del script de Google reCAPTCHA v2 para pruebas E2E sin red externa.
 * Implementa `ready`, `render` y `reset` como lo espera `recaptcha-runtime` y
 * añade un botón accesible que entrega un token al pulsarse.
 */
export const RECAPTCHA_STUB_SCRIPT = `window.grecaptcha = {
  ready: function (callback) {
    window.setTimeout(callback, 0);
  },
  render: function (container, options) {
    var button = document.createElement("button");
    button.type = "button";
    button.id = "e2e-captcha-checkbox";
    button.textContent = "No soy un robot";
    button.setAttribute("aria-label", "No soy un robot");
    button.style.minHeight = "44px";
    button.style.minWidth = "44px";
    button.addEventListener("click", function () {
      options.callback("e2e-captcha-token");
    });
    container.appendChild(button);
    return 1;
  },
  reset: function () {}
};`;

export const stubRecaptchaScript = async (page: Page): Promise<void> => {
  await page.route("https://www.google.com/recaptcha/api.js**", async (route) => {
    await route.fulfill({
      status: 200,
      contentType: "application/javascript",
      body: RECAPTCHA_STUB_SCRIPT,
    });
  });
};
