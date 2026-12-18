import type { Pool, PoolClient } from "pg";
import { describe, expect, it, vi } from "vitest";

import {
  LOGIN_ATTEMPTS_RETENTION_MS,
  LOGIN_RATE_LIMIT_WINDOW_MS,
  PgLoginRateLimiter,
} from "../../../src/infrastructure/persistence/pg-login-rate-limiter.js";

const NOW = new Date("2026-12-18T10:00:00.000Z");

interface QueryCall {
  sql: string;
  params?: unknown[];
}

const createCheckHarness = (counts: {
  ip_count: number;
  ip_oldest?: Date | null;
  email_count: number;
  email_oldest?: Date | null;
}) => {
  const calls: QueryCall[] = [];
  const query = vi.fn(async (sql: string, params?: unknown[]) => {
    calls.push({ sql, params });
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
  });
  const pool = { query } as unknown as Pool;
  const limiter = new PgLoginRateLimiter({
    pool,
    clock: { now: () => NOW },
  });
  return { limiter, calls, query };
};

const createRecordHarness = () => {
  const calls: QueryCall[] = [];
  const clientQuery = vi.fn();
  clientQuery.mockImplementation(async (sql: string, params?: unknown[]) => {
    calls.push({ sql, params });
    return { rows: [], rowCount: 1 };
  });
  const release = vi.fn();
  const client = { query: clientQuery, release } as unknown as PoolClient;
  const connect = vi.fn(async () => client);
  const poolQuery = vi.fn();
  poolQuery.mockResolvedValue({ rows: [], rowCount: 0 });
  const pool = { connect, query: poolQuery } as unknown as Pool;
  const limiter = new PgLoginRateLimiter({
    pool,
    clock: { now: () => NOW },
  });
  return { limiter, calls, clientQuery, release, poolQuery };
};

describe("PgLoginRateLimiter (TASK-009)", () => {
  it("consulta la ventana por IP y correo con parámetros y no limita por debajo de 5", async () => {
    const harness = createCheckHarness({ ip_count: 4, email_count: 4 });

    const result = await harness.limiter.check({
      ipAddress: "192.0.2.10",
      email: "Usuario@Example.com",
    });

    expect(result).toEqual({
      isLimited: false,
      retryAfterSeconds: 0,
      dimension: null,
    });
    const [sql, params] = [
      harness.calls[0]?.sql ?? "",
      harness.calls[0]?.params ?? [],
    ];
    expect(sql).toContain("FROM login_attempts");
    expect(sql).toContain("email = $2::text");
    expect(params).toEqual([
      "192.0.2.10",
      "Usuario@Example.com",
      new Date(NOW.getTime() - LOGIN_RATE_LIMIT_WINDOW_MS),
    ]);
  });

  it("limita por IP al alcanzar 5 fallos y calcula Retry-After desde el más antiguo", async () => {
    const oldest = new Date(NOW.getTime() - 5 * 60 * 1000);
    const harness = createCheckHarness({
      ip_count: 5,
      ip_oldest: oldest,
      email_count: 2,
    });

    const result = await harness.limiter.check({
      ipAddress: "192.0.2.10",
      email: "usuario@example.com",
    });

    expect(result).toEqual({
      isLimited: true,
      retryAfterSeconds: 600,
      dimension: "ip",
    });
  });

  it("limita por correo al alcanzar 5 fallos en la ventana", async () => {
    const oldest = new Date(NOW.getTime() - 10 * 60 * 1000);
    const harness = createCheckHarness({
      ip_count: 1,
      email_count: 5,
      email_oldest: oldest,
    });

    const result = await harness.limiter.check({
      ipAddress: "192.0.2.10",
      email: "Usuario@Example.com",
    });

    expect(result).toEqual({
      isLimited: true,
      retryAfterSeconds: 300,
      dimension: "email",
    });
  });

  it("limita si ambas dimensiones superan el límite y toma el mayor retry", async () => {
    const harness = createCheckHarness({
      ip_count: 5,
      ip_oldest: new Date(NOW.getTime() - 2 * 60 * 1000),
      email_count: 5,
      email_oldest: new Date(NOW.getTime() - 10 * 60 * 1000),
    });

    const result = await harness.limiter.check({
      ipAddress: "192.0.2.10",
      email: "Usuario@Example.com",
    });

    expect(result.isLimited).toBe(true);
    expect(result.dimension).toBe("both");
    expect(result.retryAfterSeconds).toBe(780);
  });

  it("un fallo sin correo solo cuenta la dimensión IP", async () => {
    const harness = createCheckHarness({
      ip_count: 5,
      ip_oldest: new Date(NOW.getTime() - 60 * 1000),
      email_count: 99,
    });

    const result = await harness.limiter.check({
      ipAddress: "192.0.2.10",
      email: null,
    });

    expect(result.dimension).toBe("ip");
    expect(harness.calls[0]?.params).toEqual([
      "192.0.2.10",
      null,
      new Date(NOW.getTime() - LOGIN_RATE_LIMIT_WINDOW_MS),
    ]);
  });

  it("registra el fallo en transacción con advisory locks, inserción y limpieza", async () => {
    const harness = createRecordHarness();

    await harness.limiter.recordFailure({
      ipAddress: "192.0.2.10",
      email: "Usuario@Example.com",
    });

    expect(harness.calls[0]?.sql).toBe("BEGIN");
    const lock = harness.calls.find((call) =>
      call.sql.includes("pg_advisory_xact_lock"),
    );
    expect(lock?.params).toEqual(["192.0.2.10", "Usuario@Example.com"]);
    const insert = harness.calls.find((call) =>
      call.sql.includes("INSERT INTO login_attempts"),
    );
    expect(insert?.params).toEqual([
      "192.0.2.10",
      "Usuario@Example.com",
      NOW,
    ]);
    const cleanup = harness.calls.find((call) =>
      call.sql.includes("DELETE FROM login_attempts"),
    );
    expect(cleanup?.params).toEqual([
      new Date(NOW.getTime() - LOGIN_ATTEMPTS_RETENTION_MS),
    ]);
    expect(harness.calls.at(-1)?.sql).toBe("COMMIT");
    expect(harness.release).toHaveBeenCalledTimes(1);
  });

  it("hace rollback y libera si la inserción falla", async () => {
    const harness = createRecordHarness();
    harness.clientQuery.mockReset();
    harness.clientQuery.mockImplementation(async (sql: string) => {
      if (sql.includes("INSERT INTO login_attempts")) {
        throw new Error("db caída");
      }
      harness.calls.push({ sql });
      return { rows: [], rowCount: 0 };
    });

    await expect(
      harness.limiter.recordFailure({
        ipAddress: "192.0.2.10",
        email: null,
      }),
    ).rejects.toThrow("db caída");

    expect(harness.calls.some((call) => call.sql === "ROLLBACK")).toBe(true);
    expect(harness.release).toHaveBeenCalledTimes(1);
  });

  it("purga filas anteriores al corte", async () => {
    const harness = createRecordHarness();
    harness.poolQuery.mockResolvedValue({ rows: [], rowCount: 7 });
    const cutoff = new Date(NOW.getTime() - LOGIN_ATTEMPTS_RETENTION_MS);

    await expect(harness.limiter.purgeOlderThan(cutoff)).resolves.toBe(7);
    expect(harness.poolQuery).toHaveBeenCalledWith(
      "DELETE FROM login_attempts WHERE created_at < $1::timestamptz",
      [cutoff],
    );
  });
});
