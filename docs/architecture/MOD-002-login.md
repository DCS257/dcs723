# Arquitectura: MOD-002 — Módulo de Login

- **Módulo:** MOD-002
- **Especificación:** `SPEC-002` (aprobada, Puerta 2, 2026-12-18)
- **Fase:** 3a — Arquitectura, contrato y plan
- **Estado:** Aprobado — Puerta 3a
- **Aprobado por:** dcs · **Fecha:** 2026-12-18
- **ADRs relacionados:** 0013, 0014, 0015, 0016, 0017, 0018; reutiliza
  0002, 0003, 0006, 0007

> Fuentes: `docs/constitution.md`, `docs/gobernanza.md`,
> `specs/SPEC-002-login.md`, `docs/requirements/MOD-002-login.md`,
> `docs/requirements/reglas-transversales.md`, `docs/requirements/glosario.md`,
> `docs/architecture/MOD-001-registration.md`, `docs/observability.md` y
> `docs/adr/0001`–`0012`. Ediciones OWASP vigentes consultadas el 2026-12-18:
> OWASP Top 10:2025 (web) y OWASP API Security Top 10:2023 (API) (R-12; no se
> congelan).
>
> Decisiones del propietario incorporadas (dcs, 2026-12-18): P-1 mensaje genérico
> único; P-2 sesión sin caducidad (D-3), sin «recordarme»; P-3 logout de la
> sesión actual; P-4 máximo 5 intentos fallidos cada 15 min por IP y por correo,
> sin bloqueo permanente; P-5/RT-9 comparación literal del correo; P-6 enlace
> siempre a la ruta reservada a MOD-003; P-7 registro estructurado de eventos
> sin alertas (D-2); P-8 regeneración del id de sesión y CSRF; OQ-1 dimensiones
> de rate limit independientes, solo fallos y sin reinicio anticipado; OQ-2
> cookie persistente; **P-9** (dcs, 2026-12-18) el presupuesto Lighthouse móvil
> (LCP ≤ 2,5 s, CLS ≤ 0,1, INP ≤ 200 ms) queda fuera del alcance de MOD-002; se
> mantienen el chunk de ruta ≤ 150 KB gzip y la interacción de formulario ≤ 100
> ms (detalle en §9).

## 1. Alcance y principios

El módulo implementa la autenticación del usuario con cuenta `activo` y su
cierre de sesión:

1. **Bootstrap de sesión/CSRF**: obtiene una sesión anónima y el token CSRF
   vigente para el formulario de login y para las operaciones autenticadas.
2. **Login**: valida CSRF, aplica el límite de intentos (5 fallos/15 min por IP
   y por correo), verifica CAPTCHA en servidor (Google reCAPTCHA v2, ADR 0007),
   valida credenciales contra el hash (ADR 0006) con comparación literal del
   correo (RT-9) y cuenta `activo`, regenera el identificador de sesión, emite la
   cookie persistente y registra el evento.
3. **Logout**: invalida en servidor la sesión actual y limpia la cookie; no
   cierra otras sesiones del mismo usuario.

Queda fuera: registro y confirmación (MOD-001), recuperación de contraseña
(MOD-003, solo enlace a su ruta), módulos privados (MOD-004 a MOD-008),
administración, MFA (D-1) y alertas en tiempo real (D-2).

Principios aplicados:

- **Clean Architecture** (ADR 0003): `domain/` y `application/` no conocen
  Express, `pg`, Zod ni Winston; reglas de dependencia verificadas con ESLint.
- **Constitución** §2 (stack), §4.2 (capas y SOLID), §4.3 (PostgreSQL y
  migraciones), §6 (REST `/api/v1`, OpenAPI 3.2 + Scalar), §8 (secretos y
  cookies), §11 (error unificado y observabilidad), §12 (rendimiento), §13
  (WCAG 2.1 AA).
- **Sin dependencias estructurales nuevas**: se reutilizan `node:crypto`,
  `fetch` nativo y los adaptadores de MOD-001 (`ScryptPasswordHasher`,
  `GoogleRecaptchaVerifier`). No se propone ninguna dependencia nueva.
- **Sin estado en memoria compartida**: sesiones y rate limit viven en
  PostgreSQL (ADR 0014, 0015).

## 2. Componentes y capas

### 2.1 Backend (`apps/api`)

