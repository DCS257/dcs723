import { isOpaqueToken } from "@dcs723/contracts/registration-validation";

import { LoginValidationError } from "../errors/auth-errors.js";

export interface SessionSnapshot {
  id: string | null;
  tokenHash: string;
  userId: string | null;
  authenticatedAt: Date | null;
  csrfToken: string;
  createdAt: Date;
}

export interface CreateAnonymousSessionProps {
  tokenHash: string;
  csrfToken: string;
  now: Date;
}

export interface CreateAuthenticatedSessionProps {
  tokenHash: string;
  csrfToken: string;
  userId: string;
  now: Date;
}

export interface AuthenticateSessionProps {
  tokenHash: string;
  csrfToken: string;
  userId: string;
  now: Date;
}

const TOKEN_HASH_PATTERN = /^[0-9a-f]{64}$/;

/**
 * Agregado `Session` (ADR-0013/0014).
 *
 * Invariantes:
 * - una sesión es anónima (`userId` y `authenticatedAt` nulos) o autenticada
 *   (`userId` y `authenticatedAt` no nulos); nunca una mezcla;
 * - no existe caducidad por tiempo;
 * - al autenticar se regeneran el hash del identificador y el token CSRF.
 */
export class Session {
  private readonly sessionId: string | null;
  private readonly tokenHashValue: string;
  private readonly userIdValue: string | null;
  private readonly authenticatedAtValue: Date | null;
  private readonly csrfTokenValue: string;
  private readonly createdAtValue: Date;

  private constructor(snapshot: SessionSnapshot) {
    this.sessionId = snapshot.id;
    this.tokenHashValue = snapshot.tokenHash;
    this.userIdValue = snapshot.userId;
    this.authenticatedAtValue = snapshot.authenticatedAt;
    this.csrfTokenValue = snapshot.csrfToken;
    this.createdAtValue = snapshot.createdAt;
  }

  static createAnonymous(props: CreateAnonymousSessionProps): Session {
    return Session.validateAndBuild({
      id: null,
      tokenHash: props.tokenHash,
      userId: null,
      authenticatedAt: null,
      csrfToken: props.csrfToken,
      createdAt: props.now,
    });
  }

  static createAuthenticated(
    props: CreateAuthenticatedSessionProps,
  ): Session {
    return Session.validateAndBuild({
      id: null,
      tokenHash: props.tokenHash,
      userId: props.userId,
      authenticatedAt: props.now,
      csrfToken: props.csrfToken,
      createdAt: props.now,
    });
  }

  static reconstitute(snapshot: SessionSnapshot): Session {
    return Session.validateAndBuild(snapshot);
  }

  private static validateAndBuild(snapshot: SessionSnapshot): Session {
    if (!TOKEN_HASH_PATTERN.test(snapshot.tokenHash)) {
      throw new LoginValidationError();
    }
    if (!isOpaqueToken(snapshot.csrfToken)) {
      throw new LoginValidationError();
    }
    const anonymous =
      snapshot.userId === null && snapshot.authenticatedAt === null;
    const authenticated =
      snapshot.userId !== null && snapshot.authenticatedAt !== null;
    if (!anonymous && !authenticated) {
      throw new LoginValidationError();
    }
    return new Session(snapshot);
  }

  get id(): string | null {
    return this.sessionId;
  }

  get tokenHash(): string {
    return this.tokenHashValue;
  }

  get userId(): string | null {
    return this.userIdValue;
  }

  get authenticatedAt(): Date | null {
    return this.authenticatedAtValue;
  }

  get csrfToken(): string {
    return this.csrfTokenValue;
  }

  get createdAt(): Date {
    return this.createdAtValue;
  }

  get isAnonymous(): boolean {
    return this.userIdValue === null;
  }

  get isAuthenticated(): boolean {
    return this.userIdValue !== null && this.authenticatedAtValue !== null;
  }

  /**
   * Regenera la sesión al autenticar: nuevo identificador (hash) y nuevo token
   * CSRF, y fija `authenticatedAt` (P-8, CA-10). Devuelve una sesión nueva sin
   * `id` porque la fila persistida se crea en la regeneración transaccional.
   */
  authenticate(props: AuthenticateSessionProps): Session {
    if (!this.isAnonymous) {
      throw new LoginValidationError();
    }
    if (
      props.tokenHash === this.tokenHashValue ||
      props.csrfToken === this.csrfTokenValue
    ) {
      throw new LoginValidationError();
    }
    return Session.createAuthenticated({
      tokenHash: props.tokenHash,
      csrfToken: props.csrfToken,
      userId: props.userId,
      now: props.now,
    });
  }

  toSnapshot(): SessionSnapshot {
    return {
      id: this.sessionId,
      tokenHash: this.tokenHashValue,
      userId: this.userIdValue,
      authenticatedAt: this.authenticatedAtValue,
      csrfToken: this.csrfTokenValue,
      createdAt: this.createdAtValue,
    };
  }
}
