import type { Pool } from "pg";
import { describe, expect, it, vi } from "vitest";

import { User } from "../../../src/domain/aggregates/user.js";
import { EmailAlreadyRegisteredError } from "../../../src/domain/errors/registration-errors.js";
import { PgUserRepository } from "../../../src/infrastructure/persistence/pg-user-repository.js";

const HASH = "a".repeat(64);
const NOW = new Date("2026-12-17T10:00:00.000Z");

const row = (overrides: Record<string, unknown> = {}) => ({
  id: "user-id-1",
  email: "Usuario@Example.com",
  password_hash: "$scrypt$N=32768,r=8,p=3$salt$hash",
  user_type: "trader",
  status: "pending",
  confirmation_token_hash: HASH,
  confirmation_token_used_at: null,
  created_at: NOW,
  updated_at: NOW,
  ...overrides,
});

const createPool = () => {
  const query = vi.fn();
  return { pool: { query } as unknown as Pool, query };
};

const pendingUser = (): User =>
  User.reconstitute({
    id: null,
    email: "Usuario@Example.com",
    passwordHash: "$scrypt$N=32768,r=8,p=3$salt$hash",
    userType: "trader",
    status: "pending",
    confirmationTokenHash: HASH,
    confirmationTokenUsedAt: null,
    createdAt: NOW,
    updatedAt: NOW,
  });

describe("PgUserRepository", () => {
  it("busca por correo literal con SQL parametrizado", async () => {
    const { pool, query } = createPool();
    query.mockResolvedValue({ rows: [row()], rowCount: 1 });
    const repository = new PgUserRepository(pool);

    const user = await repository.findByEmail("Usuario@Example.com");

    expect(user?.email).toBe("Usuario@Example.com");
    expect(query).toHaveBeenCalledTimes(1);
    const [sql, params] = query.mock.calls[0] as [string, unknown[]];
    expect(sql).toContain("WHERE email = $1");
    expect(sql).not.toContain("Usuario@Example.com");
    expect(params).toEqual(["Usuario@Example.com"]);
  });

  it("devuelve null si no existe el correo o el hash de token", async () => {
    const { pool, query } = createPool();
    query.mockResolvedValue({ rows: [], rowCount: 0 });
    const repository = new PgUserRepository(pool);

    await expect(repository.findByEmail("x@example.com")).resolves.toBeNull();
    await expect(
      repository.findByConfirmationTokenHash(HASH),
    ).resolves.toBeNull();
  });

  it("guarda el alta en estado pending con parámetros y devuelve el usuario con id", async () => {
    const { pool, query } = createPool();
    query.mockResolvedValue({ rows: [row()], rowCount: 1 });
    const repository = new PgUserRepository(pool);

    const saved = await repository.save(pendingUser());

    expect(saved.id).toBe("user-id-1");
    const [sql, params] = query.mock.calls[0] as [string, unknown[]];
    expect(sql).toContain("INSERT INTO users");
    expect(sql).toContain("$1");
    expect(params[0]).toBe("Usuario@Example.com");
    expect(params[2]).toBe("trader");
    expect(params[3]).toBe("pending");
    expect(params[4]).toBe(HASH);
  });

  it("traduce la violación UNIQUE de users_email_key a EmailAlreadyRegisteredError", async () => {
    const { pool, query } = createPool();
    const error = Object.assign(new Error("duplicate key"), {
      code: "23505",
      constraint: "users_email_key",
    });
    query.mockRejectedValue(error);
    const repository = new PgUserRepository(pool);

    await expect(repository.save(pendingUser())).rejects.toBeInstanceOf(
      EmailAlreadyRegisteredError,
    );
  });

  it("no traduce otras violaciones de base de datos", async () => {
    const { pool, query } = createPool();
    query.mockRejectedValue(
      Object.assign(new Error("otra"), {
        code: "23505",
        constraint: "users_confirmation_token_hash_key",
      }),
    );
    const repository = new PgUserRepository(pool);

    await expect(repository.save(pendingUser())).rejects.not.toBeInstanceOf(
      EmailAlreadyRegisteredError,
    );
  });

  it("la compensación borra solo cuentas pending con token no usado", async () => {
    const { pool, query } = createPool();
    query.mockResolvedValue({ rows: [], rowCount: 1 });
    const repository = new PgUserRepository(pool);

    await expect(repository.deletePendingById("user-id-1")).resolves.toBe(
      true,
    );
    const [sql, params] = query.mock.calls[0] as [string, unknown[]];
    expect(sql).toContain("DELETE FROM users");
    expect(sql).toContain("status = 'pending'");
    expect(sql).toContain("confirmation_token_used_at IS NULL");
    expect(params).toEqual(["user-id-1"]);

    query.mockResolvedValue({ rows: [], rowCount: 0 });
    await expect(repository.deletePendingById("user-id-1")).resolves.toBe(
      false,
    );
  });

  it("confirma de forma condicional y solo devuelve true si esta llamada ganó", async () => {
    const { pool, query } = createPool();
    query.mockResolvedValue({ rows: [], rowCount: 1 });
    const repository = new PgUserRepository(pool);

    await expect(repository.confirmById("user-id-1", NOW)).resolves.toBe(true);
    const [sql, params] = query.mock.calls[0] as [string, unknown[]];
    expect(sql).toContain("UPDATE users");
    expect(sql).toContain("SET status = 'active'");
    expect(sql).toContain("status = 'pending'");
    expect(sql).toContain("confirmation_token_used_at IS NULL");
    expect(params).toEqual(["user-id-1", NOW]);

    query.mockResolvedValue({ rows: [], rowCount: 0 });
    await expect(repository.confirmById("user-id-1", NOW)).resolves.toBe(false);
  });
});