| Capa | Componente | Responsabilidad |
|---|---|---|
| `domain/` | `Session` (agregado/entidad) | Sesión anónima o autenticada; invariantes de validez, regeneración y CSRF |
| `domain/` | `SessionToken`, `CsrfToken` (value objects) | Formato y generación/validación de tokens opacos (32 bytes, `base64url`) |
| `domain/` | Errores de dominio | `InvalidCredentialsError`, `AccountNotActiveError`, `CaptchaVerificationFailedError` (reutilizado), `SessionNotFoundError`, `CsrfTokenInvalidError`, `LoginValidationError` |
| `domain/ports/` | `SessionRepository` | Puerto del agregado: crear sesión, buscar por hash de token, borrar por hash/id, borrar anónimas antiguas |
| `domain/ports/` | `UserRepository` (existente, MOD-001) | `findByEmail` literal reutilizado para el login |
| `application/` | `GetOrCreateAuthSession` (caso de uso) | Devuelve sesión/CSRF actuales o crea una sesión anónima nueva |
| `application/` | `LoginUser` (caso de uso) | Orquesta CSRF, rate limit, CAPTCHA, credenciales, estado `activo`, regeneración de sesión y eventos |
| `application/` | `LogoutUser` (caso de uso) | Valida sesión y CSRF, borra la sesión actual y registra el evento |
| `application/ports/` | `LoginRateLimiter` | `check` y `recordFailure` por IP y correo literal, ventana 15 min (ADR 0015) |
| `application/ports/` | `CaptchaVerifier` (existente, MOD-001) | Verificación del token contra Google reCAPTCHA en servidor (ADR 0007) |
| `application/ports/` | `PasswordHasher` (existente, MOD-001) | `verify(plain, stored)` con scrypt (ADR 0006); además verificación ficticia para igualar tiempos |
| `application/ports/` | `SessionTokenGenerator`, `CsrfTokenGenerator`, `Clock` | Generación aleatoria de tokens, hash SHA-256 e inyección de hora |
| `application/ports/` | `Logger` (existente, ADR 0002) | Eventos estructurados de autenticación (ADR 0017) |
| `application/` | Errores de aplicación | `LoginRateLimitExceededError`, `CaptchaProviderUnavailableError`, `InvalidCredentialsError`, `AccountNotActiveError`, `CsrfTokenInvalidError` |
| `infrastructure/persistence/` | `PgSessionRepository` | SQL parametrizado sobre `sessions`; hash y búsqueda de sesión |
| `infrastructure/persistence/` | `PgLoginRateLimiter` | Ventana de 15 min sobre `login_attempts` con transacción y advisory locks |
| `infrastructure/security/` | `NodeSessionTokenGenerator`, `NodeCsrfTokenGenerator` | `randomBytes(32)` en `base64url`; SHA-256 del identificador de sesión |
| `infrastructure/security/` | `ScryptPasswordHasher` (existente) | Reutilizado sin cambios; incluye hash ficticio para igualar tiempos |
| `infrastructure/captcha/` | `GoogleRecaptchaVerifier` (existente) | Reutilizado sin cambios (reCAPTCHA v2, fail-closed) |
| `interfaces/http/express/` | Rutas y controladores de `GET /api/v1/auth/session`, `POST /api/v1/auth/login`, `POST /api/v1/auth/logout` | Traducen HTTP a casos de uso y viceversa; sin reglas de negocio |
| `interfaces/http/express/middlewares/` | Middleware de rate limit de login | Invoca `LoginRateLimiter.check` antes de la validación de cuerpo |
| `interfaces/http/express/middlewares/` | `requireSession`, `requireCsrf` | Sesión autenticada (cuenta `activo`) y token CSRF para operaciones que cambian estado; reutilizables por MOD-004 a MOD-008 |
| `interfaces/http/express/` | Esquemas Zod, cookie helper y mapeo de errores §11 | Validación mínima en el borde, atributos de cookie y mapper de errores |
| `composition/` | `env.ts` y `container.ts` | Valida entorno de cookies, ensambla adaptadores, reutiliza los de MOD-001 |

### 2.2 Contrato y código compartido

- `packages/contracts/openapi.yaml`: fuente normativa OpenAPI 3.2 de los
  endpoints `/api/v1/auth/session`, `/api/v1/auth/login` y
  `/api/v1/auth/logout`, además de los de MOD-001 (sin romperlos). Versión
  `0.4.0`.
- `apps/api/src/interfaces/http/openapi/document.ts` debe exponer en
  `GET /openapi.json` el mismo documento que `packages/contracts/openapi.yaml`.
- Módulo puro compartido en `packages/contracts` con constantes del módulo:
  `SESSION_COOKIE_NAME = "dcs_session"`, `CSRF_HEADER_NAME = "X-CSRF-Token"`,
  `SESSION_COOKIE_MAX_AGE_SECONDS = 34560000`, rutas frontend `/`, `/login` y
  `/forgot-password`, y códigos de error (`LOGIN_FAILED`, `CSRF_INVALID`). Lo
  consumen API y frontend para no duplicar literales.

### 2.3 Frontend (`apps/web`) — pendiente de la Puerta 3b

La pantalla y sus componentes se detallan en `docs/design/MOD-002-login.md` y
en `docs/design/prototypes/` tras la Puerta 3b. La arquitectura fija:

- **Rutas frontend (decisión de Fase 3a):**

  | Ruta | Uso |
  |---|---|
  | `/` | Página raíz autenticada mínima y provisional: tras el login se redirige aquí; muestra una página en blanco con un botón de logout. No implementa módulos privados (MOD-004 a MOD-008) |
  | `/login` | Página de Login (pública); enlaza siempre a `/forgot-password` |
  | `/forgot-password` | Ruta reservada al Módulo de Recuperar contraseña (MOD-003); MOD-002 no implementa lógica ni pantalla en esta ruta |

  La ruta `/login` ya estaba reservada por MOD-001 (decisión D-2 de MOD-001).
  La ruta `/forgot-password` sigue el patrón inglés `kebab-case` de las rutas
  existentes (`/register`, `/confirm-email`, `/login`). La ruta `/` es la página
  raíz autenticada mínima provisional hasta que existan los módulos privados
  (decisión del propietario dcs, 2026-12-18); exige sesión autenticada y su único
  contenido previsto es el botón de logout, sin lógica de módulos privados.
