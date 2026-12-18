# ADR 0010: Esquema de persistencia del registro y migraciones

- **Estado:** Aceptado — Puerta 3a, 2026-12-17
- **Fecha:** 2026-12-17
- **Contexto:** `SPEC-001` (REQ-002, REQ-003, REQ-009, REQ-011, REQ-015,
  REQ-018; CA-1, CA-3, CA-4, CA-5, CA-10, CA-11, CA-12, CA-13, CA-16, CA-18),
  `MOD-001`; constitución §4.3 y §7; `docs/standards/database.md`.

## Decisión

Se crean dos tablas mediante migraciones de `node-pg-migrate`, cada una en un
cambio lógico:

1. `users`
   - `id uuid PRIMARY KEY DEFAULT gen_random_uuid()`
   - `email text NOT NULL` — comparación literal, sensible a
     mayúsculas/minúsculas y sin recortar espacios; **no** se usa `citext` ni
     índice sobre `lower(email)`. Restricción `UNIQUE` (`users_email_key`).
   - `password_hash text NOT NULL` — formato de ADR 0006.
   - `user_type text NOT NULL DEFAULT 'trader'` con `CHECK (user_type IN
     ('trader', 'administrator'))`.
   - `status text NOT NULL DEFAULT 'pending'` con `CHECK (status IN
     ('pending', 'active'))`.
   - `confirmation_token_hash text` con `UNIQUE` (`users_confirmation_token_hash_key`);
     se guarda el hash SHA-256 del token, nunca el token en claro. Se conserva
     tras usarse para poder distinguir «ya utilizado» de «no válido».
   - `confirmation_token_used_at timestamptz` — `NULL` mientras no se usa; se
     fija una sola vez al confirmar. Sin caducidad.
   - `created_at timestamptz NOT NULL DEFAULT now()`,
     `updated_at timestamptz NOT NULL DEFAULT now()`.
   - Restricciones de coherencia: un `active` debe tener
     `confirmation_token_used_at NOT NULL`; un `pending` debe tener
     `confirmation_token_hash NOT NULL`.
   - La unicidad del correo la garantiza la base de datos, no solo la búsqueda
     previa; una violación de `UNIQUE` en el alta se traduce al mismo error
     genérico de correo existente.

2. `registration_attempts` (persistencia del rate limit, ver ADR 0011)
   - `id uuid PRIMARY KEY DEFAULT gen_random_uuid()`
   - `ip_address inet NOT NULL`
   - `email text` — literal tal cual se recibió; `NULL` si la petición no traía
     correo utilizable.
   - `created_at timestamptz NOT NULL DEFAULT now()`
   - Índices justificados por las dos consultas reales de la ventana de 15
     minutos: `idx_registration_attempts_ip_address_created_at (ip_address,
     created_at)` y `idx_registration_attempts_email_created_at_partial
     (email, created_at) WHERE email IS NOT NULL`.
   - No hay FK ni relación con `users`: un intento puede referirse a un correo
     que nunca llega a registrarse.

3. **Idioma no persistido:** `users` no incluye columna `language`. El idioma
   obligatorio del alta (`es` o `en`, REQ-021/RB-7) solo se usa para renderizar
   el correo de confirmación en ese momento; no existe reenvío ni otra
   comunicación en MOD-001. Si un módulo futuro necesita guardar la preferencia
   de idioma, lo hará con su propia migración.

Migraciones previstas (el timestamp lo genera `node-pg-migrate`):

- `<timestamp>_create_users.js`: tabla, restricciones e índices únicos.
- `<timestamp>_create_registration_attempts.js`: tabla e índices de consulta.

Toda migración implementa `up` y `down`; se verifica aplicando y revirtiendo
tres veces contra PostgreSQL real y ejerciendo las restricciones con filas de
prueba. El SQL vive solo en `packages/database/migrations/` y en
`infrastructure/persistence/` de la API.

## Alternativas consideradas

| Opción | Por qué no |
|---|---|
| Tabla separada `email_confirmation_tokens` | Permite múltiples tokens por usuario, pero en MOD-001 hay exactamente un enlace sin reenvío y sin caducidad; añade join sin necesidad. Se reconsiderará si otro módulo exige varios tokens |
| Guardar el token en claro | Si se filtra la base de datos, los enlaces de confirmación quedan comprometidos; el hash SHA-256 de un token aleatorio de 256 bits no impide verificarlo y reduce el impacto |
| Borrar `confirmation_token_hash` al usarlo | No permite distinguir «enlace ya utilizado» de «enlace no válido»; guardar `used_at` sí |
| `citext` o índice `UNIQUE (lower(email))` | Contradice REQ-002/REQ-003: la comparación es literal, sin normalizar mayúsculas |
| Estado y tipo en tipos ENUM de PostgreSQL | Un `text` con `CHECK` es más simple de migrar y de mantener en v1; el dominio ya modela los valores permitidos |
| Guardar `language` en `users` | No hay reenvío ni otra comunicación en MOD-001; el idioma solo se necesita durante el alta para el correo. Persistirlo sería un dato especulativo (constitución §4.3) |
| Una única migración para todas las tablas | `docs/standards/database.md` exige un cambio lógico por migración |

## Consecuencias

- Positivas: integridad garantizada en la base de datos; consultas de
  confirmación y de unicidad indexadas; el token no se almacena en claro; la
  confirmación se puede hacer con un `UPDATE` condicional atómico.
- Negativas asumidas: `registration_attempts` crece con cada intento y requiere
  una política de retención/limpieza; la unicidad literal depende de que la
  collation del clúster sea sensible a mayúsculas (se verificará en la prueba
  de migración).
- Riesgo residual: si en el futuro se necesita reenvío o más de un token por
  cuenta, el diseño actual obligará a una migración; si el correo se rellena con
  mayúsculas/minúsculas distintas se consideran cuentas distintas por diseño
  (RB-2), lo que el producto ya acepta.
- Cuándo se revisa: al introducir reenvío/múltiples tokens (MOD-002/MOD-003),
  al cambiar la política de correo o si la collation del entorno no fuese
  sensible a mayúsculas.
