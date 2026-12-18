import nodemailer from "nodemailer";

import type {
  ConfirmationEmailInput,
  EmailSender,
} from "../../application/ports/email-sender.js";
import type { Logger } from "../../application/ports/logger.js";
import { buildConfirmationEmail } from "./confirmation-email-template.js";

export interface OutgoingMail {
  from: string;
  to: string;
  subject: string;
  text: string;
  html: string;
}

export interface MailTransport {
  sendMail(message: OutgoingMail): Promise<unknown>;
}

export interface NodemailerEmailSenderOptions {
  host: string;
  port: number;
  secure: boolean;
  requireTls: boolean;
  user?: string;
  password?: string;
  mailFrom: string;
  timeoutMs: number;
  logger?: Logger;
  transport?: MailTransport;
}

const withTimeout = async <T>(
  promise: Promise<T>,
  timeoutMs: number,
): Promise<T> => {
  let timer: NodeJS.Timeout | undefined;
  const timeout = new Promise<never>((_resolve, reject) => {
    timer = setTimeout(() => {
      reject(new Error("El envío SMTP superó el tiempo máximo"));
    }, timeoutMs);
    timer.unref?.();
  });

  try {
    return await Promise.race([promise, timeout]);
  } finally {
    if (timer !== undefined) {
      clearTimeout(timer);
    }
  }
};

/** Envío SMTP con `nodemailer`, TLS, timeout y sin reintentos automáticos (ADR-0008). */
export class NodemailerEmailSender implements EmailSender {
  private readonly options: NodemailerEmailSenderOptions;
  private readonly transport: MailTransport;

  constructor(options: NodemailerEmailSenderOptions) {
    this.options = options;
    this.transport = options.transport ?? this.createTransport(options);
  }

  private createTransport(options: NodemailerEmailSenderOptions): MailTransport {
    const transporter = nodemailer.createTransport({
      host: options.host,
      port: options.port,
      secure: options.secure,
      requireTLS: options.requireTls,
      ...(options.user !== undefined && options.password !== undefined
        ? { auth: { user: options.user, pass: options.password } }
        : {}),
      connectionTimeout: options.timeoutMs,
      greetingTimeout: options.timeoutMs,
      socketTimeout: options.timeoutMs,
      logger: false,
      debug: false,
    });

    return {
      sendMail: (message: OutgoingMail) => transporter.sendMail(message),
    };
  }

  async sendConfirmationEmail(input: ConfirmationEmailInput): Promise<void> {
    const template = buildConfirmationEmail(
      input.language,
      input.confirmationUrl,
    );
    const message: OutgoingMail = {
      from: this.options.mailFrom,
      to: input.to,
      subject: template.subject,
      text: template.text,
      html: template.html,
    };

    try {
      await withTimeout(
        this.transport.sendMail(message),
        this.options.timeoutMs,
      );
    } catch (error) {
      this.options.logger?.warn("email_delivery_failed", {
        reason: error instanceof Error ? error.name : "UnknownError",
      });
      throw error;
    }
  }
}