- **Servicio de API** en `services/` (sin `fetch` directo en componentes, con
  `AbortController`): obtiene el CSRF token con `GET /api/v1/auth/session`, lo
  envía en `X-CSRF-Token`, incluye `credentials: "include"` y maneja la
  regeneración del token tras `POST /api/v1/auth/login` y ante `403
  CSRF_INVALID`.
- **Cookie:** el frontend no lee ni escribe `dcs_session` (es `HttpOnly`); no
  ofrecerá ninguna opción «recordarme» (P-2).
- **CAPTCHA:** reutiliza el widget reCAPTCHA v2 y la clave pública
  `VITE_RECAPTCHA_SITE_KEY` de MOD-001; la validación definitiva es del
  servidor.
- **Errores:** el login traduce por `error.code` (`LOGIN_FAILED`,
  `RATE_LIMIT_EXCEEDED`, `CSRF_INVALID`, `CAPTCHA_UNAVAILABLE`, `BAD_REQUEST`,
  `INTERNAL_ERROR`, fallo de red); el fallo de credenciales muestra siempre el
  mismo texto genérico en el idioma activo (`es`/`en`).
- **Enlace a MOD-003:** siempre visible y operativo por teclado, apuntando a
  `/forgot-password` (CA-13).

## 3. Modelo de dominio

### 3.1 Agregado `Session`

| Atributo | Tipo / regla |
|---|---|
| `id` | UUID v4 generado por la base de datos |
| `tokenHash` | SHA-256 en hexadecimal del identificador opaco de sesión; único |
| `userId` | UUID del `User` o `null` si la sesión es anónima (pre-autenticación) |
| `authenticatedAt` | `timestamptz` o `null`; `null` en anónimas |
| `csrfToken` | Token CSRF vigente (32 bytes `base64url`) |
| `createdAt` | `timestamptz` |

Invariantes:

- Una sesión es anónima (`userId = null`, `authenticatedAt = null`) **o**
  autenticada (`userId ≠ null`, `authenticatedAt ≠ null`); nunca una mezcla.
- Inicio: anónima. Al autenticar: se **regeneran** `id`/`tokenHash` y
  `csrfToken` y se fija `authenticatedAt`; la sesión anónima se borra.
- **No existe expiración por tiempo**: ni absoluta ni por inactividad (P-2,
  D-3). La sesión autenticada es válida hasta el logout.
- Solo una sesión autenticada cuyo `User` esté `activo` concede acceso (RT-7).

### 3.2 Reglas exactas del login

- **Correo:** comparación literal RT-9, sin normalización ni `trim`; se busca
  con `UserRepository.findByEmail(email)` (MOD-001). Cualquier diferencia de
  mayúsculas/minúsculas o espacios produce un correo distinto y el fallo
  genérico.
- **Contraseña:** se verifica contra el hash almacenado con `PasswordHasher`
  (ADR 0006); nunca texto plano; nunca se registra. Si el correo no existe, la
  cuenta está `pendiente` o faltan campos, se ejecuta una verificación scrypt
  ficticia con parámetros equivalentes para no delatar la existencia de la
  cuenta por tiempo (ADR 0018).
- **Estado:** solo `activo` puede iniciar sesión; `pendiente` se rechaza con el
  mismo error genérico.
- **CAPTCHA:** obligatorio y verificado en servidor (RT-4); token ausente,
  inválido, expirado o reutilizado se rechaza con el mismo error genérico.
- **Límite de intentos:** 5 fallos en 15 minutos por IP y por correo literal,
  dimensiones independientes; solo fallos; un éxito no reinicia; sin bloqueo
  permanente (ADR 0015).

## 4. Casos de uso

### 4.1 `GetOrCreateAuthSession` (bootstrap de sesión y CSRF)

Entrada: cookie `dcs_session` (opcional, desde HTTP). Salida:
`{ authenticated: boolean, csrfToken: string }`.

1. Si llega cookie y `SessionRepository.findByTokenHash(sha256(id))` devuelve
   una fila válida:
   - si es autenticada y el usuario referenciado está `activo` → responder
     `{ authenticated: true, csrfToken }` sin `Set-Cookie`;
   - si es autenticada y el usuario ya no está `activo` → borrar la sesión,
     tratar como ausente;
   - si es anónima → responder `{ authenticated: false, csrfToken }` sin
     `Set-Cookie`.
2. Si no hay sesión válida: crear sesión anónima con `token` aleatorio, su
   hash y `csrfToken` aleatorio; fijar `Set-Cookie: dcs_session=<token>`
   (atributos de ADR 0013); responder `{ authenticated: false, csrfToken }`.
3. Limpieza oportunista de sesiones anónimas con más de 24 h.

### 4.2 `LoginUser` (inicio de sesión)

Entrada: `email`, `password`, `captchaToken`, cookie de sesión anónima y header
`X-CSRF-Token`, `ipAddress`, `requestId`. Salida: `{ status: "authenticated",
csrfToken }` y `Set-Cookie` con la sesión regenerada; o error.

