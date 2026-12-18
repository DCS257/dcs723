import { Router } from "express";

import type { RegistrationRateLimiter } from "../../../../application/ports/registration-rate-limiter.js";
import type { ConfirmEmail } from "../../../../application/use-cases/confirm-email.js";
import type { RegisterUser } from "../../../../application/use-cases/register-user.js";
import {
  createConfirmEmailController,
  createRegisterUserController,
} from "../controllers/registration-controller.js";
import { createRegistrationRateLimit } from "../middlewares/registration-rate-limit.js";
import { validate } from "../middlewares/validate.js";
import {
  confirmEmailSchema,
  registerUserSchema,
} from "../schemas/registration.js";

export interface RegistrationRouterDependencies {
  registerUser: RegisterUser;
  confirmEmail: ConfirmEmail;
  rateLimiter: RegistrationRateLimiter;
}

export const createRegistrationsRouter = (
  dependencies: RegistrationRouterDependencies,
): Router => {
  const router = Router();

  router.post(
    "/",
    createRegistrationRateLimit(dependencies.rateLimiter),
    validate({ body: registerUserSchema }),
    createRegisterUserController(dependencies.registerUser),
  );

  router.post(
    "/confirmations",
    validate({ body: confirmEmailSchema }),
    createConfirmEmailController(dependencies.confirmEmail),
  );

  return router;
};
