/**
 * Tabla `registration_attempts` del rate limit del registro (ADR-0010, ADR-0011).
 *
 * Retención y limpieza: los intentos fuera de la ventana de 15 minutos no
 * cuentan para el límite y el adaptador PgRegistrationRateLimiter elimina de
 * forma oportunista las filas con más de 24 horas de antigüedad en cada
 * transacción de consumo, para que la tabla no crezca sin acotar.
 *
 * Índices justificados por las dos consultas reales de la ventana deslizante:
 * - `idx_registration_attempts_ip_address_created_at`: intentos por IP en la
 *   ventana de 15 minutos.
 * - `idx_registration_attempts_email_created_at_partial`: intentos por correo
 *   literal en la ventana, solo cuando el correo no es NULL.
 */
"use strict";

/**
 * @param pgm {import('node-pg-migrate').MigrationBuilder}
 */
exports.up = (pgm) => {
  pgm.createTable("registration_attempts", {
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
    "registration_attempts",
    ["ip_address", "created_at"],
    { name: "idx_registration_attempts_ip_address_created_at" },
  );
  pgm.createIndex(
    "registration_attempts",
    ["email", "created_at"],
    {
      name: "idx_registration_attempts_email_created_at_partial",
      where: "email IS NOT NULL",
    },
  );
};

/**
 * @param pgm {import('node-pg-migrate').MigrationBuilder}
 */
exports.down = (pgm) => {
  pgm.dropTable("registration_attempts");
};