Orden de ejecución:

1. **CSRF (borde/caso de uso):** comprobar que la cookie identifica una sesión
   existente (anónima o autenticada) y que el `X-CSRF-Token` coincide con su
   `csrf_token` (comparación en tiempo constante). Si falta o no coincide:
   `CsrfTokenInvalidError` → `403 CSRF_INVALID`; no cuenta como fallo de login.
   Ejecutar antes de cualquier otra comprobación.
2. **Rate limit (middleware, antes de validar el cuerpo):**
   `LoginRateLimiter.check({ ipAddress, email })`, usando el correo literal
   crudo si el cuerpo trae una cadena no vacía. Si alguna dimensión tiene ≥ 5
   fallos en 15 min: `429 RATE_LIMIT_EXCEEDED` con `Retry-After` y evento
   `auth_rate_limit_exceeded`; no se llama al CAPTCHA ni se consultan cuentas.
3. **Forma mínima:** si faltan `email`, `password` o `captchaToken`, o no son
   cadenas válidas, o el correo supera 254 caracteres o la contraseña 256
   (límites defensivos), se trata como fallo de autenticación genérico
   (`401 LOGIN_FAILED`), se registra un fallo (IP y correo si existe) y se
   emite `auth_login_failed` con `MISSING_FIELDS`. No se devuelve `422`.
4. **CAPTCHA en servidor:** si falta token o `CaptchaVerifier` lo rechaza →
   fallo genérico `401 LOGIN_FAILED`, se registra el fallo y el evento con
   `CAPTCHA_INVALID`. Si el proveedor no está disponible o expira el timeout →
   `503 CAPTCHA_UNAVAILABLE` (fail-closed) sin consumir intento ni crear sesión.
   Nunca se confía en el estado del widget.
5. **Credenciales:** `UserRepository.findByEmail(email)` literal.
   - Si no existe, está `pending` o la contraseña no coincide → verificación
     scrypt ficticia cuando aplique, registro del fallo y `401 LOGIN_FAILED`
     genérico con motivo interno `INVALID_CREDENTIALS` o `ACCOUNT_NOT_ACTIVE`;
     no se crea sesión autenticada ni se emite cookie de sesión nueva.
6. **Éxito:** crear sesión autenticada nueva (nuevo identificador aleatorio,
   nuevo `csrfToken`, `user_id`, `authenticated_at = now()`) y borrar la sesión
   anónima previa en una misma transacción (regeneración, CA-10). Emitir
   `Set-Cookie` con la cookie persistente (ADR 0013) y responder `200` con
   `{ status: "authenticated", csrfToken }`. Registrar
   `auth_login_succeeded` con `userId`, `ipAddress`, `requestId`. No se resetea
   el contador de fallos (OQ-1).

Un fallo en cualquier punto hasta 6 **no** crea sesión autenticada ni cookie de
sesión nueva.

### 4.3 `LogoutUser` (cierre de sesión)

Entrada: cookie de sesión, header `X-CSRF-Token` (si hay sesión válida),
`requestId`. Salida: `204 No Content` y `Set-Cookie` con `Max-Age=0`.

1. Si la cookie no corresponde a una sesión válida: responder `204` y limpiar
   la cookie (idempotente; no hay estado que invalidar).
2. Si corresponde a una sesión autenticada: exigir `X-CSRF-Token` válido; si
   falta o no coincide → `403 CSRF_INVALID` sin borrar la sesión.
3. Borrar la fila de `sessions` (solo esa sesión; las demás del usuario no se
   tocan), limpiar la cookie y registrar `auth_logout_succeeded`.

### 4.4 Acceso a módulos privados (salida para MOD-004 a MOD-008)

`requireSession` resuelve la cookie contra `sessions` y exige sesión
autenticada con cuenta `activo`; si no, `401 UNAUTHENTICATED` (o el rechazo que
fije el contrato del módulo privado). `requireCsrf` exige `X-CSRF-Token` válido
en métodos que cambian estado y, si no, `403 CSRF_INVALID`. Ambos middlewares
viven en `interfaces/http/express/middlewares/` y exponen `req.auth = {
userId, sessionId }` sin filtrar el token de sesión. MOD-002 no implementa los
módulos privados, solo la condición de acceso (REQ-012, CA-18).

## 5. Contrato HTTP

El contrato completo está en `packages/contracts/openapi.yaml` (OpenAPI 3.2.0).
Las operaciones nuevas no alteran las de MOD-001.

| Método y ruta | Uso | Seguridad | Éxito |
|---|---|---|---|
| `GET /api/v1/auth/session` | Obtener estado de sesión y token CSRF; crea sesión anónima si falta | Pública (cookie opcional) | 200 `SessionResponse { authenticated, csrfToken }` |
| `POST /api/v1/auth/login` | Inicio de sesión | Cookie + `X-CSRF-Token` | 200 `LoginResponse { status: "authenticated", csrfToken }` + `Set-Cookie` regenerada |
| `POST /api/v1/auth/logout` | Cierre de la sesión actual | Cookie + `X-CSRF-Token` si hay sesión | 204 sin cuerpo + `Set-Cookie` con `Max-Age=0` |

