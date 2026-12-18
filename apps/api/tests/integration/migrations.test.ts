import { Pool } from "pg";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import {
  MIGRATE_TEST_DATABASE_URL,
  resetSchema,
  runMigrations,
} from "./support/integration-database.js";

const listTables = async (pool: Pool): Promise<string[]> => {
  const result = await pool.query<{ table_name: string }>(
    `SELECT table_name
       FROM information_schema.tables
      WHERE table_schema = 'public' AND table_type = 'BASE TABLE'
      ORDER BY table_name`,
  );
  return result.rows.map((row) => row.table_name);
};

const expectDatabaseError = async (
  query: Promise<unknown>,
  code: string,
  constraint?: string,
): Promise<void> => {
  let caught: unknown;
  try {
    await query;
  } catch (error) {
    caught = error;
  }
  expect(caught).toMatchObject({
    code,
    ...(constraint === undefined ? {} : { constraint }),
  });
};

const validUserRow = (overrides: Record<string, unknown> = {}) => ({
  email: "usuario@example.com",
  password_hash: "$scrypt$N=32768,r=8,p=3$sal$hash",
  user_type: "trader",
  status: "pending",
  confirmation_token_hash: "a".repeat(64),
  confirmation_token_used_at: null,
  ...overrides,
});

const insertUser = async (
  pool: Pool,
  overrides: Record<string, unknown> = {},
): Promise<void> => {
  const row = validUserRow(overrides);
  await pool.query(
    `INSERT INTO users
       (email, password_hash, user_type, status, confirmation_token_hash, confirmation_token_used_at)
     VALUES ($1, $2, $3, $4, $5, $6)`,
    [
      row.email,
      row.password_hash,
      row.user_type,
      row.status,
      row.confirmation_token_hash,
      row.confirmation_token_used_at,
    ],
  );
};

