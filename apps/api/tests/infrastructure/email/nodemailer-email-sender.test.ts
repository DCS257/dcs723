import { describe, expect, it, vi } from "vitest";

import { NodemailerEmailSender } from "../../../src/infrastructure/email/nodemailer-email-sender.js";
import { createCapturingLogger } from "../../doubles/capturing-logger.js";

const baseOptions = {
  host: "smtp.example.test",
  port: 587,
  secure: false,
  requireTls: true,
  user: "smtp-user",
  password: "smtp-password-secreta",
  mailFrom: "no-reply@example.test",
  timeoutMs: 1000,
};

describe("NodemailerEmailSender", () => {
  it.each(["es", "en"] as const)(
    "envía asunto, texto y HTML en %s con el enlace de confirmación",
    async (language) => {
      const sendMail = vi.fn().mockResolvedValue({ messageId: "1" });
      const sender = new NodemailerEmailSender({
        ...baseOptions,
        transport: { sendMail },
      });
      const confirmationUrl =
        "https://app.example.test/confirm-email?token=a%2Fb%2Bc";

      await sender.sendConfirmationEmail({
        to: "usuario@example.com",
        confirmationUrl,
        language,
      });

      expect(sendMail).toHaveBeenCalledTimes(1);
      const message = sendMail.mock.calls[0]?.[0] as {
        from: string;
        to: string;
        subject: string;
        text: string;
        html: string;
      };
      expect(message.from).toBe("no-reply@example.test");
      expect(message.to).toBe("usuario@example.com");
      expect(message.subject).toBe(
        language === "es"
          ? "Confirma tu correo en DCSTrader"
          : "Confirm your email on DCSTrader",
      );
      expect(message.text).toContain(confirmationUrl);
      expect(message.html).toContain(confirmationUrl);
    },
  );

  it("propaga el error SMTP al caso de uso y no registra contraseña ni token", async () => {
    const sendMail = vi
      .fn()
      .mockRejectedValue(new Error("SMTP rechazó el envío"));
    const captured = createCapturingLogger();
    const sender = new NodemailerEmailSender({
      ...baseOptions,
      logger: captured.logger,
      transport: { sendMail },
    });

    await expect(
      sender.sendConfirmationEmail({
        to: "usuario@example.com",
        confirmationUrl:
          "https://app.example.test/confirm-email?token=token-secreto",
        language: "es",
      }),
    ).rejects.toThrow("SMTP rechazó el envío");

    const logs = JSON.stringify(captured.entries);
    expect(logs).not.toContain("smtp-password-secreta");
    expect(logs).not.toContain("token-secreto");
  });

  it("respeta MAIL_TIMEOUT_MS y falla cerrado", async () => {
    const sendMail = vi.fn(
      () => new Promise(() => undefined),
    );
    const sender = new NodemailerEmailSender({
      ...baseOptions,
      timeoutMs: 20,
      transport: { sendMail },
    });

    await expect(
      sender.sendConfirmationEmail({
        to: "usuario@example.com",
        confirmationUrl:
          "https://app.example.test/confirm-email?token=token",
        language: "en",
      }),
    ).rejects.toThrow(/tiempo máximo/);
  });

  it("no reintenta automáticamente tras un fallo", async () => {
    const sendMail = vi.fn().mockRejectedValue(new Error("fallo"));
    const sender = new NodemailerEmailSender({
      ...baseOptions,
      transport: { sendMail },
    });

    await expect(
      sender.sendConfirmationEmail({
        to: "usuario@example.com",
        confirmationUrl: "https://app.example.test/confirm-email?token=x",
        language: "es",
      }),
    ).rejects.toThrow("fallo");
    expect(sendMail).toHaveBeenCalledTimes(1);
  });
});
