import type { Pool } from "pg";

import { User } from "../../domain/aggregates/user.js";
import { EmailAlreadyRegisteredError } from "../../domain/errors/registration-errors.js";
import type { UserRepository } from "../../domain/ports/user-repository.js";

interface UserRow {
  id: string;
  email: string;
  password_hash: string;
  user_type: string;
  status: string;
  confirmation_token_hash: string;
  confirmation_token_used_at: Date | string | null;
  created_at: Date | string;
  updated_at: Date | string;
}

const toDate = (value: Date | string): Date =>
  value instanceof Date ? value : new Date(value);

const mapRow = (row: UserRow): User =>
  User.reconstitute({
    id: row.id,
    email: row.email,
    passwordHash: row.password_hash,
    userType: row.user_type as User["userType"],
    status: row.status as User["status"],
    confirmationTokenHash: row.confirmation_token_hash,
    confirmationTokenUsedAt:
      row.confirmation_token_used_at === null
        ? null
        : toDate(row.confirmation_token_used_at),
    createdAt: toDate(row.created_at),
    updatedAt: toDate(row.updated_at),
  });

const USER_COLUMNS =
  "id, email, password_hash, user_type, status, confirmation_token_hash, confirmation_token_used_at, created_at, updated_at";

const isUniqueEmailViolation = (error: unknown): boolean =>
  typeof error === "object" &&
  error !== null &&
  "code" in error &&
  (error as { code?: unknown }).code === "23505" &&
  "constraint" in error &&
  (error as { constraint?: unknown }).constraint === "users_email_key";

/** Repositorio PostgreSQL del agregado `User` con SQL parametrizado. */
export class PgUserRepository implements UserRepository {
  private readonly pool: Pool;

  constructor(pool: Pool) {
    this.pool = pool;
  }

  async findByEmail(email: string): Promise<User | null> {
    const result = await this.pool.query<UserRow>(
      `SELECT ${USER_COLUMNS} FROM users WHERE email = $1`,
      [email],
    );
    const row = result.rows[0];
    return row === undefined ? null : mapRow(row);
  }

  async findById(id: string): Promise<User | null> {
    const result = await this.pool.query<UserRow>(
      `SELECT ${USER_COLUMNS} FROM users WHERE id = $1`,
      [id],
    );
    const row = result.rows[0];
    return row === undefined ? null : mapRow(row);
  }

  async findByConfirmationTokenHash(tokenHash: string): Promise<User | null> {
    const result = await this.pool.query<UserRow>(
      `SELECT ${USER_COLUMNS} FROM users WHERE confirmation_token_hash = $1`,
      [tokenHash],
    );
    const row = result.rows[0];
    return row === undefined ? null : mapRow(row);
  }

  async save(user: User): Promise<User> {
    try {
      const result = await this.pool.query<UserRow>(
        `INSERT INTO users (email, password_hash, user_type, status, confirmation_token_hash, confirmation_token_used_at, created_at, updated_at)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
         RETURNING ${USER_COLUMNS}`,
        [
          user.email,
          user.passwordHash,
          user.userType,
          user.status,
          user.confirmationTokenHash,
          user.confirmationTokenUsedAt,
          user.createdAt,
          user.updatedAt,
        ],
      );
      const row = result.rows[0];
      if (row === undefined) {
        throw new Error("No se devolvió el usuario creado");
      }
      return mapRow(row);
    } catch (error) {
      if (isUniqueEmailViolation(error)) {
        throw new EmailAlreadyRegisteredError();
      }
      throw error;
    }
  }

  async deletePendingById(id: string): Promise<boolean> {
    const result = await this.pool.query(
      "DELETE FROM users WHERE id = $1 AND status = 'pending' AND confirmation_token_used_at IS NULL",
      [id],
    );
    return (result.rowCount ?? 0) === 1;
  }

  async confirmById(id: string, confirmedAt: Date): Promise<boolean> {
    const result = await this.pool.query(
      `UPDATE users
       SET status = 'active', confirmation_token_used_at = $2, updated_at = $2
       WHERE id = $1 AND status = 'pending' AND confirmation_token_used_at IS NULL`,
      [id, confirmedAt],
    );
    return (result.rowCount ?? 0) === 1;
  }
}
