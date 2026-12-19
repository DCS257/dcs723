/**
 * Tabla `login_attempts` del rate limit de login (ADR-0015).
 *
 * Retención y limpieza: los intentos fuera de la ventana de 15 minutos no
 * cuentan para el límite y `PgLoginRateLimiter` elimina de forma oportunista
 * las filas con más de 24 horas de antigüedad en cada registro de fallo.
 *
 * Índices justificados por las dos consultas reales de la ventana deslizante:
 * - `idx_login_attempts_ip_address_created_at`: fallos por IP en la ventana.
 * - `idx_login_attempts_email_created_at_partial`: fallos por correo literal
 *   en la ventana, solo cuando el correo no es NULL. El correo se conserva
 *   literal (mayúsculas y espacios incluidos, RT-9).
 */
"use strict";

/**
 * @param pgm {import('node-pg-migrate').MigrationBuilder}
 */
exports.up = (pgm) => {
  pgm.createTable("login_attempts", {
    id: {
      type: "uuid",
      primaryKey: true,
      default: pgm.func("gen_random_uuid()"),
    },
    ip_address: { type: "inet", notNull: true },
    email: { type: "text" },
    created_at: {
      type: "timestamptz",
      notNull: true,
      default: pgm.func("now()"),
    },
  });

  pgm.createIndex(
    "login_attempts",
    ["ip_address", "created_at"],
    { name: "idx_login_attempts_ip_address_created_at" },
  );
  pgm.createIndex(
    "login_attempts",
    ["email", "created_at"],
    {
      name: "idx_login_attempts_email_created_at_partial",
      where: "email IS NOT NULL",
    },
  );
};

/**
 * @param pgm {import('node-pg-migrate').MigrationBuilder}
 */
exports.down = (pgm) => {
  pgm.dropTable("login_attempts");
};
