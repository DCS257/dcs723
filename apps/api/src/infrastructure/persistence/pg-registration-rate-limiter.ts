import type { Pool, PoolClient } from "pg";

import type { Clock } from "../../application/ports/clock.js";
import type {
  RateLimitConsumeInput,
  RegistrationRateLimiter,
} from "../../application/ports/registration-rate-limiter.js";
import { RateLimitExceededError } from "../../application/errors/registration-errors.js";

export const RATE_LIMIT_WINDOW_MS = 15 * 60 * 1000;
export const RATE_LIMIT_MAX_ATTEMPTS = 5;
export const ATTEMPTS_RETENTION_MS = 24 * 60 * 60 * 1000;

interface CountRow {
  ip_count: number;
  ip_oldest: Date | string | null;
  email_count: number;
  email_oldest: Date | string | null;
}

const toDate = (value: Date | string | null): Date | null =>
  value === null
    ? null
    : value instanceof Date
      ? value
      : new Date(value);

export interface PgRegistrationRateLimiterOptions {
  pool: Pool;
  clock: Clock;
}

/**
 * Ventana deslizante de 15 minutos en `registration_attempts` con límite de 5
 * intentos por IP y por correo (ADR-0011). Comprobación e inserción atómicas
 * por transacción y `pg_advisory_xact_lock`.
 */
export class PgRegistrationRateLimiter implements RegistrationRateLimiter {
  private readonly pool: Pool;
  private readonly clock: Clock;

  constructor(options: PgRegistrationRateLimiterOptions) {
    this.pool = options.pool;
    this.clock = options.clock;
  }

  async consume(input: RateLimitConsumeInput): Promise<void> {
    const now = this.clock.now();
    const windowStart = new Date(now.getTime() - RATE_LIMIT_WINDOW_MS);
    const client = await this.pool.connect();

    try {
      await client.query("BEGIN");

      await client.query(
        `SELECT pg_advisory_xact_lock(1, hashtext($1::text)),
                pg_advisory_xact_lock(2, hashtext(COALESCE($2::text, $1::text)))`,
        [input.ipAddress, input.email],
      );

      const counts = await client.query<CountRow>(
        `WITH ip_attempts AS (
           SELECT COUNT(*)::int AS count, MIN(created_at) AS oldest
           FROM registration_attempts
           WHERE ip_address = $1::inet AND created_at > $3::timestamptz
         ), email_attempts AS (
           SELECT COUNT(*)::int AS count, MIN(created_at) AS oldest
           FROM registration_attempts
           WHERE email = $2::text AND created_at > $3::timestamptz
         )
         SELECT ip_attempts.count AS ip_count,
                ip_attempts.oldest AS ip_oldest,
                email_attempts.count AS email_count,
                email_attempts.oldest AS email_oldest
         FROM ip_attempts, email_attempts`,
        [input.ipAddress, input.email, windowStart],
      );

      const row = counts.rows[0];
      if (row === undefined) {
        throw new Error("No se pudo consultar la ventana de intentos");
      }

      const ipExceeded = row.ip_count >= RATE_LIMIT_MAX_ATTEMPTS;
      const emailExceeded =
        input.email !== null && row.email_count >= RATE_LIMIT_MAX_ATTEMPTS;

      if (ipExceeded || emailExceeded) {
        throw new RateLimitExceededError(
          this.calculateRetryAfterSeconds(
            now,
            ipExceeded,
            toDate(row.ip_oldest),
            emailExceeded,
            toDate(row.email_oldest),
          ),
        );
      }

      await client.query(
        `INSERT INTO registration_attempts (ip_address, email, created_at)
         VALUES ($1::inet, $2::text, $3::timestamptz)`,
        [input.ipAddress, input.email, now],
      );

      await client.query(
        "DELETE FROM registration_attempts WHERE created_at < $1::timestamptz",
        [new Date(now.getTime() - ATTEMPTS_RETENTION_MS)],
      );

      await client.query("COMMIT");
    } catch (error) {
      await this.rollbackQuietly(client);
      throw error;
    } finally {
      client.release();
    }
  }

  /** Elimina intentos anteriores a la retención indicada (limpieza operativa). */
  async purgeOlderThan(cutoff: Date): Promise<number> {
    const result = await this.pool.query(
      "DELETE FROM registration_attempts WHERE created_at < $1::timestamptz",
      [cutoff],
    );
    return result.rowCount ?? 0;
  }

  private calculateRetryAfterSeconds(
    now: Date,
    ipExceeded: boolean,
    ipOldest: Date | null,
    emailExceeded: boolean,
    emailOldest: Date | null,
  ): number {
    const retryAt = (oldest: Date | null): number =>
      oldest === null
        ? now.getTime() + RATE_LIMIT_WINDOW_MS
        : oldest.getTime() + RATE_LIMIT_WINDOW_MS;

    const candidates: number[] = [];
    if (ipExceeded) {
      candidates.push(retryAt(ipOldest));
    }
    if (emailExceeded) {
      candidates.push(retryAt(emailOldest));
    }
    const waitUntil = Math.max(...candidates);
    return Math.max(0, Math.ceil((waitUntil - now.getTime()) / 1000));
  }

  private async rollbackQuietly(client: PoolClient): Promise<void> {
    try {
      await client.query("ROLLBACK");
    } catch {
      // La conexión se libera igualmente; no se oculta el error original.
    }
  }
}
