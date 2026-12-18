import { Session } from "../../domain/aggregates/session.js";
import type { SessionRepository } from "../../domain/ports/session-repository.js";
import type { UserRepository } from "../../domain/ports/user-repository.js";
import type { Clock } from "../ports/clock.js";
import type { CsrfTokenGenerator } from "../ports/csrf-token-generator.js";
import type { Logger } from "../ports/logger.js";
import type { SessionTokenGenerator } from "../ports/session-token-generator.js";

export const ANONYMOUS_SESSION_RETENTION_MS = 24 * 60 * 60 * 1000;

export interface GetOrCreateAuthSessionInput {
  sessionToken: string | null;
  requestId: string;
}

export interface GetOrCreateAuthSessionOutput {
  authenticated: boolean;
  csrfToken: string;
  /** Token en claro solo cuando se ha creado una sesión anónima nueva. */
  sessionToken: string | null;
}

export interface GetOrCreateAuthSessionDependencies {
  sessionRepository: SessionRepository;
  userRepository: UserRepository;
  sessionTokenGenerator: SessionTokenGenerator;
  csrfTokenGenerator: CsrfTokenGenerator;
  clock: Clock;
  logger: Logger;
}

/**
 * Bootstrap de sesión y CSRF (arquitectura §4.1, TASK-005): devuelve la sesión
 * actual o crea una sesión anónima nueva; no crea nunca una sesión autenticada.
 */
export class GetOrCreateAuthSession {
  private readonly deps: GetOrCreateAuthSessionDependencies;

  constructor(deps: GetOrCreateAuthSessionDependencies) {
    this.deps = deps;
  }

  async execute(
    input: GetOrCreateAuthSessionInput,
  ): Promise<GetOrCreateAuthSessionOutput> {
    const {
      sessionRepository,
      userRepository,
      sessionTokenGenerator,
      csrfTokenGenerator,
      clock,
    } = this.deps;
    const now = clock.now();

    await this.cleanupAnonymousSessions(now, input.requestId);

    if (input.sessionToken !== null && input.sessionToken.length > 0) {
      const tokenHash = sessionTokenGenerator.hashToken(input.sessionToken);
      const existing = await sessionRepository.findByTokenHash(tokenHash);

      if (existing !== null) {
        if (existing.isAnonymous) {
          return {
            authenticated: false,
            csrfToken: existing.csrfToken,
            sessionToken: null,
          };
        }

        const userId = existing.userId;
        if (userId !== null) {
          const user = await userRepository.findById(userId);
          if (user !== null && user.status === "active") {
            return {
              authenticated: true,
              csrfToken: existing.csrfToken,
              sessionToken: null,
            };
          }
        }

        // Sesión autenticada de cuenta inexistente o no activa: se invalida y
        // se trata como ausente (RT-7).
        if (existing.id !== null) {
          await sessionRepository.deleteById(existing.id);
        } else {
          await sessionRepository.deleteByTokenHash(tokenHash);
        }
      }
    }

    const generatedToken = sessionTokenGenerator.generate();
    const csrfToken = csrfTokenGenerator.generate();
    const anonymous = Session.createAnonymous({
      tokenHash: generatedToken.tokenHash,
      csrfToken,
      now,
    });
    await sessionRepository.create(anonymous);

    return {
      authenticated: false,
      csrfToken,
      sessionToken: generatedToken.token,
    };

    // La limpieza es oportunista y nunca debe impedir responder a la sesión.
  }

  private async cleanupAnonymousSessions(
    now: Date,
    requestId: string,
  ): Promise<void> {
    const cutoff = new Date(now.getTime() - ANONYMOUS_SESSION_RETENTION_MS);
    try {
      await this.deps.sessionRepository.deleteAnonymousOlderThan(cutoff);
    } catch (error) {
      this.deps.logger.warn("auth_anonymous_session_cleanup_failed", {
        requestId,
        errorName: error instanceof Error ? error.name : "UnknownError",
      });
    }
  }
}
