import type { RequestHandler } from "express";

import type { ConfirmEmail } from "../../../../application/use-cases/confirm-email.js";
import type { RegisterUser } from "../../../../application/use-cases/register-user.js";
import type {
  ConfirmEmailRequestData,
  RegisterUserRequestData,
} from "../schemas/registration.js";

export const createRegisterUserController =
  (registerUser: RegisterUser): RequestHandler =>
  async (req, res, next) => {
    try {
      const body = req.body as RegisterUserRequestData;
      const result = await registerUser.execute({
        email: body.email,
        password: body.password,
        passwordConfirmation: body.passwordConfirmation,
        language: body.language,
        captchaToken: body.captchaToken,
        ipAddress: req.ip ?? req.socket.remoteAddress ?? "0.0.0.0",
        requestId: req.id,
      });
      res.status(201).json(result);
    } catch (error) {
      next(error);
    }
  };

export const createConfirmEmailController =
  (confirmEmail: ConfirmEmail): RequestHandler =>
  async (req, res, next) => {
    try {
      const body = req.body as ConfirmEmailRequestData;
      const result = await confirmEmail.execute({
        token: body.token,
        requestId: req.id,
      });
      res.status(200).json(result);
    } catch (error) {
      next(error);
    }
  };
