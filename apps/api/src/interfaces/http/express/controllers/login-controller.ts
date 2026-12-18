import type { RequestHandler } from "express";

import { CSRF_HEADER_NAME } from "@dcs723/contracts/registration-validation";

import type { GetOrCreateAuthSession } from "../../../../application/use-cases/get-or-create-auth-session.js";
import type { LoginUser } from "../../../../application/use-cases/login-user.js";
import type { LogoutUser } from "../../../../application/use-cases/logout-user.js";
import {
  buildClearSessionCookie,
  buildSessionCookie,
  readSessionCookie,
  type SessionCookieOptions,
} from "../cookies.js";
import { parseLoginRequestBody } from "../schemas/login.js";

export const createGetSessionController =
  (
    getOrCreateAuthSession: GetOrCreateAuthSession,
    cookieOptions: SessionCookieOptions,
  ): RequestHandler =>
  async (req, res, next) => {
    try {
      const sessionToken = readSessionCookie(
        req.headers.cookie,
        cookieOptions,
      );
      const result = await getOrCreateAuthSession.execute({
        sessionToken,
        requestId: req.id,
      });
      if (result.sessionToken !== null) {
        res.setHeader(
          "Set-Cookie",
          buildSessionCookie(result.sessionToken, cookieOptions),
        );
      }
      res.status(200).json({
        authenticated: result.authenticated,
        csrfToken: result.csrfToken,
      });
    } catch (error) {
      next(error);
    }
  };

export const createLoginController =
  (
    loginUser: LoginUser,
    cookieOptions: SessionCookieOptions,
  ): RequestHandler =>
  async (req, res, next) => {
    try {
      const body = parseLoginRequestBody(req.body);
      const sessionToken = readSessionCookie(
        req.headers.cookie,
        cookieOptions,
      );
      const csrfToken = req.header(CSRF_HEADER_NAME.toLowerCase()) ?? null;
      const result = await loginUser.execute({
        email: body.email,
        password: body.password,
        captchaToken: body.captchaToken,
        sessionToken,
        csrfToken,
        ipAddress: req.ip ?? req.socket.remoteAddress ?? "0.0.0.0",
        requestId: req.id,
      });
      res.setHeader(
        "Set-Cookie",
        buildSessionCookie(result.sessionToken, cookieOptions),
      );
      res.status(200).json({
        status: result.status,
        csrfToken: result.csrfToken,
      });
    } catch (error) {
      next(error);
    }
  };

export const createLogoutController =
  (
    logoutUser: LogoutUser,
    cookieOptions: SessionCookieOptions,
  ): RequestHandler =>
  async (req, res, next) => {
    try {
      const sessionToken = readSessionCookie(
        req.headers.cookie,
        cookieOptions,
      );
      const csrfToken = req.header(CSRF_HEADER_NAME.toLowerCase()) ?? null;
      await logoutUser.execute({
        sessionToken,
        csrfToken,
        ipAddress: req.ip ?? req.socket.remoteAddress ?? "0.0.0.0",
        requestId: req.id,
      });
      res.setHeader("Set-Cookie", buildClearSessionCookie(cookieOptions));
      res.status(204).end();
    } catch (error) {
      next(error);
    }
  };
