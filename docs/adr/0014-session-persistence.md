# ADR 0014: Esquema de sesiones y migraciones

- **Estado:** Propuesto — pendiente de Puerta 3a (2026-12-18)
- **Fecha:** 2026-12-18
- **Contexto:** `SPEC-002` (REQ-008, REQ-016, REQ-019, REQ-021; CA-1, CA-8,
  CA-9, CA-10, CA-11), `MOD-002`; ADR 0013 (modelo de sesión) y ADR 0016 (CSRF);
  constitución §4.3 y §7; `docs/standards/database.md`. El contrato funcional
  exige «sesiones (identificador, usuario, validez) capaces de invalidarse en
  servidor» y no introduce cambios en los datos de cuentas de usuario.

## Decisión

Se crea la tabla `sessions` mediante una migración de `node-pg-migrate`
(`<timestamp>_create_sessions.js`), con un cambio lógico:

- `id uuid PRIMARY KEY DEFAULT gen_random_uuid()`.
- `token_hash text NOT NULL` con `UNIQUE` (`sessions_token_hash_key`): SHA-256
  en hexadecimal del identificador opaco de sesión. Es la clave de búsqueda real
  de cada petición.
- `user_id uuid NULL REFERENCES users(id) ON DELETE CASCADE`
  (`sessions_user_id_fkey`): `NULL` en sesiones anónimas de pre-autenticación;
  no nulo en sesiones autenticadas. No se añade índice sobre `user_id`: en v1 no
  existe consulta «listar/borrar sesiones de un usuario» (no hay «cerrar sesión
  en todos los dispositivos», P-3); el índice sería especulativo.
- `authenticated_at timestamptz NULL`: se fija una sola vez al autenticar; `NULL`
  en sesiones anónimas.
- `csrf_token text NOT NULL`: token CSRF vigente de la sesión (ADR 0016),
  32 bytes en `base64url`. Se guarda en claro porque no es un bearer credential
  por sí mismo (requiere la cookie `HttpOnly` de sesión) y permite devolverlo en
  `GET /api/v1/auth/session` sin rotarlo en cada lectura.
- `created_at timestamptz NOT NULL DEFAULT now()`.
- Restricción de coherencia `sessions_authentication_check`:
  `(user_id IS NULL AND authenticated_at IS NULL) OR (user_id IS NOT NULL AND
  authenticated_at IS NOT NULL)`.
- **Sin `expires_at` ni `last_activity_at`:** la sesión no caduca por tiempo
  (P-2, D-3; ADR 0013). El esquema lo hace explícito.
- La invalidación en logout y la regeneración en login son `DELETE` de la fila
  correspondiente (atómico con la inserción de la nueva sesión autenticada).
- Limpieza oportunista de sesiones anónimas (`user_id IS NULL`) con
  `created_at` anterior a 24 h; las sesiones autenticadas no se eliminan por
  tiempo.

La migración implementa `up` y `down`, es reversible y se verificará aplicando y
revirtiendo tres veces contra PostgreSQL real, ejerciendo `NOT NULL`, `UNIQUE`
(`sessions_token_hash_key`), la clave foránea y el `CHECK` de coherencia con
filas de prueba. Todo el SQL vive en `packages/database/migrations/` y en
`infrastructure/persistence/` de la API; las consultas son parametrizadas.

## Alternativas consideradas

| Opción | Por qué no |
|---|---|
| Clave primaria = `token_hash` (sin `id uuid`) | `docs/standards/database.md` exige `id uuid` como clave primaria; además el token es un dato sensible derivado preferible fuera de la PK |
| Guardar el identificador de sesión en claro | Un volcado de la BD permitiría reutilizar sesiones (ADR 0013) |
| Tabla `csrf_tokens` separada de `sessions` | El token CSRF está ligado 1:1 a la sesión y rota con ella; separarlo añade join y transacciones sin necesidad |
| Guardar el hash del token CSRF en vez de en claro | Haría que `GET /api/v1/auth/session` tuviera que rotar el token en cada lectura y rompería pestañas concurrentes; el token CSRF no autentica por sí solo (ADR 0016) |
| Añadir `expires_at` o «recordarme» | Contradice P-2 y D-3 |
| Una tabla única `auth_attempts` para registro y login | El cómputo es distinto (el registro cuenta todas las solicitudes; el login solo fallos y no reinicia con éxito) y mezclar módulos acopla su evolución; se prefiere `login_attempts` propio (ADR 0015) |
| Índice sobre `user_id` | No hay consulta real en v1 que lo justifique (constitución §4.3) |

## Consecuencias

- Positivas: integridad de la relación sesión–usuario en la base de datos;
  búsqueda por `token_hash` única e indexada; la ausencia de expiración es
  explícita; regeneración e invalidación son borrados atómicos.
- Negativas asumidas: las sesiones anónimas se acumulan hasta la limpieza
  oportunista; la tabla crece con las sesiones activas (una por login) y no
  existe en v1 una operación de cierre masivo.
- Riesgo residual: si la limpieza de sesiones anónimas no se ejecuta, crecen
  sin acotar (los índices y la retención de 24 h lo acotan operativamente); el
  `ON DELETE CASCADE` borraría sesiones si se borrara un usuario, situación que
  en v1 solo ocurre con la compensación de cuentas `pending` de MOD-001, que no
  tienen sesiones.
- Cuándo se revisa: si se añade caducidad, cierre de todas las sesiones,
  listado de sesiones o más datos por sesión (p. ej. agente/IP).
