import type { Session } from "../aggregates/session.js";

export interface SessionRepository {
  /** Persiste una sesión nueva (anónima o autenticada) y devuelve su `id`. */
  create(session: Session): Promise<Session>;
  /** Busca una sesión por el hash SHA-256 de su identificador opaco. */
  findByTokenHash(tokenHash: string): Promise<Session | null>;
  /** Borra la sesión con ese hash; `true` si existía. */
  deleteByTokenHash(tokenHash: string): Promise<boolean>;
  /** Borra una sesión por `id`; `true` si existía. */
  deleteById(id: string): Promise<boolean>;
  /**
   * Regeneración atómica en login: borra la sesión anónima previa (por hash) e
   * inserta la sesión autenticada nueva en la misma transacción (P-8, CA-10).
   */
  regenerate(
    previousTokenHash: string,
    authenticatedSession: Session,
  ): Promise<Session>;
  /** Limpieza oportunista de sesiones anónimas anteriores al corte. */
  deleteAnonymousOlderThan(cutoff: Date): Promise<number>;
}
