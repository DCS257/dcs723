/**
 * Tabla `users` del Módulo de Registro (ADR-0010).
 *
 * - `email` es texto literal y sensible a mayúsculas; no se usa `citext` ni
 *   índice sobre `lower(email)` (REQ-002, REQ-003).
 * - Se guarda el hash SHA-256 del token de confirmación, nunca el token claro.
 * - Coherencia estado/token/uso: una cuenta `pending` tiene token sin usar y
 *   una cuenta `active` tiene token (conservado) con `confirmation_token_used_at`
 *   fijado.
 */
"use strict";

/**
 * @param pgm {import('node-pg-migrate').MigrationBuilder}
 */
exports.up = (pgm) => {
  pgm.createTable("users", {
    id: {
      type: "uuid",
      primaryKey: true,
      default: pgm.func("gen_random_uuid()"),
    },
    email: { type: "text", notNull: true, unique: true },
    password_hash: { type: "text", notNull: true },
    user_type: { type: "text", notNull: true, default: "trader" },
    status: { type: "text", notNull: true, default: "pending" },
    confirmation_token_hash: { type: "text", unique: true },
    confirmation_token_used_at: { type: "timestamptz" },
    created_at: {
      type: "timestamptz",
      notNull: true,
      default: pgm.func("now()"),
    },
    updated_at: {
      type: "timestamptz",
      notNull: true,
      default: pgm.func("now()"),
    },
  });

  pgm.addConstraint("users", "users_user_type_check", {
    check: "user_type IN ('trader', 'administrator')",
  });
  pgm.addConstraint("users", "users_status_check", {
    check: "status IN ('pending', 'active')",
  });
  pgm.addConstraint("users", "users_confirmation_token_consistency_check", {
    check:
      "(status = 'pending' AND confirmation_token_hash IS NOT NULL AND confirmation_token_used_at IS NULL) OR (status = 'active' AND confirmation_token_hash IS NOT NULL AND confirmation_token_used_at IS NOT NULL)",
  });
};

/**
 * @param pgm {import('node-pg-migrate').MigrationBuilder}
 */
exports.down = (pgm) => {
  pgm.dropTable("users");
};
