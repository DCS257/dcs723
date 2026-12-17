import type { Pool, PoolClient } from "pg";
import { describe, expect, it, vi } from "vitest";

import { RateLimitExceededError } from "../../../src/application/errors/registration-errors.js";
import {
  ATTEMPTS_RETENTION_MS,
  PgRegistrationRateLimiter,
  RATE_LIMIT_WINDOW_MS,
} from "../../../src/infrastructure/persistence/pg-registration-rate-limiter.js";

const NOW = new Date("2026-12-17T10:00:00.000Z");

interface QueryCall {
  sql: string;
  params?: unknown[];
}

const createHarness = (counts: {
  ip_count: number;
  ip_oldest?: Date | null;
  email_count: number;
  email_oldest?: Date | null;
}) => {
  const calls: QueryCall[] = [];
  const clientQuery = vi.fn(async (sql: string, params?: unknown[]) => {
    calls.push({ sql, params });
    if (sql.includes("WITH ip_attempts")) {
      return {
        rows: [
          {
            ip_count: counts.ip_count,
            ip_oldest: counts.ip_oldest ?? null,
            email_count: counts.email_count,
            email_oldest: counts.email_oldest ?? null,
          },
        ],
        rowCount: 1,
      };
    }
    return { rows: [], rowCount: 0 };
  });
  const release = vi.fn();
  const client = { query: clientQuery, release } as unknown as PoolClient;
  const connect = vi.fn(async () => client);
  const poolQuery = vi.fn(async () => ({ rows: [], rowCount: 2 }));
  const pool = {
    connect,
    query: poolQuery,
  } as unknown as Pool;
  const limiter = new PgRegistrationRateLimiter({
    pool,
    clock: { now: () => NOW },
  });
  return { limiter, calls, release, connect, poolQuery };
};

describe("PgRegistrationRateLimiter", () => {
  it("consume un intento e inserta en la ventana con transacción, locks y limpieza", async () => {
    const harness = createHarness({ ip_count: 0, email_count: 0 });

    await harness.limiter.consume({
      ipAddress: "192.0.2.10",
      email: "Usuario@Example.com",
    });

    expect(harness.calls[0]?.sql).toBe("BEGIN");
    const lock = harness.calls.find((call) =>
      call.sql.includes("pg_advisory_xact_lock"),
    );
    expect(lock?.params).toEqual(["192.0.2.10", "Usuario@Example.com"]);

    const counts = harness.calls.find((call) =>
      call.sql.includes("WITH ip_attempts"),
    );
    expect(counts?.params).toEqual([
      "192.0.2.10",
      "Usuario@Example.com",
      new Date(NOW.getTime() - RATE_LIMIT_WINDOW_MS),
    ]);

    const insert = harness.calls.find((call) =>
      call.sql.includes("INSERT INTO registration_attempts"),
    );
    expect(insert?.params).toEqual([
      "192.0.2.10",
      "Usuario@Example.com",
      NOW,
    ]);

    const cleanup = harness.calls.find((call) =>
      call.sql.includes("DELETE FROM registration_attempts"),
    );
    expect(cleanup?.params).toEqual([
      new Date(NOW.getTime() - ATTEMPTS_RETENTION_MS),
    ]);

    expect(harness.calls.at(-1)?.sql).toBe("COMMIT");
    expect(harness.release).toHaveBeenCalledTimes(1);
  });

  it("rechaza el sexto intento por IP con Retry-After calculado y sin insertar", async () => {
    const oldest = new Date(NOW.getTime() - 10 * 60 * 1000);
    const harness = createHarness({
      ip_count: 5,
      ip_oldest: oldest,
      email_count: 0,
    });

    await expect(
      harness.limiter.consume({
        ipAddress: "192.0.2.10",
        email: "nuevo@example.com",
      }),
    ).rejects.toMatchObject({ retryAfterSeconds: 300 });
    expect(
      harness.calls.some((call) =>
        call.sql.includes("INSERT INTO registration_attempts"),
      ),
    ).toBe(false);
    expect(harness.calls.some((call) => call.sql === "ROLLBACK")).toBe(true);
    expect(harness.release).toHaveBeenCalledTimes(1);
  });

  it("rechaza por correo aunque la IP esté libre y usa el más antiguo de cada dimensión", async () => {
    const ipOldest = new Date(NOW.getTime() - 10 * 60 * 1000);
    const emailOldest = new Date(NOW.getTime() - 5 * 60 * 1000);
    const harness = createHarness({
      ip_count: 5,
      ip_oldest: ipOldest,
      email_count: 5,
      email_oldest: emailOldest,
    });

    const error = await harness.limiter
      .consume({ ipAddress: "192.0.2.11", email: "usuario@example.com" })
      .catch((caught: unknown) => caught);

    expect(error).toBeInstanceOf(RateLimitExceededError);
    expect((error as RateLimitExceededError).retryAfterSeconds).toBe(600);
  });

  it("permite correos distintos y trata email null sin normalizar", async () => {
    const harness = createHarness({ ip_count: 0, email_count: 0 });

    await harness.limiter.consume({
      ipAddress: "192.0.2.12",
      email: null,
    });

    const insert = harness.calls.find((call) =>
      call.sql.includes("INSERT INTO registration_attempts"),
    );
    expect(insert?.params).toEqual(["192.0.2.12", null, NOW]);
  });

  it("purga intentos antiguos por retención", async () => {
    const harness = createHarness({ ip_count: 0, email_count: 0 });
    const cutoff = new Date(NOW.getTime() - ATTEMPTS_RETENTION_MS);

    await expect(harness.limiter.purgeOlderThan(cutoff)).resolves.toBe(2);
    expect(harness.poolQuery).toHaveBeenCalledWith(
      expect.stringContaining("DELETE FROM registration_attempts"),
      [cutoff],
    );
  });
});