Las respuestas de autenticación incluyen `Cache-Control: no-store`. La cookie
se emite con `dcs_session=<token>; Path=/; Max-Age=34560000; Expires=<400 días>;
Secure; HttpOnly; SameSite=Lax` (ADR 0013).

### 5.1 Formato de error y mapeo

Formato unificado de la constitución §11. El error de login es **siempre el
mismo** (ADR 0018):

```json
{
  "error": {
    "code": "LOGIN_FAILED",
    "message": "No se pudo iniciar sesión",
    "details": []
  }
}
```

| Condición | HTTP | `error.code` | Observaciones |
|---|---|---|---|
| JSON mal formado / no interpretable | 400 | `BAD_REQUEST` | Sin detalles internos |
| Token CSRF ausente o no válido | 403 | `CSRF_INVALID` | No ejecuta la operación; no consume intento |
| Cuerpo demasiado grande | 413 | `PAYLOAD_TOO_LARGE` | Límite 100 KB, igual que MOD-001 |
| Fallo de login: credenciales incorrectas, correo inexistente, cuenta `pending`, CAPTCHA ausente/inválido/expirado/usado, campos ausentes/inválidos | 401 | `LOGIN_FAILED` | Mismo cuerpo, mismo mensaje, `details: []`; sin `Set-Cookie` de sesión autenticada |
| Límite de intentos superado (5 fallos/15 min por IP o por correo) | 429 | `RATE_LIMIT_EXCEEDED` | `Retry-After` en segundos; mensaje genérico; no revela existencia de cuenta |
| Proveedor de CAPTCHA no disponible (timeout/5xx) | 503 | `CAPTCHA_UNAVAILABLE` | Fail-closed; no consume intento |
| Error no controlado | 500 | `INTERNAL_ERROR` | Nunca expone trazas ni detalles |

No se devuelven detalles de validación por campo (`VALIDATION_ERROR`) en el
login: un campo ausente o inválido produce el mismo `401 LOGIN_FAILED` que unas
credenciales incorrectas (CA-19, RB-3; divergencia consciente respecto al
registro, donde el alta sí usa `422`).

## 6. Persistencia

Esquema y migraciones según ADR 0014 y ADR 0015:

- `sessions`: `id uuid`, `token_hash text UNIQUE NOT NULL`, `user_id uuid NULL
  REFERENCES users(id) ON DELETE CASCADE`, `authenticated_at timestamptz NULL`,
  `csrf_token text NOT NULL`, `created_at timestamptz NOT NULL DEFAULT now()`,
  `CHECK` de coherencia anónima/autenticada. Sin `expires_at` ni
  `last_activity_at` (D-3). Sin índice sobre `user_id` (no hay consulta real en
  v1).
- `login_attempts`: `id uuid`, `ip_address inet NOT NULL`, `email text NULL`,
  `created_at timestamptz NOT NULL DEFAULT now()`; índices
  `idx_login_attempts_ip_address_created_at (ip_address, created_at)` y
  `idx_login_attempts_email_created_at_partial (email, created_at) WHERE email
  IS NOT NULL`.
- Migraciones `*_create_sessions.js` y `*_create_login_attempts.js`,
  reversibles, un cambio lógico por migración, verificadas tres veces contra
  PostgreSQL real con filas que ejerciten `NOT NULL`, `UNIQUE`, FK y `CHECK`.
- La regeneración de login (borrar sesión anónima + insertar autenticada) se
  hace en una transacción corta. El logout es un `DELETE` por `token_hash`.
- No se modifican las tablas de cuentas de usuario (`users` ya tiene lo
  necesario: correo literal, hash y estado).
- Todo el SQL es parametrizado y vive en `infrastructure/persistence/` y en
  `packages/database/migrations/`. Las tablas retienen datos acotados: sesiones
  anónimas > 24 h y `login_attempts` > 24 h se limpian de forma oportunista.

## 7. Integraciones externas

### 7.1 CAPTCHA — Google reCAPTCHA v2 (ADR 0007, reutilizado)

Se reutiliza el `CaptchaVerifier`/`GoogleRecaptchaVerifier` de MOD-001 sin
cambios: widget v2 «No soy un robot» con `VITE_RECAPTCHA_SITE_KEY`, envío del
token en `captchaToken` y verificación obligatoria en servidor contra
`siteverify` (`secret`, `response`, `remoteip`), timeout 5 s, sin reintentos,
fail-closed. Los códigos de error del proveedor se registran sin el token. La
diferencia con el registro es de mapeo: en login un CAPTCHA fallido produce
`401 LOGIN_FAILED` genérico (ADR 0018), y un proveedor no disponible
`503 CAPTCHA_UNAVAILABLE`.

### 7.2 Rate limiting y sesiones — PostgreSQL (ADR 0014, 0015)

- `PgSessionRepository` y `PgLoginRateLimiter` sobre las tablas descritas; sin
  almacén en memoria ni servicio externo.
- `LoginRateLimiter.check` antes de CAPTCHA; `recordFailure` tras cada fallo,
  con advisory locks por IP y correo. La IP es `req.ip` con `trust proxy`
  limitado a proxies conocidos.

