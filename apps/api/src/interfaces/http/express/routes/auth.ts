import { Router } from "express";

import type { LoginRateLimiter } from "../../../../application/ports/login-rate-limiter.js";
import type { GetOrCreateAuthSession } from "../../../../application/use-cases/get-or-create-auth-session.js";
import type { LoginUser } from "../../../../application/use-cases/login-user.js";
import type { LogoutUser } from "../../../../application/use-cases/logout-user.js";
import type { SessionCookieOptions } from "../cookies.js";
import {
  createGetSessionController,
  createLoginController,
  createLogoutController,
} from "../controllers/login-controller.js";
import { createLoginRateLimit } from "../middlewares/login-rate-limit.js";

export interface AuthRouterDependencies {
  getOrCreateAuthSession: GetOrCreateAuthSession;
  loginUser: LoginUser;
  logoutUser: LogoutUser;
  rateLimiter: LoginRateLimiter;
  cookieOptions: SessionCookieOptions;
}

export const createAuthRouter = (
  dependencies: AuthRouterDependencies,
): Router => {
  const router = Router();

  // Todas las respuestas de autenticación son no cacheables (arquitectura §5).
  router.use((_req, res, next) => {
    res.setHeader("Cache-Control", "no-store");
    next();
  });

  router.get(
    "/session",
    createGetSessionController(
      dependencies.getOrCreateAuthSession,
      dependencies.cookieOptions,
    ),
  );

  router.post(
    "/login",
    createLoginRateLimit(dependencies.rateLimiter),
    createLoginController(dependencies.loginUser, dependencies.cookieOptions),
  );

  router.post(
    "/logout",
    createLogoutController(dependencies.logoutUser, dependencies.cookieOptions),
  );

  return router;
};
