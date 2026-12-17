import { messages, type MessageKey, type UiLanguage } from "../../../i18n/messages";
import type { RegistrationRequestError } from "../../../services/registration-service";

export type RegistrationFieldName =
  | "email"
  | "password"
  | "passwordConfirmation"
  | "language"
  | "captchaToken";

export const FIELD_BY_PATH: Record<string, RegistrationFieldName> = {
  "body.email": "email",
  "body.password": "password",
  "body.passwordConfirmation": "passwordConfirmation",
  "body.language": "language",
  "body.captchaToken": "captchaToken",
};

const DETAIL_KEY_BY_CODE: Record<string, MessageKey> = {
  INVALID_EMAIL_FORMAT: "err-email-invalid",
  PASSWORD_POLICY: "err-password-policy",
  PASSWORD_CONFIRMATION_MISMATCH: "err-password-mismatch",
  CAPTCHA_INVALID: "err-captcha-invalid",
  LANGUAGE_INVALID: "err-language-invalid",
};

const REQUIRED_KEY_BY_FIELD: Record<RegistrationFieldName, MessageKey> = {
  email: "err-email-required",
  password: "err-password-required",
  passwordConfirmation: "err-password-confirm-required",
  language: "err-language-invalid",
  captchaToken: "reg-captcha-missing",
};

const GENERAL_KEY_BY_CODE: Record<string, MessageKey> = {
  REGISTRATION_REJECTED: "err-registration-rejected",
  RATE_LIMIT_EXCEEDED: "err-rate-limit",
  EMAIL_DELIVERY_FAILED: "err-email-delivery",
  CAPTCHA_UNAVAILABLE: "err-captcha-unavailable",
  CONFIRMATION_TOKEN_INVALID: "conf-invalid-title",
  CONFIRMATION_TOKEN_ALREADY_USED: "conf-already-used-title",
  BAD_REQUEST: "err-generic",
  INTERNAL_ERROR: "err-generic",
  NETWORK_ERROR: "err-network",
};

export interface TranslatedRegistrationError {
  fieldErrors: Partial<Record<RegistrationFieldName, MessageKey>>;
  generalError: MessageKey | null;
  shouldResetCaptcha: boolean;
}

export const translateRegistrationError = (
  error: RegistrationRequestError,
): TranslatedRegistrationError => {
  const fieldErrors: Partial<Record<RegistrationFieldName, MessageKey>> = {};
  let generalError: MessageKey | null = null;
  let shouldResetCaptcha = false;

  if (error.status === null || error.code === "NETWORK_ERROR") {
    return {
      fieldErrors,
      generalError: "err-network",
      shouldResetCaptcha: false,
    };
  }

  if (error.code === "VALIDATION_ERROR") {
    for (const detail of error.details) {
      if (detail.code === "UNEXPECTED_FIELD") {
        generalError = "err-generic";
        continue;
      }

      const field = FIELD_BY_PATH[detail.field];
      if (field === undefined) {
        generalError ??= "err-generic";
        continue;
      }

      let key: MessageKey;
      if (detail.code === "REQUIRED_FIELD") {
        key = REQUIRED_KEY_BY_FIELD[field];
      } else if (detail.code === "INVALID_FIELD") {
        key = "err-field-invalid";
      } else if (detail.code in DETAIL_KEY_BY_CODE) {
        key = DETAIL_KEY_BY_CODE[detail.code] as MessageKey;
      } else {
        key = "err-field-invalid";
      }

      fieldErrors[field] = key;
      if (field === "captchaToken" && detail.code === "CAPTCHA_INVALID") {
        shouldResetCaptcha = true;
      }
    }

    if (Object.keys(fieldErrors).length === 0 && generalError === null) {
      generalError = "err-generic";
    }

    return { fieldErrors, generalError, shouldResetCaptcha };
  }

  const generalKey = GENERAL_KEY_BY_CODE[error.code];
  generalError = generalKey ?? "err-generic";

  return { fieldErrors, generalError, shouldResetCaptcha };
};

export const translateRegistrationErrorForLanguage = (
  error: RegistrationRequestError,
  language: UiLanguage,
): { fieldErrors: Partial<Record<RegistrationFieldName, string>>; generalError: string | null } => {
  const translated = translateRegistrationError(error);
  const fieldErrors: Partial<Record<RegistrationFieldName, string>> = {};
  for (const [field, key] of Object.entries(translated.fieldErrors)) {
    if (key !== undefined) {
      fieldErrors[field as RegistrationFieldName] = messages[language][key];
    }
  }
  return {
    fieldErrors,
    generalError:
      translated.generalError === null
        ? null
        : messages[language][translated.generalError],
  };
};
