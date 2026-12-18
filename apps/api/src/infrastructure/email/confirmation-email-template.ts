import type { RegistrationLanguage } from "@dcs723/contracts/registration-validation";

export interface ConfirmationEmailContent {
  subject: string;
  text: string;
  html: string;
}

interface ConfirmationEmailMessages {
  subject: string;
  greeting: string;
  body: string;
  linkText: string;
  noPassword: string;
}

const CONFIRMATION_EMAIL_MESSAGES: Record<
  RegistrationLanguage,
  ConfirmationEmailMessages
> = {
  es: {
    subject: "Confirma tu correo en DCSTrader",
    greeting: "Hola:",
    body: "Has creado una cuenta en DCSTrader con este correo. Para activarla, abre este enlace: {{confirmationUrl}} El enlace no caduca y solo puede usarse una vez. Si no has solicitado esta cuenta, ignora este correo.",
    linkText: "Confirmar mi correo",
    noPassword: "Por seguridad, este correo nunca incluye tu contraseña.",
  },
  en: {
    subject: "Confirm your email on DCSTrader",
    greeting: "Hello,",
    body: "You have created a DCSTrader account with this email address. To activate it, open this link: {{confirmationUrl}} The link does not expire and can only be used once. If you did not request this account, ignore this email.",
    linkText: "Confirm my email",
    noPassword:
      "For your security, this email never includes your password.",
  },
};

const escapeHtml = (value: string): string =>
  value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");

/** Plantilla C-01 del correo de confirmación en `es` o `en`. */
export const buildConfirmationEmail = (
  language: RegistrationLanguage,
  confirmationUrl: string,
): ConfirmationEmailContent => {
  const messages = CONFIRMATION_EMAIL_MESSAGES[language];
  const body = messages.body.replace("{{confirmationUrl}}", confirmationUrl);
  const text = [
    messages.greeting,
    body,
    `${messages.linkText}: ${confirmationUrl}`,
    messages.noPassword,
  ].join("\n\n");

  const htmlBody = escapeHtml(messages.body).replace(
    escapeHtml("{{confirmationUrl}}"),
    `<a href="${escapeHtml(confirmationUrl)}">${escapeHtml(confirmationUrl)}</a>`,
  );

  const html = [
    `<p>${escapeHtml(messages.greeting)}</p>`,
    `<p>${htmlBody}</p>`,
    `<p><a href="${escapeHtml(confirmationUrl)}">${escapeHtml(messages.linkText)}</a></p>`,
    `<p>${escapeHtml(messages.noPassword)}</p>`,
  ].join("\n");

  return {
    subject: messages.subject,
    text,
    html,
  };
};
