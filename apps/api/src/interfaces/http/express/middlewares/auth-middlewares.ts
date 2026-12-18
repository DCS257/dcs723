import type { Request, RequestHandler } from "express";

import { CSRF_HEADER_NAME, tokensEqual } from "@dcs723/contracts/registration-validation";

import { Session } from "../../../../domain/aggregates/session.js";
import type { SessionRepository } from "../../../../domain/ports/session-repository.js";
import type { UserRepository } from "../../../../domain/ports/user-repository.js";
import type { SessionTokenGenerator } from "../../../../application/ports/session-token-generator.js";
import { AppError } from "../errors/app-error.js";
import { readSessionCookie, type SessionCookieOptions } from "../cookies.js";

export interface AuthMiddlewareDependencies {
  sessionRepository: SessionRepository;
  userRepository: UserRepository;
  sessionTokenGenerator: Pick<SessionTokenGenerator, "hashToken">;
  cookieOptions: SessionCookieOptions;
}

interface RequestWithAuth extends Request {
  auth?: { userId: string; sessionId: string };
}

// Contexto interno de la petición: no viaja en `req.auth` ni se expone al cliente.
const sessionContext = new WeakMap<Request, Session>();

const SAFE_METHODS = new Set(["GET", "HEAD", "OPTIONS"]);

const resolveAuthenticatedSession = async (
  req: Request,
  deps: AuthMiddlewareDependencies,
): Promise<Session | null> => {
  const token = readSessionCookie(req.headers.cookie, deps.cookieOptions);
  if (token === null || token.length === 0) {
    return null;
  }
  const tokenHash = deps.sessionTokenGenerator.hashToken(token);
  const session = await deps.sessionRepository.findByTokenHash(tokenHash);
  if (session === null || !session.isAuthenticated || session.userId === null) {
    return null;
  }
  const user = await deps.userRepository.findById(session.userId);
  if (user === null || user.status !== "active") {
    return null;
  }
  return session;
};

/**
 * Exige una sesión autenticada de cuenta `activo` y expone `req.auth` sin el
 * token de sesión. Reutilizable por MOD-004 a MOD-008 (TASK-012, RT-7).
 */
export const createRequireSession =
  (deps: AuthMiddlewareDependencies): RequestHandler =>
  async (req, _res, next) => {
    try {
      const session = await resolveAuthenticatedSession(req, deps);
      if (session === null || session.userId === null || session.id === null) {
        next(new AppError(401, "UNAUTHENTICATED", "No autenticado"));
        return;
      }
      sessionContext.set(req, session);
      (req as RequestWithAuth).auth = {
        userId: session.userId,
        sessionId: session.id,
      };
      next();
    } catch (error) {
      next(error);
    }
  };

/**
 * Exige `X-CSRF-Token` válido en métodos que cambian estado (ADR-0016):
 * comparación en tiempo constante contra el token de la sesión. Los métodos
 * seguros (`GET`/`HEAD`/`OPTIONS`) no lo exigen.
 */
export const createRequireCsrf =
  (deps: AuthMiddlewareDependencies): RequestHandler =>
  async (req, _res, next) => {
    if (SAFE_METHODS.has(req.method.toUpperCase())) {
      next();
      return;
    }
    try {
      let session = sessionContext.get(req) ?? null;
      if (session === null) {
        session = await resolveAuthenticatedSession(req, deps);
      }
      const headerToken = req.header(CSRF_HEADER_NAME.toLowerCase()) ?? null;

      if (
        session === null ||
        !session.isAuthenticated ||
        headerToken === null ||
        headerToken.length === 0 ||
        !tokensEqual(session.csrfToken, headerToken)
      ) {
        req.log?.warn("auth_csrf_rejected", {
          requestId: req.id,
          ipAddress: req.ip ?? req.socket.remoteAddress ?? "0.0.0.0",
          ...(session?.userId != null ? { userId: session.userId } : {}),
        });
        next(
          new AppError(403, "CSRF_INVALID", "La petición no es válida", [], true),
        );
        return;
      }
      sessionContext.set(req, session);
      next();
    } catch (error) {
      next(error);
    }
  };
