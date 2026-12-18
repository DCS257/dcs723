/**
 * Tabla `sessions` del Módulo de Login (ADR-0013, ADR-0014).
 *
 * - Sesión opaca persistida en servidor; solo se guarda el hash SHA-256 del
 *   identificador opaco (`token_hash`, único).
 * - `user_id` NULL en sesiones anónimas de pre-autenticación; no NULL en
 *   autenticadas.
 * - `authenticated_at` NULL en anónimas y fijado al autenticar.
 * - `csrf_token` en claro ligado 1:1 a la sesión (ADR-0016).
 * - Sin `expires_at` ni `last_activity_at`: la sesión no caduca por tiempo
 *   (P-2, D-3).
 * - Sin índice sobre `user_id`: no hay consulta real en v1 (P-3).
 */
"use strict";

/**
 * @param pgm {import('node-pg-migrate').MigrationBuilder}
 */
exports.up = (pgm) => {
  pgm.createTable("sessions", {
    id: {
      type: "uuid",
      primaryKey: true,
      default: pgm.func("gen_random_uuid()"),
    },
    token_hash: { type: "text", notNull: true, unique: true },
    user_id: {
      type: "uuid",
      references: "users(id)",
      onDelete: "CASCADE",
    },
    authenticated_at: { type: "timestamptz" },
    csrf_token: { type: "text", notNull: true },
    created_at: {
      type: "timestamptz",
      notNull: true,
      default: pgm.func("now()"),
    },
  });

  pgm.addConstraint("sessions", "sessions_authentication_check", {
    check:
      "(user_id IS NULL AND authenticated_at IS NULL) OR (user_id IS NOT NULL AND authenticated_at IS NOT NULL)",
  });
};

/**
 * @param pgm {import('node-pg-migrate').MigrationBuilder}
 */
exports.down = (pgm) => {
  pgm.dropTable("sessions");
};
