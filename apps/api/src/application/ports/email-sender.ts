import type { RegistrationLanguage } from "@dcs723/contracts/registration-validation";

export interface ConfirmationEmailInput {
  to: string;
  confirmationUrl: string;
  language: RegistrationLanguage;
}

export interface EmailSender {
  sendConfirmationEmail(input: ConfirmationEmailInput): Promise<void>;
}