describe("migraciones de SPEC-001 contra PostgreSQL real (TASK-002, TASK-003)", () => {
  const pool = new Pool({ connectionString: MIGRATE_TEST_DATABASE_URL });

  beforeAll(async () => {
    await resetSchema(MIGRATE_TEST_DATABASE_URL);
  });

  afterAll(async () => {
    await pool.end();
  });

  it(
    "aplica y revierte las dos migraciones tres veces seguidas",
    async () => {
      await resetSchema(MIGRATE_TEST_DATABASE_URL);
      for (let cycle = 0; cycle < 3; cycle += 1) {
        runMigrations(MIGRATE_TEST_DATABASE_URL, "up");
        let tables = await listTables(pool);
        expect(tables).toEqual(
          expect.arrayContaining(["users", "registration_attempts"]),
        );

        runMigrations(MIGRATE_TEST_DATABASE_URL, "down");
        tables = await listTables(pool);
        expect(tables).not.toContain("registration_attempts");
        expect(tables).toContain("users");

        runMigrations(MIGRATE_TEST_DATABASE_URL, "down");
        tables = await listTables(pool);
        expect(tables).not.toContain("users");
        expect(tables).not.toContain("registration_attempts");
      }
    },
    60_000,
  );

  it("crea columnas, restricciones e índices conforme a ADR-0010/0011", async () => {
    await resetSchema(MIGRATE_TEST_DATABASE_URL);
    runMigrations(MIGRATE_TEST_DATABASE_URL, "up");

    const columns = await pool.query<{
      column_name: string;
      data_type: string;
      is_nullable: string;
      column_default: string | null;
    }>(
      `SELECT column_name, data_type, is_nullable, column_default
         FROM information_schema.columns
        WHERE table_schema = 'public' AND table_name = 'users'
        ORDER BY ordinal_position`,
    );
    const byName = new Map(columns.rows.map((row) => [row.column_name, row]));
    expect(byName.get("id")).toMatchObject({
      data_type: "uuid",
      is_nullable: "NO",
    });
    expect(byName.get("id")?.column_default).toContain("gen_random_uuid()");
    expect(byName.get("email")).toMatchObject({
      data_type: "text",
      is_nullable: "NO",
    });
    expect(byName.get("password_hash")).toMatchObject({
      data_type: "text",
      is_nullable: "NO",
    });
    expect(byName.get("user_type")).toMatchObject({
      data_type: "text",
      is_nullable: "NO",
    });
    expect(byName.get("user_type")?.column_default).toContain("trader");
    expect(byName.get("status")).toMatchObject({
      data_type: "text",
      is_nullable: "NO",
    });
    expect(byName.get("status")?.column_default).toContain("pending");
    expect(byName.get("confirmation_token_hash")).toMatchObject({
      data_type: "text",
    });
    expect(byName.get("confirmation_token_used_at")).toMatchObject({
      data_type: "timestamp with time zone",
      is_nullable: "YES",
    });
    expect(byName.get("created_at")?.is_nullable).toBe("NO");
    expect(byName.get("updated_at")?.is_nullable).toBe("NO");

    const constraints = await pool.query<{
      conname: string;
      contype: string;
      definition: string;
    }>(
      `SELECT conname, contype::text AS contype, pg_get_constraintdef(oid) AS definition
         FROM pg_constraint
        WHERE conrelid = 'users'::regclass
        ORDER BY conname`,
    );
    const constraintsByName = new Map(
      constraints.rows.map((row) => [row.conname, row]),
    );
    expect(constraintsByName.get("users_pkey")?.contype).toBe("p");
    expect(constraintsByName.get("users_email_key")?.contype).toBe("u");
    expect(
      constraintsByName.get("users_confirmation_token_hash_key")?.contype,
    ).toBe("u");
    expect(
      constraintsByName.get("users_user_type_check")?.definition,
    ).toContain("user_type");
    expect(constraintsByName.get("users_status_check")?.definition).toContain(
      "status",
    );
    expect(
      constraintsByName.get("users_confirmation_token_consistency_check")
        ?.definition,
    ).toContain("confirmation_token_used_at");

    const indexes = await pool.query<{
      indexname: string;
      indexdef: string;
    }>(
      `SELECT indexname, indexdef
         FROM pg_indexes
        WHERE schemaname = 'public' AND tablename = 'registration_attempts'
        ORDER BY indexname`,
    );
    const indexByName = new Map(
      indexes.rows.map((row) => [row.indexname, row.indexdef]),
    );
    expect(
      indexByName.get("idx_registration_attempts_ip_address_created_at"),
    ).toContain("(ip_address, created_at)");
    expect(
      indexByName.get("idx_registration_attempts_email_created_at_partial"),
    ).toContain("(email, created_at)");
    expect(
      indexByName.get("idx_registration_attempts_email_created_at_partial"),
    ).toContain("WHERE (email IS NOT NULL)");
  }, 30_000);

  it("ejerce las restricciones de users con filas reales", async () => {
    await resetSchema(MIGRATE_TEST_DATABASE_URL);
    runMigrations(MIGRATE_TEST_DATABASE_URL, "up");
    await pool.query("TRUNCATE TABLE users, registration_attempts");

    // Unicidad literal del correo, sensible a mayúsculas.
    await insertUser(pool, {
      email: "case@example.com",
      confirmation_token_hash: "1".repeat(64),
    });
    await insertUser(pool, {
      email: "Case@example.com",
      confirmation_token_hash: "2".repeat(64),
    });
    await expectDatabaseError(
      insertUser(pool, {
        email: "case@example.com",
        confirmation_token_hash: "3".repeat(64),
      }),
      "23505",
      "users_email_key",
    );

    // Unicidad del hash de token.
    await expectDatabaseError(
      insertUser(pool, {
        email: "otro@example.com",
        confirmation_token_hash: "1".repeat(64),
      }),
      "23505",
      "users_confirmation_token_hash_key",
    );

    // NOT NULL.
    await expectDatabaseError(
      insertUser(pool, {
        email: "sin-pass@example.com",
        password_hash: null,
        confirmation_token_hash: "4".repeat(64),
      }),
      "23502",
    );

    // CHECK de user_type.
    await expectDatabaseError(
      insertUser(pool, {
        email: "tipo@example.com",
        user_type: "admin",
        confirmation_token_hash: "5".repeat(64),
      }),
      "23514",
      "users_user_type_check",
    );

    // CHECK de status (el valor inválido también incumple la coherencia
    // status/token/used_at; PostgreSQL reporta la restricción que evalúa antes).
    await expectDatabaseError(
      insertUser(pool, {
        email: "estado@example.com",
        status: "disabled",
        confirmation_token_hash: "6".repeat(64),
      }),
      "23514",
    );

    // Coherencia status/token/used_at.
    await expectDatabaseError(
      insertUser(pool, {
        email: "pendiente-usado@example.com",
        status: "pending",
        confirmation_token_hash: "7".repeat(64),
        confirmation_token_used_at: new Date("2026-12-17T10:00:00.000Z"),
      }),
      "23514",
      "users_confirmation_token_consistency_check",
    );
    await expectDatabaseError(
      insertUser(pool, {
        email: "activo-sin-usar@example.com",
        status: "active",
        confirmation_token_hash: "8".repeat(64),
        confirmation_token_used_at: null,
      }),
      "23514",
      "users_confirmation_token_consistency_check",
    );

    // Una cuenta activa coherente sí se admite.
    await insertUser(pool, {
      email: "activo@example.com",
      status: "active",
      confirmation_token_hash: "9".repeat(64),
      confirmation_token_used_at: new Date("2026-12-17T10:00:00.000Z"),
    });

    // registration_attempts admite email NULL y rechaza inet inválido.
    await pool.query(
      "INSERT INTO registration_attempts (ip_address, email) VALUES ($1::inet, NULL)",
      ["192.0.2.10"],
    );
    await expectDatabaseError(
      pool.query(
        "INSERT INTO registration_attempts (ip_address, email) VALUES ($1::inet, $2)",
        ["no-es-ip", "x@example.com"],
      ),
      "22P02",
    );
  }, 30_000);
});