## 8. Seguridad y transporte

- **HTTPS/TLS (REQ-017, RT-2):** terminación TLS 1.2+ en proxy/ingress;
  redirección HTTP→HTTPS; HSTS en HTTPS (`max-age=31536000; includeSubDomains`).
  No se aceptan credenciales por HTTP sin cifrar.
- **Cookies (REQ-016, RT-6):** `Secure`, `HttpOnly`, `SameSite=Lax`, `Path=/`,
  persistente con `Max-Age=34560000` (400 días, máximo de navegador). La
  contraseña y el CAPTCHA viajan en el cuerpo de `POST` bajo HTTPS y nunca se
  registran.
- **CSRF (REQ-021, P-8):** token de sincronización ligado a la sesión en
  cabecera `X-CSRF-Token`, más `SameSite=Lax`; exigido en login, logout y
  operaciones autenticadas que cambian estado (ADR 0016).
- **Regeneración de sesión (REQ-021, CA-10):** al autenticar se borra la sesión
  anónima y se crea una nueva con identificador y CSRF regenerados.
- **Antienumeración (REQ-006, P-1, RB-3):** una sola respuesta `401
  LOGIN_FAILED` para todos los fallos de cuenta/CAPTCHA; rate limit antes de
  consultar cuentas; verificación scrypt ficticia para igualar tiempos;
  `429`/`403`/`503`/`400` son causas no relacionadas con la existencia de la
  cuenta.
- **Rate limiting (REQ-009, REQ-015, RT-5):** 5 fallos/15 min por IP y por
  correo independientes, sin bloqueo permanente ni reinicio por éxito; 429 con
  `Retry-After`.
- **Credenciales y secretos:** hash scrypt (ADR 0006) con sal única; nunca se
  registran contraseña, hash, token de sesión, token CSRF, token de CAPTCHA ni
  `RECAPTCHA_SECRET_KEY`; redacción centralizada del logger (ADR 0002).
- **Sesión sin caducidad (D-3):** riesgo residual aceptado por el propietario;
  mitigado con `Secure`/`HttpOnly`/`SameSite=Lax`, HTTPS, revalidación del
  estado `activo` de la cuenta y logout en servidor.
- **Cabeceras:** `X-Content-Type-Options`, `X-Frame-Options`,
  `Referrer-Policy`, CSP que permita el script de Google reCAPTCHA, CORS
  restringido a `CORS_ORIGIN`, límite de cuerpo JSON 100 KB, `Cache-Control:
  no-store` en respuestas de autenticación.
- **OWASP (consulta 2026-12-18):** Top 10:2025 **A01 Broken Access Control**
  (CSRF y sesión), **A02 Security Misconfiguration** (cabeceras, cookies,
  configuración fail-fast), **A04 Cryptographic Failures** (hash y TLS),
  **A07 Authentication Failures** (CAPTCHA, rate limit, credenciales,
  regeneración de sesión), **A09 Security Logging and Alerting Failures**
  (eventos estructurados; alertas en tiempo real fuera, D-2), y todas las
  categorías vigentes para REQ-018/RT-3; API Security Top 10:2023 **API2 Broken
  Authentication**, **API4 Unrestricted Resource Consumption**, **API6
  Unrestricted Access to Sensitive Business Flows**. La verificación con fecha
  de consulta es de Fase 6 (CA-17).

## 9. Presupuestos de rendimiento

Medidos con PostgreSQL real y proveedores externos simulados; los tiempos de
Google se contabilizan aparte. Objetivo a verificar en Fase 6.

| Operación / métrica | Presupuesto | Cómo se mide |
|---|---|---|
| `POST /api/v1/auth/login`, procesamiento interno (sin CAPTCHA) | p95 ≤ 800 ms; p99 ≤ 1,5 s | Prueba de carga con `CaptchaVerifier` simulado; incluye rate limit, scrypt y sesión |
| `POST /api/v1/auth/login`, extremo a extremo con CAPTCHA simulado ≤ 1 s | p95 ≤ 2,5 s | Prueba de integración/rendimiento |
| `GET /api/v1/auth/session` | p95 ≤ 100 ms | Prueba de carga contra PostgreSQL |
| `POST /api/v1/auth/logout` | p95 ≤ 100 ms | Prueba de carga contra PostgreSQL |
| Consulta de rate limit / inserción de fallo | p95 ≤ 50 ms | Medición con índice y prueba concurrente |
| Búsqueda de sesión por `token_hash` y usuario por correo | p95 ≤ 20 ms | `EXPLAIN`/prueba con datos sintéticos; uso de índice único |
| Verificación scrypt (ADR 0006) | Presupuesto de referencia: ≤ 250 ms por hash en entorno de referencia; se aplica la desviación aceptada P-1 de MOD-001 (dcs, 2026-12-17): en el entorno local se acepta la medición observada (~346–424 ms/hash) y el hash ficticio usa los mismos parámetros | Benchmark unitario |
| Timeout de verificación de CAPTCHA | ≤ 5 s (fail-closed) | Prueba de adaptador con retardo simulado |
| Consultas por login | ≤ 7 consultas (rate check 2 + sesión CSRF 1 + usuario 1 + fallo/registro 1 + borrar anónima 1 + crear autenticada 1); sin N+1 | Conteo en prueba de repositorio |
| Frontend (cuando exista interfaz, tras 3b) | chunk de la ruta ≤ 150 KB gzip | Análisis de build |
| Interacción de formulario (validación/uso) | feedback ≤ 100 ms tras el evento | Prueba de UI/medición |
| Frontend — Lighthouse móvil (LCP ≤ 2,5 s, CLS ≤ 0,1, INP ≤ 200 ms) | **Fuera del alcance de MOD-002 por decisión P-9 (dcs, 2026-12-18):** no se exige ni se mide en Fase 6 | — |

