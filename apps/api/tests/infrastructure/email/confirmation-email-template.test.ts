import { describe, expect, it } from "vitest";

import { buildConfirmationEmail } from "../../../src/infrastructure/email/confirmation-email-template.js";

describe("plantilla C-01 del correo de confirmación", () => {
  const url =
    "https://app.example.test/confirm-email?token=abc%2Fdef%2Bghi";

  it("renderiza los textos literales en español", () => {
    const email = buildConfirmationEmail("es", url);

    expect(email.subject).toBe("Confirma tu correo en DCSTrader");
    expect(email.text).toContain("Hola:");
    expect(email.text).toContain(
      "Has creado una cuenta en DCSTrader con este correo. Para activarla, abre este enlace:",
    );
    expect(email.text).toContain(url);
    expect(email.text).toContain(
      "El enlace no caduca y solo puede usarse una vez. Si no has solicitado esta cuenta, ignora este correo.",
    );
    expect(email.text).toContain("Confirmar mi correo");
    expect(email.text).toContain(
      "Por seguridad, este correo nunca incluye tu contraseña.",
    );
    expect(email.html).toContain(url);
    expect(email.text.toLowerCase()).not.toContain("reenv");
  });

  it("renderiza los textos literales en inglés", () => {
    const email = buildConfirmationEmail("en", url);

    expect(email.subject).toBe("Confirm your email on DCSTrader");
    expect(email.text).toContain("Hello,");
    expect(email.text).toContain(
      "You have created a DCSTrader account with this email address. To activate it, open this link:",
    );
    expect(email.text).toContain(url);
    expect(email.text).toContain(
      "The link does not expire and can only be used once. If you did not request this account, ignore this email.",
    );
    expect(email.text).toContain("Confirm my email");
    expect(email.text).toContain(
      "For your security, this email never includes your password.",
    );
    expect(email.html).toContain(url);
    expect(email.text.toLowerCase()).not.toContain("resend");
  });

  it("no incluye secretos ni datos de otros estados", () => {
    for (const language of ["es", "en"] as const) {
      const email = buildConfirmationEmail(language, url);
      expect(email.text).not.toContain("Clave#2026");
      expect(email.text).not.toContain("password:");
      expect(email.html).not.toContain("{{confirmationUrl}}");
    }
  });
});
