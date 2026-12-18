import type { Pool, PoolClient } from "pg";
import { describe, expect, it, vi } from "vitest";

import { Session } from "../../../src/domain/aggregates/session.js";
import { PgSessionRepository } from "../../../src/infrastructure/persistence/pg-session-repository.js";

const NOW = new Date("2026-12-18T10:00:00.000Z");
const HASH = "a".repeat(64);
const NEW_HASH = "b".repeat(64);
const CSRF = "C".repeat(43);
const NEW_CSRF = "D".repeat(43);

const row = (overrides: Record<string, unknown> = {}) => ({
  id: "session-id-1",
  token_hash: HASH,
  user_id: null,
  authenticated_at: null,
  csrf_token: CSRF,
  created_at: NOW,
  ...overrides,
});

const createPool = () => {
  const clientQuery = vi.fn();
  clientQuery.mockResolvedValue({ rows: [], rowCount: 0 });
  const release = vi.fn();
  const client = { query: clientQuery, release } as unknown as PoolClient;
  const connect = vi.fn(async () => client);
  const query = vi.fn();
  query.mockResolvedValue({ rows: [], rowCount: 0 });
  const pool = { query, connect } as unknown as Pool;
  return { pool, query, clientQuery, connect, release };
};

const anonymous = (): Session =>
  Session.createAnonymous({ tokenHash: HASH, csrfToken: CSRF, now: NOW });

const authenticated = (): Session =>
  Session.createAuthenticated({
    tokenHash: NEW_HASH,
    csrfToken: NEW_CSRF,
    userId: "user-1",
    now: NOW,
  });

describe("PgSessionRepository (TASK-008)", () => {
  it("busca por token_hash literal con SQL parametrizado y reconstituye la sesión", async () => {
    const { pool, query } = createPool();
    query.mockResolvedValue({ rows: [row()], rowCount: 1 });
    const repository = new PgSessionRepository(pool);

    const session = await repository.findByTokenHash(HASH);

    expect(session?.tokenHash).toBe(HASH);
    expect(session?.csrfToken).toBe(CSRF);
    expect(session?.isAnonymous).toBe(true);
    const [sql, params] = query.mock.calls[0] as [string, unknown[]];
    expect(sql).toContain("FROM sessions WHERE token_hash = $1");
    expect(params).toEqual([HASH]);
  });

  it("reconstituye una sesión autenticada", async () => {
    const { pool, query } = createPool();
    query.mockResolvedValue({
      rows: [row({ user_id: "user-1", authenticated_at: NOW })],
      rowCount: 1,
    });
    const repository = new PgSessionRepository(pool);

    const session = await repository.findByTokenHash(HASH);

    expect(session?.isAuthenticated).toBe(true);
    expect(session?.userId).toBe("user-1");
    expect(session?.authenticatedAt).toEqual(NOW);
  });

  it("crea una sesión con parámetros y devuelve la fila con id", async () => {
    const { pool, query } = createPool();
    query.mockResolvedValue({ rows: [row()], rowCount: 1 });
    const repository = new PgSessionRepository(pool);

    const created = await repository.create(anonymous());

    expect(created.id).toBe("session-id-1");
    const [sql, params] = query.mock.calls[0] as [string, unknown[]];
    expect(sql).toContain("INSERT INTO sessions");
    expect(sql).toContain("$1, $2, $3, $4, $5");
    expect(params).toEqual([HASH, null, null, CSRF, NOW]);
  });

  it("borra por token_hash o por id según el resultado", async () => {
    const { pool, query } = createPool();
    query.mockResolvedValueOnce({ rows: [], rowCount: 1 });
    query.mockResolvedValueOnce({ rows: [], rowCount: 0 });
    const repository = new PgSessionRepository(pool);

    await expect(repository.deleteByTokenHash(HASH)).resolves.toBe(true);
    await expect(repository.deleteById("session-id-1")).resolves.toBe(false);
    expect(query.mock.calls[0]?.[0]).toContain(
      "DELETE FROM sessions WHERE token_hash = $1",
    );
    expect(query.mock.calls[1]?.[0]).toContain(
      "DELETE FROM sessions WHERE id = $1",
    );
  });

  it("regenera en una transacción: borra la anónima e inserta la autenticada", async () => {
    const { pool, clientQuery, connect, release } = createPool();
    clientQuery.mockReset();
    clientQuery.mockImplementation(async (sql: string) => {
      if (sql.includes("INSERT INTO sessions")) {
        return {
          rows: [
            row({
              id: "session-id-2",
              token_hash: NEW_HASH,
              user_id: "user-1",
              authenticated_at: NOW,
              csrf_token: NEW_CSRF,
            }),
          ],
          rowCount: 1,
        };
      }
      return { rows: [], rowCount: 1 };
    });
    const repository = new PgSessionRepository(pool);

    const regenerated = await repository.regenerate(HASH, authenticated());

    expect(regenerated.id).toBe("session-id-2");
    expect(connect).toHaveBeenCalledTimes(1);
    const statements = clientQuery.mock.calls.map(
      (call) => (call as unknown[])[0] as string,
    );
    expect(statements[0]).toBe("BEGIN");
    expect(statements[1]).toContain("DELETE FROM sessions WHERE token_hash = $1");
    expect(statements[2]).toContain("INSERT INTO sessions");
    expect(statements[3]).toBe("COMMIT");
    expect(release).toHaveBeenCalledTimes(1);
    const deleteCall = clientQuery.mock.calls[1] as unknown[];
    expect(deleteCall[1]).toEqual([HASH]);
    const insertCall = clientQuery.mock.calls[2] as unknown[];
    expect(insertCall[1]).toEqual([NEW_HASH, "user-1", NOW, NEW_CSRF, NOW]);
  });

  it("hace rollback y libera la conexión si falla la regeneración", async () => {
    const { pool, clientQuery, release } = createPool();
    clientQuery.mockReset();
    clientQuery.mockImplementation(async (sql: string) => {
      if (sql.includes("INSERT INTO sessions")) {
        throw new Error("fallo de inserción");
      }
      return { rows: [], rowCount: 1 };
    });
    const repository = new PgSessionRepository(pool);

    await expect(
      repository.regenerate(HASH, authenticated()),
    ).rejects.toThrow("fallo de inserción");
    const statements = clientQuery.mock.calls.map(
      (call) => (call as unknown[])[0] as string,
    );
    expect(statements).toContain("ROLLBACK");
    expect(statements).not.toContain("COMMIT");
    expect(release).toHaveBeenCalledTimes(1);
  });

  it("limpia solo sesiones anónimas anteriores al corte", async () => {
    const { pool, query } = createPool();
    query.mockResolvedValue({ rows: [], rowCount: 3 });
    const repository = new PgSessionRepository(pool);
    const cutoff = new Date(NOW.getTime() - 24 * 60 * 60 * 1000);

    const removed = await repository.deleteAnonymousOlderThan(cutoff);

    expect(removed).toBe(3);
    const [sql, params] = query.mock.calls[0] as [string, unknown[]];
    expect(sql).toContain("user_id IS NULL");
    expect(sql).toContain("created_at < $1");
    expect(params).toEqual([cutoff]);
  });
});
