import type { Pool, PoolClient } from "pg";

import { Session } from "../../domain/aggregates/session.js";
import type { SessionRepository } from "../../domain/ports/session-repository.js";

interface SessionRow {
  id: string;
  token_hash: string;
  user_id: string | null;
  authenticated_at: Date | string | null;
  csrf_token: string;
  created_at: Date | string;
}

const SESSION_COLUMNS =
  "id, token_hash, user_id, authenticated_at, csrf_token, created_at";

const toDate = (value: Date | string): Date =>
  value instanceof Date ? value : new Date(value);

const mapRow = (row: SessionRow): Session =>
  Session.reconstitute({
    id: row.id,
    tokenHash: row.token_hash,
    userId: row.user_id,
    authenticatedAt:
      row.authenticated_at === null ? null : toDate(row.authenticated_at),
    csrfToken: row.csrf_token,
    createdAt: toDate(row.created_at),
  });

/** Repositorio PostgreSQL del agregado `Session` con SQL parametrizado. */
export class PgSessionRepository implements SessionRepository {
  private readonly pool: Pool;

  constructor(pool: Pool) {
    this.pool = pool;
  }

  async create(session: Session): Promise<Session> {
    const result = await this.pool.query<SessionRow>(
      `INSERT INTO sessions (token_hash, user_id, authenticated_at, csrf_token, created_at)
       VALUES ($1, $2, $3, $4, $5)
       RETURNING ${SESSION_COLUMNS}`,
      [
        session.tokenHash,
        session.userId,
        session.authenticatedAt,
        session.csrfToken,
        session.createdAt,
      ],
    );
    const row = result.rows[0];
    if (row === undefined) {
      throw new Error("No se devolvió la sesión creada");
    }
    return mapRow(row);
  }

  async findByTokenHash(tokenHash: string): Promise<Session | null> {
    const result = await this.pool.query<SessionRow>(
      `SELECT ${SESSION_COLUMNS} FROM sessions WHERE token_hash = $1`,
      [tokenHash],
    );
    const row = result.rows[0];
    return row === undefined ? null : mapRow(row);
  }

  async deleteByTokenHash(tokenHash: string): Promise<boolean> {
    const result = await this.pool.query(
      "DELETE FROM sessions WHERE token_hash = $1",
      [tokenHash],
    );
    return (result.rowCount ?? 0) === 1;
  }

  async deleteById(id: string): Promise<boolean> {
    const result = await this.pool.query("DELETE FROM sessions WHERE id = $1", [
      id,
    ]);
    return (result.rowCount ?? 0) === 1;
  }

  async regenerate(
    previousTokenHash: string,
    authenticatedSession: Session,
  ): Promise<Session> {
    if (!authenticatedSession.isAuthenticated) {
      throw new Error("La sesión regenerada debe estar autenticada");
    }

    const client = await this.pool.connect();
    try {
      await client.query("BEGIN");
      await client.query("DELETE FROM sessions WHERE token_hash = $1", [
        previousTokenHash,
      ]);
      const result = await client.query<SessionRow>(
        `INSERT INTO sessions (token_hash, user_id, authenticated_at, csrf_token, created_at)
         VALUES ($1, $2, $3, $4, $5)
         RETURNING ${SESSION_COLUMNS}`,
        [
          authenticatedSession.tokenHash,
          authenticatedSession.userId,
          authenticatedSession.authenticatedAt,
          authenticatedSession.csrfToken,
          authenticatedSession.createdAt,
        ],
      );
      const row = result.rows[0];
      if (row === undefined) {
        throw new Error("No se devolvió la sesión autenticada creada");
      }
      await client.query("COMMIT");
      return mapRow(row);
    } catch (error) {
      await this.rollbackQuietly(client);
      throw error;
    } finally {
      client.release();
    }
  }

  async deleteAnonymousOlderThan(cutoff: Date): Promise<number> {
    const result = await this.pool.query(
      "DELETE FROM sessions WHERE user_id IS NULL AND created_at < $1",
      [cutoff],
    );
    return result.rowCount ?? 0;
  }

  private async rollbackQuietly(client: PoolClient): Promise<void> {
    try {
      await client.query("ROLLBACK");
    } catch {
      // La conexión se libera igualmente; no se oculta el error original.
    }
  }
}
