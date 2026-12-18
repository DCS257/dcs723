import { z } from "zod";

import {
  isValidEmail,
  isValidLanguage,
  isValidPassword,
  type RegistrationLanguage,
} from "@dcs723/contracts/registration-validation";

export interface RegisterUserRequestData {
  email: string;
  password: string;
  passwordConfirmation: string;
  language: RegistrationLanguage;
  captchaToken: string;
}

export interface ConfirmEmailRequestData {
  token: string;
}

const REGISTER_MESSAGES = {
  emailRequired: "El correo electrónico es obligatorio",
  emailInvalidField: "El correo electrónico no es válido",
  emailFormat: "El formato del correo no es válido",
  passwordRequired: "La contraseña es obligatoria",
  passwordInvalidField: "La contraseña no es válida",
  passwordPolicy: "La contraseña no cumple la política",
  confirmationRequired: "La confirmación de contraseña es obligatoria",
  confirmationInvalidField: "La confirmación de contraseña no es válida",
  confirmationMismatch: "La confirmación de contraseña no coincide",
  language: "El idioma es obligatorio y debe ser es o en",
  captcha: "El CAPTCHA no es válido o ha caducado",
} as const;

export const registerUserSchema = z
  .object({
    email: z.unknown().optional(),
    password: z.unknown().optional(),
    passwordConfirmation: z.unknown().optional(),
    language: z.unknown().optional(),
    captchaToken: z.unknown().optional(),
  })
  .strict()
  .superRefine((value, ctx) => {
    const email = value.email;
    if (email === undefined || email === null || email === "") {
      ctx.addIssue({
        code: "custom",
        path: ["email"],
        message: REGISTER_MESSAGES.emailRequired,
        params: { detailCode: "REQUIRED_FIELD" },
      });
    } else if (typeof email !== "string") {
      ctx.addIssue({
        code: "custom",
        path: ["email"],
        message: REGISTER_MESSAGES.emailInvalidField,
        params: { detailCode: "INVALID_FIELD" },
      });
    } else if (!isValidEmail(email)) {
      ctx.addIssue({
        code: "custom",
        path: ["email"],
        message: REGISTER_MESSAGES.emailFormat,
        params: { detailCode: "INVALID_EMAIL_FORMAT" },
      });
    }

    const password = value.password;
    if (password === undefined || password === null || password === "") {
      ctx.addIssue({
        code: "custom",
        path: ["password"],
        message: REGISTER_MESSAGES.passwordRequired,
        params: { detailCode: "REQUIRED_FIELD" },
      });
    } else if (typeof password !== "string") {
      ctx.addIssue({
        code: "custom",
        path: ["password"],
        message: REGISTER_MESSAGES.passwordInvalidField,
        params: { detailCode: "INVALID_FIELD" },
      });
    } else if (!isValidPassword(password)) {
      ctx.addIssue({
        code: "custom",
        path: ["password"],
        message: REGISTER_MESSAGES.passwordPolicy,
        params: { detailCode: "PASSWORD_POLICY" },
      });
    }

    const confirmation = value.passwordConfirmation;
    if (confirmation === undefined || confirmation === null || confirmation === "") {
      ctx.addIssue({
        code: "custom",
        path: ["passwordConfirmation"],
        message: REGISTER_MESSAGES.confirmationRequired,
        params: { detailCode: "REQUIRED_FIELD" },
      });
    } else if (typeof confirmation !== "string") {
      ctx.addIssue({
        code: "custom",
        path: ["passwordConfirmation"],
        message: REGISTER_MESSAGES.confirmationInvalidField,
        params: { detailCode: "INVALID_FIELD" },
      });
    } else if (typeof password === "string" && password !== confirmation) {
      ctx.addIssue({
        code: "custom",
        path: ["passwordConfirmation"],
        message: REGISTER_MESSAGES.confirmationMismatch,
        params: { detailCode: "PASSWORD_CONFIRMATION_MISMATCH" },
      });
    }

    if (!isValidLanguage(value.language)) {
      ctx.addIssue({
        code: "custom",
        path: ["language"],
        message: REGISTER_MESSAGES.language,
        params: { detailCode: "LANGUAGE_INVALID" },
      });
    }

    const captcha = value.captchaToken;
    if (typeof captcha !== "string" || captcha.length === 0) {
      ctx.addIssue({
        code: "custom",
        path: ["captchaToken"],
        message: REGISTER_MESSAGES.captcha,
        params: { detailCode: "CAPTCHA_INVALID" },
      });
    }
  })
  .transform((value): RegisterUserRequestData => ({
    email: value.email as string,
    password: value.password as string,
    passwordConfirmation: value.passwordConfirmation as string,
    language: value.language as RegistrationLanguage,
    captchaToken: value.captchaToken as string,
  }));

export const confirmEmailSchema = z
  .object({
    token: z.unknown().optional(),
  })
  .strict()
  .superRefine((value, ctx) => {
    if (typeof value.token !== "string" || value.token.length === 0) {
      ctx.addIssue({
        code: "custom",
        path: ["token"],
        message: "El token es obligatorio",
        params: { detailCode: "REQUIRED_FIELD" },
      });
    } else if (value.token.length > 256) {
      ctx.addIssue({
        code: "custom",
        path: ["token"],
        message: "El token no es válido",
        params: { detailCode: "INVALID_FIELD" },
      });
    }
  })
  .transform((value): ConfirmEmailRequestData => ({
    token: value.token as string,
  }));