Decisión del propietario **P-9** (dcs, 2026-12-18): se retira el presupuesto
Lighthouse móvil (LCP ≤ 2,5 s, CLS ≤ 0,1, INP ≤ 200 ms) del alcance de MOD-002 y
no se tendrá en cuenta. Motivo: no hay herramienta Lighthouse ni entorno móvil
controlado en la Fase 6. Riesgo residual: el rendimiento percibido de carga
(LCP/CLS/INP) no queda medido en MOD-002; los presupuestos vigentes de
rendimiento frontend son el tamaño del chunk de ruta (≤ 150 KB gzip) y la
respuesta de interacción de formulario (≤ 100 ms). No modifica requisitos ni
criterios `CA` de `SPEC-002`.

## 10. Presupuestos de accesibilidad

Objetivo: **WCAG 2.1 AA** (constitución §13), verificable en Fase 6 y en la
revisión de conformidad de la Puerta 3b. La pantalla y sus estados los decide el
`designer`; estos presupuestos son el mínimo verificable.

| Criterio | Presupuesto verificable |
|---|---|
| Automatizado | 0 violaciones críticas o serias en axe-core sobre la pantalla de Login y todos sus estados (inicial, carga, error genérico, 429, CSRF/red, sesión activa) |
| Contraste | ≥ 4,5:1 para texto normal y ≥ 3:1 para componentes/controles y foco; pares declarados en `docs/design/prototypes/system.md` |
| Teclado | Recorrido completo con Tab/Shift+Tab, activación con Enter/Espacio, sin trampas de foco y foco visible en todos los controles, incluido el widget CAPTCHA y el enlace a recuperación |
| Formulario | Cada campo con `<label>` asociado; el error general de login es una región viva (`role="alert"`/`aria-live`) y no se comunica solo por color; el mismo mensaje para todos los motivos |
| CAPTCHA | Alternativa accesible (audio) disponible; estado anunciado; login completable sin ratón |
| Enlace a MOD-003 | Enlace a `/forgot-password` siempre presente, accesible por teclado y con texto localizado `es`/`en` |
| Reflow y táctil | Sin scroll horizontal a 320 px; objetivos interactivos ≥ 44×44 px |
| Movimiento | Se respeta `prefers-reduced-motion` |
| Idiomas | Textos y mensajes del módulo disponibles en español e inglés (CA-14), con `lang` correcto |
| Sin «recordarme» | El formulario no ofrece ninguna opción «recordarme» ni texto equivalente (CA-8) |

## 11. Configuración y arranque

Variables nuevas (validadas con Zod en `composition/env.ts`, fail-fast;
`.env.example` sin valores reales). Se reutilizan las de reCAPTCHA de MOD-001
(`RECAPTCHA_SECRET_KEY`, `RECAPTCHA_VERIFY_URL`, `RECAPTCHA_TIMEOUT_MS`,
`VITE_RECAPTCHA_SITE_KEY`).

| Variable | Uso | Obligatoriedad |
|---|---|---|
| `SESSION_COOKIE_NAME` | Nombre de la cookie de sesión | Por defecto `dcs_session`; no se recomienda cambiarlo en v1 |
| `COOKIE_SECURE` | Fuerza `Secure` en la cookie | `true` por defecto; obligatorio fuera de `local`/`test` (el arranque rechaza `false`) |
| `TRUST_PROXY` | Proxies de confianza para `req.ip` | Ya existente en MOD-001; se reutiliza |

El límite 5/15 min (ventana y umbral), la duración máxima de la cookie y los
nombres de cabecera no se hacen configurables por entorno: son reglas de
`SPEC-002` y ADR 0013/0015/0016 fijadas en dominio/constantes compartidas; las
pruebas usan reloj y repositorios falsos.

## 12. Observabilidad

- Logs estructurados con `requestId` (ADR 0002/0017). Eventos del módulo:
  `auth_login_succeeded` (`info`), `auth_login_failed` (`warn`),
  `auth_rate_limit_exceeded` (`warn`), `auth_logout_succeeded` (`info`),
  `auth_csrf_rejected` (`warn`). Campos: `userId` cuando exista, `ipAddress`,
  `reason` interno acotado, `dimension` y `retryAfterSeconds` en rate limit.
- **Nunca** se registran contraseña, hash, identificador de sesión, token CSRF,
  token de CAPTCHA, cookie ni el correo completo; no se registran cuerpos
  completos de petición/respuesta.
- 4xx se registran como `warn`, 5xx como `error`. Sin alertas en tiempo real
  (D-2).
- `docs/observability.md` se amplía con estos campos y eventos (ADR 0017).

