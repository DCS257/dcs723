import { tokensEqual } from "@dcs723/contracts/registration-validation";

import { CsrfTokenInvalidError } from "../../domain/errors/auth-errors.js";
import type { SessionRepository } from "../../domain/ports/session-repository.js";
import type { Logger } from "../ports/logger.js";
import type { SessionTokenGenerator } from "../ports/session-token-generator.js";

export interface LogoutUserInput {
  sessionToken: string | null;
  csrfToken: string | null;
  ipAddress: string;
  requestId: string;
}

export interface LogoutUserOutput {
  cookieCleared: true;
}

export interface LogoutUserDependencies {
  sessionRepository: SessionRepository;
  sessionTokenGenerator: Pick<SessionTokenGenerator, "hashToken">;
  logger: Logger;
}

/**
 * Cierre de la sesión actual (arquitectura §4.3, P-3, CA-9): borra solo la fila
 * de esta sesión; no toca otras sesiones del mismo usuario. Es idempotente si
 * no hay sesión válida.
 */
export class LogoutUser {
  private readonly deps: LogoutUserDependencies;

  constructor(deps: LogoutUserDependencies) {
    this.deps = deps;
  }

  async execute(input: LogoutUserInput): Promise<LogoutUserOutput> {
    const { sessionRepository, sessionTokenGenerator, logger } = this.deps;

    if (input.sessionToken === null || input.sessionToken.length === 0) {
      return { cookieCleared: true };
    }

    const tokenHash = sessionTokenGenerator.hashToken(input.sessionToken);
    const session = await sessionRepository.findByTokenHash(tokenHash);
    if (session === null) {
      return { cookieCleared: true };
    }

    if (session.isAuthenticated) {
      if (
        input.csrfToken === null ||
        input.csrfToken.length === 0 ||
        !tokensEqual(session.csrfToken, input.csrfToken)
      ) {
        logger.warn("auth_csrf_rejected", {
          requestId: input.requestId,
          ipAddress: input.ipAddress,
          ...(session.userId !== null ? { userId: session.userId } : {}),
        });
        throw new CsrfTokenInvalidError();
      }
    }

    const deleted = await sessionRepository.deleteByTokenHash(tokenHash);
    if (deleted && session.isAuthenticated && session.userId !== null) {
      logger.info("auth_logout_succeeded", {
        userId: session.userId,
        requestId: input.requestId,
      });
    }

    return { cookieCleared: true };
  }
}