## 13. Decisiones y ADRs

| ADR | Decisión | Motivo principal |
|---|---|---|
| 0013 | Sesión opaca persistida en servidor, sin caducidad y cookie persistente `SameSite=Lax` | Cumple P-2/D-3, logout/regeneración en servidor y escalabilidad horizontal |
| 0014 | Tabla `sessions` con hash del token, sesión anónima/autenticada y CSRF en sesión; migración reversible | Integridad en PostgreSQL; sin `expires_at` explícito; regeneración/invalidación atómicas |
| 0015 | Rate limiting de login en PostgreSQL (`login_attempts`), solo fallos, IP y correo independientes | Cumple P-4/OQ-1 sin estado en memoria ni dependencias nuevas |
| 0016 | Token CSRF de sincronización ligado a la sesión en cabecera `X-CSRF-Token` + `SameSite=Lax` | Cumple P-8; protege login y mutaciones; verificable en servidor |
| 0017 | Eventos de autenticación como logs estructurados sin alertas | Cumple P-7/D-2 con el logger existente, sin tabla de auditoría nueva |
| 0018 | Fallo de login único `401 LOGIN_FAILED` y verificación scrypt ficticia | Cumple P-1/RB-3/CA-2/3/4/6/19 y reduce enumeración por contenido y tiempo |

## 14. Prerrequisitos, riesgos y divergencias

### Prerrequisitos

- Aprobación de la Puerta 3a (arquitectura, ADR 0013–0018, contrato y plan).
- Migraciones de MOD-001 aplicadas (tabla `users` con `email` literal, hash y
  `status`); las de MOD-002 se ejecutan como paso explícito de despliegue, no al
  arrancar la API.
- Credenciales de Google reCAPTCHA (claves pública y secreta) para entornos no
  locales; `.env.example` sin secretos.
- Adaptadores reutilizables de MOD-001 (`ScryptPasswordHasher`,
  `GoogleRecaptchaVerifier`, `UserRepository`) disponibles.
- Diseño funcional (`docs/design/MOD-002-login.md`) y UX/UI aprobado en la
  Puerta 3b para las `TASK` de interfaz.

### Riesgos técnicos

| Riesgo | Impacto | Mitigación |
|---|---|---|
| Sesión sin caducidad (D-3) | Alto si se roba la cookie | `Secure`/`HttpOnly`/`SameSite=Lax`, HTTPS/HSTS, logout en servidor, revalidación de cuenta `activo`; riesgo aceptado por dcs |
| Caída o lentitud de Google reCAPTCHA | Alto (login no disponible) | Timeout 5 s, fail-closed (`503 CAPTCHA_UNAVAILABLE`), monitorización y reintento |
| Enumeración de cuentas por mensaje, código o tiempo | Medio | Respuesta única `401 LOGIN_FAILED`, rate limit antes de consultar cuenta, scrypt ficticio; CAPTCHA obligatorio |
| Carrera de concurrencia en el rate limit | Medio | Ventana de 15 min, advisory locks al registrar; revisar si se observa abuso (ADR 0015) |
| Bypass del rate limit por `X-Forwarded-For` falso | Alto | `trust proxy` explícito y limitado; IP de `req.ip` |
| Crecimiento de `sessions` y `login_attempts` | Bajo/Medio | Limpieza oportunista de anónimas > 24 h y de `login_attempts` > 24 h; índices de ventana |
| Robo de cookie por XSS | Alto | `HttpOnly`, CSP, sin `fetch` directo en componentes; logout y revalidación |
| Desincronización `openapi.yaml` / `/openapi.json` | Medio | Tarea de sincronización y prueba de contrato en CI |
| Descarte de la cookie por el navegador a los 400 días | Bajo | El usuario vuelve a iniciar sesión; no es caducidad de servidor |
| Ausencia de alertas en tiempo real (D-2) | Medio | Eventos estructurados consultables en Graylog; riesgo aceptado por dcs |

### Divergencias observadas

- No se detecta contradicción entre `SPEC-002` y la constitución. El uso de
  `401`/`403`/`429`/`503` responde a semántica HTTP estándar; la constitución
  §6.1 enumera códigos habituales y no prohíbe otros códigos estándar
  correctos (mismo criterio que en MOD-001).
- **Diferencia consciente con MOD-001:** el alta devuelve `422` con detalles
  por campo (incluido `CAPTCHA_INVALID`); el login devuelve siempre `401
  LOGIN_FAILED` genérico para cualquier fallo de campos, credenciales, cuenta
  `pending` o CAPTCHA, porque P-1/RB-3/CA-19 exigen el mismo mensaje. Queda
  documentado en ADR 0018 y en el contrato.
- **D-3** (sesión sin caducidad) es una desviación ya aceptada por dcs
  (2026-12-18) en `MOD-002`; no se reabre. **D-1** (sin MFA) y **D-2** (sin
  alertas en tiempo real) también están aceptadas.
- La ruta reservada a MOD-003 se concreta como `/forgot-password`; no existe
  contradicción con `SPEC-002`, que deja el valor exacto a Fase 3a.
- No se introduce ninguna dependencia estructural nueva; no se requiere
  excepción a la constitución §2.1.
