# Plan: SPEC-002

- **Aprobado por:** dcs · **Fecha:** 2026-12-18 (Puerta 3a)
- **Ampliación UX/UI:** pendiente · pendiente (Puerta 4; Puerta 3b aprobada por
  dcs el 2026-12-18 con UX/UI v1.3)

> Estado: **aprobado en la Puerta 3a** (dcs, 2026-12-18). Las `TASK` de
> implementación son las `TASK-001` a `TASK-016`. La **Puerta 3b** fue aprobada
> por dcs el 2026-12-18 con el UX/UI v1.3 conforme, y tras ella se añaden las
> `TASK` de interfaz `TASK-017` a `TASK-026`; estas `TASK` **se aprueban y
> publican con la Puerta 4**, todavía pendiente.
> Especificación: `specs/SPEC-002-login.md` (MOD-002, aprobada Puerta 2 por dcs
> el 2026-12-18). Arquitectura: `docs/architecture/MOD-002-login.md`. Contrato:
> `packages/contracts/openapi.yaml` (v0.4.0). ADRs: 0013–0018. Requisitos:
> `docs/requirements/MOD-002-login.md`. Reglas transversales:
> `docs/requirements/reglas-transversales.md` (RT-1 a RT-9).

## Estrategia

El orden de construcción sigue las dependencias de la arquitectura y minimiza
retrabajo:

1. **Contrato y constantes compartidas**: nombre de cookie, cabecera CSRF,
   duración máxima de la cookie (400 días) y rutas `/login` y
   `/forgot-password` se definen una vez en `packages/contracts` y los consumen
   API y frontend.
2. **Datos**: primero las dos migraciones (`sessions` y `login_attempts`),
   verificadas contra PostgreSQL real, antes de construir repositorios.
3. **Dominio y casos de uso** con puertos: `Session`, `GetOrCreateAuthSession`,
   `LoginUser` y `LogoutUser` se prueban con fakes; se reutilizan
   `UserRepository`, `PasswordHasher` (ADR 0006), `CaptchaVerifier` (ADR 0007)
   y `Logger` (ADR 0002) de MOD-001 sin adaptadores nuevos innecesarios.
4. **Adaptadores**: `PgSessionRepository`, `PgLoginRateLimiter`, generadores de
   tokens; sin dependencias nuevas.
5. **Borde HTTP, cookies, CSRF, middlewares reutilizables, configuración,
   transporte seguro y observabilidad** cierran el backend y sincronizan
   `/openapi.json` con el contrato.
6. **Medición de presupuestos** de rendimiento y accesibilidad (backend);
   **las tareas de interfaz `TASK-017` a `TASK-026`** se han añadido tras la
   Puerta 3b (UX/UI v1.3 aprobado por dcs el 2026-12-18) y se aprueban y
   publican con la Puerta 4, pendiente.

Las pruebas de integración, contrato, E2E, seguridad OWASP y la matriz de `CA`
son de la Fase 6 (`test-engineer`); este plan fija los criterios y presupuestos
que esa fase comprobará. Las pruebas unitarias de implementación son del
`implementer`, bajo `tests/` en ruta espejo.

## Tareas

| TASK | Qué | Depende de | Criterios que ayuda a cumplir | Terminado cuando |
|---|---|---|---|---|
| TASK-001 | Constantes del módulo en `packages/contracts`: `SESSION_COOKIE_NAME="dcs_session"`, `CSRF_HEADER_NAME="X-CSRF-Token"`, `SESSION_COOKIE_MAX_AGE_SECONDS=34560000`, rutas `/`, `/login` y `/forgot-password` y códigos `LOGIN_FAILED`/`CSRF_INVALID`; helpers puros de token (32 bytes `base64url`) y hash SHA-256 | — | SPEC-002 · REQ-008, REQ-010, REQ-016, REQ-021 · CA-13 | El paquete expone constantes y funciones puras tipadas con tests de longitud/alfabeto `base64url`, unicidad y hash SHA-256 determinista; la API y el frontend consumen las constantes sin literales duplicados; `pnpm lint && pnpm typecheck && pnpm test` en verde |
| TASK-002 | Migración `<timestamp>_create_sessions.js` con la tabla `sessions`, `UNIQUE` de `token_hash`, FK `user_id`, `CHECK` anónima/autenticada, sin `expires_at` ni índice sobre `user_id` (ADR 0013, 0014) | — | SPEC-002 · REQ-008, REQ-016, REQ-019, REQ-021 · CA-1, CA-8, CA-9, CA-10, CA-11 | Migración `up`/`down` aplicada y revertida 3 veces contra PostgreSQL real; filas de prueba ejercitan `NOT NULL`, `UNIQUE` (`sessions_token_hash_key`), FK `sessions_user_id_fkey` y `sessions_authentication_check` (rechaza usuario sin `authenticated_at` y viceversa); la tabla no tiene `expires_at`; no hay SQL fuera de migraciones/persistencia |
| TASK-003 | Migración `<timestamp>_create_login_attempts.js` con `login_attempts` e índices de ventana `idx_login_attempts_ip_address_created_at` y `idx_login_attempts_email_created_at_partial` (ADR 0015) | — | SPEC-002 · REQ-009, REQ-015 · CA-7 | Migración `up`/`down` aplicada y revertida 3 veces contra PostgreSQL real; `email` admite `NULL` y conserva literal mayúsculas/espacios; los dos índices existen y están justificados por las consultas de ventana; se documenta la limpieza de filas > 24 h |
| TASK-004 | Dominio: agregado `Session` (anónima/autenticada), value objects `SessionToken`/`CsrfToken` y errores tipados (`InvalidCredentialsError`, `AccountNotActiveError`, `CsrfTokenInvalidError`, `SessionNotFoundError`, `LoginValidationError`) | TASK-001 | SPEC-002 · REQ-003, REQ-004, REQ-006, REQ-008, REQ-016, REQ-021 · CA-1, CA-5, CA-10, CA-11 | Tests unitarios de invariantes: una sesión nunca es anónima y autenticada a la vez; autenticar regenera `tokenHash` y `csrfToken` y fija `authenticatedAt`; comparación de correo literal (sin `trim` ni `toLowerCase`); errores de dominio sin conocimiento de HTTP; `domain/` no importa Zod, Express, `pg` ni Winston (ESLint) |
| TASK-005 | Caso de uso `GetOrCreateAuthSession` con puertos `SessionRepository`, `SessionTokenGenerator`, `CsrfTokenGenerator`, `Clock` | TASK-004 | SPEC-002 · REQ-016, REQ-021 · CA-10, CA-11 | Tests con fakes: sin cookie o con cookie desconocida crea sesión anónima y devuelve `csrfToken` y cookie; con sesión anónima válida devuelve el mismo `csrfToken` sin crear otra; con sesión autenticada de cuenta `activo` devuelve `authenticated: true`; con sesión autenticada de cuenta no `activo` la borra y crea anónima; no crea sesión autenticada; limpia sesiones anónimas > 24 h |
| TASK-006 | Caso de uso `LoginUser`: CSRF, rate limit, CAPTCHA en servidor, búsqueda literal, estado `activo`, verificación de contraseña con hash ficticio para igualar tiempos, regeneración de sesión y eventos (ADR 0013, 0015, 0016, 0017, 0018) | TASK-004, TASK-005 | SPEC-002 · REQ-001–REQ-009, REQ-013, REQ-014, REQ-015, REQ-016, REQ-020, REQ-021 · CA-1, CA-2, CA-3, CA-4, CA-5, CA-6, CA-7, CA-10, CA-12, CA-15, CA-19 | Tests con fakes: éxito crea sesión autenticada nueva y borra la anónima (id y CSRF distintos), no resetea fallos y emite `auth_login_succeeded`; contraseña incorrecta, correo inexistente, cuenta `pending`, CAPTCHA inválido/ausente y campos ausentes producen todos `InvalidCredentialsError` genérico sin crear sesión; correo con mayúsculas/espacios no coincide; `CaptchaVerifier` recibe el token y se invoca antes de consultar `findByEmail`; CAPTCHA no disponible lanza `CaptchaProviderUnavailableError` sin consumir intento; CSRF inválido lanza `CsrfTokenInvalidError` sin consumir intento; cada fallo registra intento (IP y correo literal si existe) y evento con `reason`; ningún log contiene contraseña, hash, token ni correo completo |
| TASK-007 | Caso de uso `LogoutUser`: valida sesión y CSRF, borra solo la sesión actual, limpia cookie y registra `auth_logout_succeeded` | TASK-004, TASK-005 | SPEC-002 · REQ-019, REQ-021 · CA-9, CA-11 | Tests con fakes: logout con sesión válida y CSRF válido borra solo esa sesión (otras del mismo usuario permanecen) y marca limpieza de cookie; sin CSRF o con token incorrecto lanza `CsrfTokenInvalidError` y no borra; sin sesión válida responde idempotente 204 sin error; la cookie anterior ya no resuelve sesión |
| TASK-008 | Adaptador `PgSessionRepository`: crear, buscar por `token_hash`, borrar por hash/id y limpiar anónimas > 24 h; SQL parametrizado; transacción de regeneración | TASK-002, TASK-005, TASK-006, TASK-007 | SPEC-002 · CA-1, CA-8, CA-9, CA-10 | La misma suite de contrato que los fakes pasa contra PostgreSQL real; `findByTokenHash` no encuentra sesiones borradas; la regeneración deja exactamente una sesión autenticada y ninguna anónima previa; el `DELETE` de logout no afecta a otras filas del usuario; todo el SQL es parametrizado y vive en `infrastructure/persistence/` |
| TASK-009 | Puerto `LoginRateLimiter` y adaptador `PgLoginRateLimiter`: ventana de 15 min, 5 fallos por IP y 5 por correo independientes, solo fallos, sin reinicio por éxito, `Retry-After` y advisory locks (ADR 0015) | TASK-003, TASK-006 | SPEC-002 · REQ-009, REQ-015 · CA-7 | La suite de contrato contra PostgreSQL real verifica: el sexto intento en la ventana se rechaza por IP y por correo por separado; un éxito no elimina fallos; tras 15 min se permite de nuevo; un fallo sin correo solo cuenta IP; se calcula `Retry-After`; dos fallos concurrentes no dejan la cuenta por debajo del límite sin registrar; limpieza de filas > 24 h |
| TASK-010 | Generadores `NodeSessionTokenGenerator`/`NodeCsrfTokenGenerator` y reutilización de `ScryptPasswordHasher` y `GoogleRecaptchaVerifier` de MOD-001; verificación scrypt ficticia con parámetros de ADR 0006 | TASK-004 | SPEC-002 · REQ-005, REQ-013, REQ-014, REQ-016 · CA-1, CA-6, CA-15 | Tests: dos tokens de sesión y dos CSRF son distintos y de 43 caracteres `base64url`; el hash de sesión es SHA-256 hexadecimal; `verify` del hasher existente acepta la contraseña correcta y rechaza otra; la verificación ficticia usa los mismos parámetros y no lanza; no se añade ninguna dependencia nueva al `package.json` |
| TASK-011 | Endpoints HTTP `GET /api/v1/auth/session`, `POST /api/v1/auth/login`, `POST /api/v1/auth/logout`, middleware de rate limit, cookie helper, esquemas Zod, mapeo de errores §11 y sincronización de `openapi.yaml` con `/openapi.json` | TASK-006, TASK-007, TASK-008, TASK-009, TASK-010 | SPEC-002 · REQ-001–REQ-009, REQ-014–REQ-021 · CA-1, CA-2, CA-3, CA-4, CA-5, CA-6, CA-7, CA-9, CA-10, CA-11, CA-19 | Pruebas HTTP (supertest): todos los códigos y `error.code` del contrato; todas las causas de fallo de login devuelven exactamente el mismo cuerpo `401 LOGIN_FAILED` con `details: []` y sin `Set-Cookie` autenticada; CSRF ausente/incorrecto → `403 CSRF_INVALID`; 429 con `Retry-After`; 503 `CAPTCHA_UNAVAILABLE`; 400 JSON mal formado; 413 cuerpo grande; cookie de sesión emitida en `GET /auth/session` y en login con `Secure`, `HttpOnly`, `SameSite=Lax`, `Max-Age=34560000`; login invalida la sesión anónima previa (identificador distinto); logout limpia la cookie (`Max-Age=0`); `Cache-Control: no-store` en respuestas de autenticación; `/openapi.json` sirve un documento equivalente a `packages/contracts/openapi.yaml`; no se rompen los endpoints de MOD-001 |
| TASK-012 | Middlewares reutilizables `requireSession` y `requireCsrf` para módulos privados (MOD-004 a MOD-008), con revalidación de cuenta `activo` y comparación de CSRF en tiempo constante | TASK-008, TASK-011 | SPEC-002 · REQ-012, REQ-021 · CA-11, CA-18 | Tests: sin cookie o con cookie inválida/borrada → rechazo 401; sesión de cuenta `pending`/no activa → rechazo; sesión válida → expone `req.auth = { userId, sessionId }` sin el token; métodos `POST`/`PUT`/`PATCH`/`DELETE` sin `X-CSRF-Token` válido → `403 CSRF_INVALID`, con token válido → continúa; `GET` no exige CSRF; un test de contrato verifica las cabeceras sin exponer tokens |
| TASK-013 | Configuración de entorno y composition root: `COOKIE_SECURE` (obligatorio true fuera de `local`/`test`), `TRUST_PROXY` reutilizado, cableado de sesiones/rate limit y reCAPTCHA; `.env.example` sin valores reales | TASK-008, TASK-009, TASK-010, TASK-011 | SPEC-002 · REQ-017 · CA-16 | `parseEnv` falla rápido si `COOKIE_SECURE=false` fuera de `local`/`test` o faltan claves de reCAPTCHA obligatorias fuera de `test`; `.env.example` actualizado sin secretos; el contenedor inyecta adaptadores reales y permite fakes en test; no hay secretos por defecto inseguros en producción; tests de entorno en verde |
| TASK-014 | Observabilidad de autenticación: eventos estructurados `auth_login_succeeded`, `auth_login_failed`, `auth_rate_limit_exceeded`, `auth_logout_succeeded`, `auth_csrf_rejected` con `userId`, `ipAddress`, `reason`, `dimension`, `retryAfterSeconds` y `requestId` (ADR 0017; `docs/observability.md` §5.1) | TASK-006, TASK-007, TASK-011 | SPEC-002 · REQ-020 · CA-12 | Tests verifican que cada intento exitoso/fallido y cada disparo de rate limit emite el evento correcto con nivel `info`/`warn` y campos esperados; contraseña, hash, token de sesión, token CSRF, token de CAPTCHA, cookie y correo completo no aparecen en ningún log; 4xx `warn`, 5xx `error`; no se emiten alertas en tiempo real |
| TASK-015 | Transporte seguro y cabeceras para autenticación: HTTPS/TLS 1.2+, HSTS, cabeceras de seguridad, CSP con orígenes de reCAPTCHA, CORS restringido, límite de cuerpo 100 KB y `Cache-Control: no-store` | TASK-011, TASK-013 | SPEC-002 · REQ-017, REQ-018 · CA-16 | Configuración de borde/proxy versionada; HTTP redirige a HTTPS; TLS < 1.2 rechazado; respuestas HTTPS incluyen `Strict-Transport-Security`; cabeceras `nosniff`/frame/referrer y CSP con orígenes de reCAPTCHA; CORS restringido; `Cache-Control: no-store` en `/api/v1/auth/*`; evidencia de comprobación automatizada en el repositorio |
| TASK-016 | Medición reproducible de presupuestos de rendimiento de la API (login, session, logout, rate limit, consultas por login) con PostgreSQL real y CAPTCHA simulado | TASK-011, TASK-013 | SPEC-002 · CA-1, CA-6, CA-7, CA-16 | Script/prueba de rendimiento reporta p95/p99 de login interno y extremo a extremo, latencia de `/auth/session` y `/auth/logout`, consultas por login (≤ 7, sin N+1) y rate limit; los resultados cumplen los presupuestos de §Presupuestos de rendimiento o se documenta desviación; el informe se adjunta como evidencia para Fase 6 |
| TASK-017 | Base del frontend del módulo: tokens CSS de `docs/design/prototypes/system.md` v1.3 con los mismos nombres y valores, contenedor público/layout responsivo, rutas `/login`, `/` (P-04) y `/forgot-password` reservada (sin pantalla), control global de idioma `es`/`en` y carga diferida de rutas | TASK-001 | SPEC-002 · REQ-010, REQ-011 · CA-1, CA-8, CA-9, CA-13, CA-14 · US-001, US-005, US-006 | Tokens de `system.md` v1.3 declarados en `apps/web` con nombres y valores idénticos; sin colores literales fuera de tokens ni `box-shadow`; rutas registradas con carga diferida; `/forgot-password` no implementa lógica ni pantalla; layout sin scroll horizontal a 320 px y objetivos ≥ 44×44 px; `lang` y control global de idioma es/en operativos; se implementa con componentes React y tokens, sin copiar DOM/CSS incrustado de los prototipos; `pnpm lint && pnpm typecheck && pnpm test` en verde |
| TASK-018 | Servicio de API de autenticación en `services/` (sin `fetch` en componentes), tipado y con `AbortController`: `getSession`, `login`, `logout` con `credentials: "include"`, `X-CSRF-Token`, actualización del token tras login, reintento único de `403 CSRF_INVALID` reobteniendo `GET /auth/session`, y traducción por `error.code` (nunca `message`) | TASK-011, TASK-017 | SPEC-002 · REQ-001–REQ-009, REQ-014, REQ-016, REQ-019, REQ-021 · CA-1, CA-2, CA-3, CA-4, CA-5, CA-6, CA-7, CA-9, CA-11, CA-19 · US-001, US-002, US-003, US-004, US-007 | El servicio expone `getSession`, `login` y `logout` tipados y abortables; ningún componente llama a `fetch`; tests unitarios con respuesta HTTP simulada verifican cookie/`credentials: "include"`, cabecera `X-CSRF-Token`, regeneración del token tras login, reintento único de `403 CSRF_INVALID` y mapeo de todos los códigos (`LOGIN_FAILED`, `RATE_LIMIT_EXCEEDED`, `CAPTCHA_UNAVAILABLE`, `CSRF_INVALID`, `PAYLOAD_TOO_LARGE`, `BAD_REQUEST`, `INTERNAL_ERROR` y fallo de red) sin mostrar `error.message` |
| TASK-019 | Recursos i18n `es`/`en` del módulo con todas las claves literales de la tabla de textos del diseño funcional (`login-*`, `login-error-*`, `login-authenticated-*`, `login-logged-out`, `logout-*`), `document.title` y atributo `lang`; reutiliza el control global de idioma sin añadir opción propia en el formulario | TASK-017 | SPEC-002 · REQ-011 · CA-13, CA-14 · US-005, US-006 | Diccionarios completos es/en con las mismas claves y literales del diseño; tests verifican cada clave y ausencia de textos de interfaz fuera de i18n; `document.documentElement.lang` y `document.title` cambian con el idioma activo |
| TASK-020 | Widget/CAPTCHA reCAPTCHA v2 en cliente para P-01: estados sin resolver, superado en cliente, expirado/rechazado con reinicio, no disponible (`503`), script no cargado (`login-captcha-load-error`), etiqueta `login-captcha-label`, alternativa accesible de audio (`captcha-audio`), estado anunciado y completable solo con teclado; clave `VITE_RECAPTCHA_SITE_KEY` | TASK-017, TASK-018, TASK-019 | SPEC-002 · REQ-005, REQ-006, REQ-014 · CA-1, CA-6 · US-002, US-003 | Todos los estados del widget representados y el widget se reinicia tras `401 LOGIN_FAILED` y `503 CAPTCHA_UNAVAILABLE` para obtener token nuevo; el envío no se bloquea sin token (el servidor decide); la clave se lee de entorno; tests unitarios con script/widget simulado cubren estados, alternativa de audio, teclado y anuncio en región viva |
| TASK-021 | P-01 Login `/login`: formulario y todos los estados del diseño funcional (bootstrap con `login-bootstrap-loading` y botón deshabilitado; inicial con campos, mostrar/ocultar contraseña con `aria-pressed`, sin validación por campo, correo sin `trim`/`toLowerCase`, sin «recordarme» ni aviso de caducidad; envío vacío → genérico; carga `login-submit-loading` con controles no editables y región viva; `401 LOGIN_FAILED` → `login-error-generic` único con foco en la alerta; `429` → `login-error-rate-limit`; `503` → `login-error-captcha-unavailable`; `403` tras reintento → `login-error-session`; red → `login-error-network`; `400`/`413`/`500` → `login-error-unexpected`; éxito con nuevo `csrfToken` y navegación a `/`), conservando correo y vaciando contraseña/reiniciando CAPTCHA en los fallos indicados | TASK-017, TASK-018, TASK-019, TASK-020 | SPEC-002 · REQ-001–REQ-009, REQ-011, REQ-014, REQ-015, REQ-019, REQ-021 · CA-1, CA-2, CA-3, CA-4, CA-5, CA-6, CA-7, CA-8, CA-11, CA-14, CA-19 · US-001, US-002, US-003, US-004, US-006 | Tests unitarios de UI bajo `tests/` en ruta espejo cubren cada estado y transición, el foco en la alerta, el mismo literal `login-error-generic` para todos los fallos, la conservación del correo literal, el vaciado de contraseña, el reinicio del CAPTCHA, las regiones vivas `role="alert"`/`role="status"`, la ausencia de «recordarme»/caducidad y el enlace a `/forgot-password` presente en todos los estados; textos es/en y `lang` correctos; no se muestra `error.message` |
| TASK-022 | P-02 control de cierre de sesión reutilizable (para P-04 y P-01b): estados inicial, carga `logout-loading` con región viva, error `logout-error` en `role="alert"` con foco y reintento, éxito `204` que descarta el CSRF en memoria y navega a `/login` mostrando `login-logged-out`; `403 CSRF_INVALID` reintenta una vez reobteniendo CSRF; sin «cerrar sesión en todos los dispositivos» | TASK-017, TASK-018, TASK-019 | SPEC-002 · REQ-019, REQ-021 · CA-9, CA-11, CA-14 · US-007 | Tests unitarios con servicio simulado cubren inicial/carga/error/éxito, reintento único de `403`, foco y anuncio en región viva, limpieza del estado cliente y navegación a `/login`; no existe control ni texto de cierre global; el control es operable por teclado y objetivo ≥ 44×44 px |
| TASK-023 | P-04 página raíz autenticada provisional `/`: comprobación inicial con `GET /api/v1/auth/session`, página deliberadamente en blanco sin encabezado, navegación, textos de producto ni contenido privado; sin sesión o error de comprobación redirige a `/login`; con `authenticated: true` muestra y enfoca el único botón «Cerrar sesión» (P-02) con sus estados y errores | TASK-017, TASK-018, TASK-019, TASK-022 | SPEC-002 · REQ-012, REQ-019 · CA-1, CA-9, CA-11, CA-14, CA-18 · US-001, US-007 | Tests unitarios: sin sesión o error de `GET /auth/session` navega a `/login`; con sesión válida solo existe el botón `logout-button` visible y enfocado, sin otros textos, enlaces ni controles (salvo control global de idioma si lo aporta el contenedor); carga/error/éxito de logout según P-02; no se añade contenido de módulos privados |
| TASK-024 | P-01b estado autenticado en `/login`: cuando el bootstrap devuelve `authenticated: true` muestra el panel `login-authenticated-title` / `login-authenticated-body` con «Continuar a la plataforma» → `/`, control «Cerrar sesión» (P-02) y enlace a `/forgot-password`, sin formulario; estado `login-logged-out` en `role="status"` tras logout; foco en el encabezado | TASK-017, TASK-018, TASK-019, TASK-022 | SPEC-002 · REQ-008, REQ-010, REQ-019 · CA-1, CA-8, CA-9, CA-11, CA-13, CA-14, CA-18 · US-001, US-005, US-006, US-007 | Tests unitarios: `authenticated: false` muestra P-01; `authenticated: true` muestra solo P-01b con destino `/`, logout (carga/error/éxito) y enlace de recuperación; foco en encabezado y anuncio `role="status"`; `login-logged-out` visible y enfocado tras logout; en es/en con `lang` correcto |
| TASK-025 | P-03 enlace a recuperación: `login-forgot-link` → `/forgot-password` visible siempre en P-01 (todos los estados) y en P-01b, localizado es/en, operable por teclado y con objetivo ≥ 44×44 px; MOD-002 no implementa lógica ni pantalla de recuperación | TASK-019, TASK-021, TASK-024 | SPEC-002 · REQ-010 · CA-13, CA-14 · US-005, US-006 | Tests unitarios recorren todos los estados de P-01 y P-01b y verifican que el enlace está presente, apunta a `/forgot-password` (constante compartida), tiene texto es/en y es accesible por teclado; la app no registra lógica ni pantalla de recuperación en `/forgot-password` |
| TASK-026 | Pruebas unitarias de UI del módulo bajo `tests/` en ruta espejo y medición del presupuesto frontend: estados, errores, textos es/en, atributos de accesibilidad, servicio de API, CAPTCHA simulado, P-01/P-01b/P-02/P-03/P-04; informe del chunk de ruta | TASK-018, TASK-019, TASK-020, TASK-021, TASK-022, TASK-023, TASK-024, TASK-025 | SPEC-002 · REQ-001–REQ-011, REQ-014, REQ-015, REQ-019, REQ-021 · CA-1, CA-2, CA-3, CA-4, CA-5, CA-6, CA-7, CA-8, CA-9, CA-11, CA-13, CA-14, CA-18, CA-19 · US-001–US-007 | La suite unitaria de UI vive bajo `tests/` en ruta espejo, pasa en `pnpm test` y cubre servicios, componentes, i18n y estados accesibles de P-01, P-01b, P-02, P-03 y P-04; el build reporta el chunk de la ruta ≤ 150 KB gzip; no incluye pruebas de integración, contrato, E2E ni conformidad visual (axe-core), que son del `test-engineer` en la Fase 6; Lighthouse móvil queda fuera del alcance de MOD-002 por decisión P-9 (dcs, 2026-12-18) y no forma parte de esta tarea ni de la verificación |

### Trazabilidad de decisiones del propietario (P-1 a P-9, OQ-1, OQ-2)

| Decisión | Contrato (`packages/contracts/openapi.yaml`) | Arquitectura | ADR | TASK |
|---|---|---|---|---|
| P-1 / RB-3 mensaje genérico único | `401 LOGIN_FAILED` idéntico para todos los fallos; descripciones de `login` | §4.2, §5.1, §8 | 0018 | TASK-004, TASK-006, TASK-011, TASK-018, TASK-019, TASK-021, TASK-026 |
| P-2 / D-3 sesión sin caducidad, sin «recordarme» | `LoginResponse`, cookie `Max-Age=34560000`; sin caducidad de servidor | §3.1, §4.1–4.3, §5, §6, §9, §10 | 0013, 0014 | TASK-002, TASK-004, TASK-005, TASK-008, TASK-011, TASK-021, TASK-023, TASK-024, TASK-026 |
| P-3 logout actual, sin cierre global | `POST /api/v1/auth/logout` 204; descripción | §4.3, §5 | 0013, 0014 | TASK-004, TASK-007, TASK-008, TASK-011, TASK-022, TASK-023, TASK-024, TASK-026 |
| P-4 / OQ-1 5 fallos/15 min IP y correo independientes, sin reinicio ni bloqueo permanente | `429 RATE_LIMIT_EXCEEDED` + `Retry-After`; descripción | §3.2, §4.2, §7.2 | 0015 | TASK-003, TASK-006, TASK-009, TASK-011, TASK-018, TASK-019, TASK-021, TASK-026 |
| P-5 / RT-9 correo literal | `LoginRequest.email` literal; descripción | §3.2, §4.2 | 0018 (y 0012 de MOD-001) | TASK-004, TASK-006, TASK-011, TASK-021, TASK-026 |
| P-6 enlace a ruta reservada MOD-003 | `GET /auth/session` no implementa recuperación; ruta `/forgot-password` en arquitectura/constantes | §2.3 | — | TASK-001, TASK-017, TASK-019, TASK-024, TASK-025, TASK-026 |
| P-7 / D-2 registro estructurado sin alertas | Sin endpoint; eventos en observabilidad | §12 | 0017 | TASK-006, TASK-007, TASK-014 |
| P-8 regeneración de id y CSRF en login y operaciones con cambio de estado | `securitySchemes` `sessionCookie` + `csrfToken`; `403 CSRF_INVALID`; nuevo `csrfToken` en `LoginResponse` | §4.2, §4.4, §5, §8 | 0013, 0016 | TASK-004, TASK-005, TASK-006, TASK-007, TASK-011, TASK-012, TASK-018, TASK-019, TASK-021, TASK-022, TASK-024, TASK-026 |
| OQ-2 cookie persistente | `Set-Cookie` `Max-Age=34560000; Expires=<400 días>` | §2.3, §5, §8 | 0013 | TASK-004, TASK-005, TASK-011, TASK-017, TASK-026 |
| P-9 Lighthouse móvil fuera del alcance de MOD-002 | Sin cambio de contrato; presupuestos frontend vigentes: chunk de ruta ≤ 150 KB gzip e interacción de formulario ≤ 100 ms | §9 (`docs/architecture/MOD-002-login.md`) | — | TASK-026 (sin Lighthouse); Fase 6 no lo exige |

**P-9 — decisión del propietario (dcs, 2026-12-18):** se retira el presupuesto
Lighthouse móvil (LCP ≤ 2,5 s, CLS ≤ 0,1, INP ≤ 200 ms) del alcance de MOD-002 y
no se tendrá en cuenta. **Motivo:** no hay herramienta Lighthouse ni entorno
móvil controlado en la Fase 6. **Riesgo residual:** el rendimiento percibido de
carga (LCP/CLS/INP) no queda medido en MOD-002; se mantienen el chunk de ruta
≤ 150 KB gzip, la interacción de formulario ≤ 100 ms, la accesibilidad y la
conformidad visual. No modifica requisitos ni criterios `CA` de `SPEC-002`.

### Cobertura de criterios `CA` por tarea

| CA | TASK que la cubre (implementación e interfaz) |
|---|---|
| CA-1 | TASK-004, 005, 006, 008, 009, 010, 011, 013, 016, 017, 018, 019, 020, 021, 023, 024, 026 |
| CA-2 | TASK-006, 011, 018, 021, 026 |
| CA-3 | TASK-006, 011, 018, 021, 026 |
| CA-4 | TASK-006, 011, 018, 021, 026 |
| CA-5 | TASK-004, 006, 011, 021, 026 |
| CA-6 | TASK-006, 010, 011, 016, 018, 019, 020, 021, 026 |
| CA-7 | TASK-003, 006, 009, 011, 016, 018, 021, 026 |
| CA-8 | TASK-002, 005, 008, 011, 017, 021, 023, 024, 026 |
| CA-9 | TASK-002, 007, 008, 011, 017, 018, 022, 023, 024, 026 |
| CA-10 | TASK-002, 004, 005, 006, 008, 011 (sin representación directa en pantalla; ver `docs/design/MOD-002-login.md`) |
| CA-11 | TASK-002, 004, 005, 006, 007, 011, 012, 018, 021, 022, 023, 024, 026 |
| CA-12 | TASK-006, 007, 011, 014 (sin representación directa en pantalla) |
| CA-13 | TASK-001, 017, 019, 021, 024, 025, 026 |
| CA-14 | TASK-017, 019, 021, 022, 023, 024, 025, 026 |
| CA-15 | TASK-006, 010 (sin representación directa en pantalla) |
| CA-16 | TASK-013, 015, 016 (sin representación directa en pantalla) |
| CA-17 | Fase 6 (verificación de seguridad OWASP); TASK-015 como base técnica |
| CA-18 | TASK-012, 023, 024, 026 |
| CA-19 | TASK-006, 011, 018, 021, 026 |

`REQ-010` (enlace) y `REQ-011` (idiomas) quedan cubiertos por `CA-13` y
`CA-14`, que se implementan en las tareas de interfaz `TASK-017`, `TASK-019`,
`TASK-021`, `TASK-022`, `TASK-023`, `TASK-024`, `TASK-025` y `TASK-026`.

### Cobertura US → TASK

| US | CA | TASK que la cubre |
|---|---|---|
| US-001 | CA-1 | TASK-004, TASK-005, TASK-006, TASK-008, TASK-009, TASK-010, TASK-011, TASK-013, TASK-016, TASK-017, TASK-018, TASK-019, TASK-020, TASK-021, TASK-023, TASK-024, TASK-026 |
| US-002 | CA-6 | TASK-006, TASK-010, TASK-011, TASK-016, TASK-018, TASK-019, TASK-020, TASK-021, TASK-026 |
| US-003 | CA-2, CA-3, CA-4, CA-6, CA-19 | TASK-006, TASK-011, TASK-018, TASK-019, TASK-021, TASK-026 |
| US-004 | CA-7 | TASK-003, TASK-006, TASK-009, TASK-011, TASK-016, TASK-018, TASK-019, TASK-021, TASK-026 |
| US-005 | CA-13 | TASK-001, TASK-017, TASK-019, TASK-024, TASK-025, TASK-026 |
| US-006 | CA-14 | TASK-017, TASK-019, TASK-021, TASK-022, TASK-023, TASK-024, TASK-025, TASK-026 |
| US-007 | CA-9 | TASK-002, TASK-007, TASK-008, TASK-011, TASK-017, TASK-019, TASK-022, TASK-023, TASK-024, TASK-026 |

## Presupuestos de rendimiento

Verificables en Fase 6 con PostgreSQL real y proveedores externos simulados.
Los tiempos de Google reCAPTCHA se miden aparte de su timeout configurado.

| Métrica | Presupuesto |
|---|---|
| `POST /api/v1/auth/login` interno (sin CAPTCHA) | p95 ≤ 800 ms; p99 ≤ 1,5 s |
| `POST /api/v1/auth/login` extremo a extremo con CAPTCHA simulado ≤ 1 s | p95 ≤ 2,5 s |
| `GET /api/v1/auth/session` | p95 ≤ 100 ms |
| `POST /api/v1/auth/logout` | p95 ≤ 100 ms |
| Rate limit: consulta + inserción de fallo | p95 ≤ 50 ms |
| Búsqueda de sesión por `token_hash` y usuario por correo | p95 ≤ 20 ms (índices únicos) |
| Verificación scrypt (ADR 0006) | Presupuesto de referencia ≤ 250 ms/hash en entorno de referencia. **Desviación aceptada P-1 de MOD-001 (dcs, 2026-12-17):** en el entorno local se acepta la medición observada (~346–424 ms/hash); el hash ficticio usa los mismos parámetros |
| Timeout de verificación de CAPTCHA | ≤ 5 s; fail-closed |
| Consultas por login | ≤ 7, sin N+1 |
| Frontend (`TASK-017` a `TASK-026`) | chunk de la ruta ≤ 150 KB gzip; interacción de formulario ≤ 100 ms |
| Frontend — Lighthouse móvil (LCP ≤ 2,5 s, CLS ≤ 0,1, INP ≤ 200 ms) | **Fuera del alcance de MOD-002 por decisión P-9 (dcs, 2026-12-18):** no se exige ni se mide en Fase 6 |

Decisión del propietario **P-9** (dcs, 2026-12-18): se retira el presupuesto
Lighthouse móvil (LCP ≤ 2,5 s, CLS ≤ 0,1, INP ≤ 200 ms) del alcance de MOD-002 y
no se tendrá en cuenta. Motivo: no hay herramienta Lighthouse ni entorno móvil
controlado en la Fase 6. Riesgo residual: el rendimiento percibido de carga
(LCP/CLS/INP) no queda medido en MOD-002; se mantienen el chunk de ruta
≤ 150 KB gzip, la interacción de formulario ≤ 100 ms, la accesibilidad y la
conformidad visual.

## Presupuestos de accesibilidad

Objetivo WCAG 2.1 AA (constitución §13). La revisión de conformidad de la
Puerta 3b fue **conforme** (2026-12-18); la conformidad visual/accesibilidad se
verifica en Fase 6. El presupuesto Lighthouse móvil (LCP/CLS/INP) queda fuera
del alcance de MOD-002 por decisión P-9 (dcs, 2026-12-18).

| Criterio | Presupuesto verificable |
|---|---|
| Axe-core | 0 violaciones críticas o serias en la pantalla de Login y todos sus estados |
| Contraste | ≥ 4,5:1 texto normal; ≥ 3:1 controles, focos e interfaz; pares declarados en `docs/design/prototypes/system.md` |
| Teclado | Recorrido completo Tab/Shift+Tab, activación Enter/Espacio, foco visible y sin trampas (incluido CAPTCHA y enlace a recuperación) |
| Formulario | `label` asociado; error general en región viva (`role="alert"`/`aria-live`) y no comunicado solo por color; mismo mensaje genérico en todos los fallos |
| CAPTCHA | Alternativa accesible (audio); estado anunciado; login completable sin ratón |
| Enlace a MOD-003 | Enlace `/forgot-password` siempre presente, operable por teclado y localizado `es`/`en` |
| Reflow y táctil | Sin scroll horizontal a 320 px; objetivos interactivos ≥ 44×44 px |
| Movimiento | Respeta `prefers-reduced-motion` |
| Idiomas | Español e inglés (CA-14) con `lang` correcto |
| Sin «recordarme» | El formulario no ofrece esa opción ni equivalente (CA-8) |

## Ampliación UX/UI (Puerta 3b)

La **Puerta 3b** fue aprobada por `dcs` el **2026-12-18** con el depósito
UX/UI **v1.3** conforme (`docs/design/prototypes/README.md`,
`docs/design/prototypes/system.md` v1.3 y prototipos `login.html` y
`root.html`). El diseño funcional es `docs/design/MOD-002-login.md`; prevalecen
el diseño funcional y el sistema visual sobre los prototipos y no se copia
DOM/CSS incrustado de estos.

Las `TASK-017` a `TASK-026` añadidas arriba se **aprueban y publican con la
Puerta 4**, todavía pendiente; no se registra aprobación de publicación en este
cambio. Cubren todas las pantallas y elementos aprobados sin añadir pantallas
fuera de alcance: no hay recuperación de contraseña ni contenido de módulos
privados.

| Pantalla / artefacto | TASK que lo cubre |
|---|---|
| P-01 Inicio de sesión (`/login`) y estados es/en | TASK-017, TASK-018, TASK-019, TASK-020, TASK-021, TASK-025, TASK-026 |
| P-01b Estado autenticado en `/login` | TASK-017, TASK-018, TASK-019, TASK-022, TASK-024, TASK-025, TASK-026 |
| P-02 Cierre de sesión (control en P-04 y P-01b) | TASK-018, TASK-019, TASK-022, TASK-023, TASK-024, TASK-026 |
| P-03 Enlace a `/forgot-password` | TASK-017, TASK-019, TASK-021, TASK-024, TASK-025, TASK-026 |
| P-04 Página raíz autenticada provisional (`/`, en blanco con solo logout) | TASK-017, TASK-018, TASK-019, TASK-022, TASK-023, TASK-026 |
| Sistema visual v1.3 en CSS de la app | TASK-017, TASK-026 |
| Servicio de API con cookie/`credentials`, CSRF y manejo de códigos | TASK-018, TASK-026 |
| Widget reCAPTCHA y alternativa accesible | TASK-020, TASK-021, TASK-026 |
| Textos i18n `es`/`en` | TASK-019, TASK-021, TASK-022, TASK-023, TASK-024, TASK-025, TASK-026 |
| Pruebas unitarias de UI bajo `tests/` | TASK-018, TASK-020, TASK-021, TASK-022, TASK-023, TASK-024, TASK-025, TASK-026 |

Las pruebas de integración, contrato, E2E y la verificación de conformidad
visual/accesibilidad (axe-core, contraste) son del `test-engineer` en la Fase 6,
no de las `TASK` de interfaz. Lighthouse móvil (LCP/CLS/INP) queda fuera del
alcance de MOD-002 por decisión P-9 (dcs, 2026-12-18) y no se exige en Fase 6.

## Prerrequisitos

- Puerta 3a aprobada (arquitectura, ADR 0013–0018, contrato v0.4.0 y este
  plan). No hay dependencias estructurales nuevas que aprobar.
- Migraciones de MOD-001 aplicadas (`users` con correo literal, hash y estado);
  migraciones de MOD-002 ejecutadas como paso explícito de despliegue.
- Adaptadores reutilizables de MOD-001 disponibles (`ScryptPasswordHasher`,
  `GoogleRecaptchaVerifier`, `UserRepository`).
- Credenciales de Google reCAPTCHA para entornos no locales; `.env.example` sin
  secretos.
- Diseño funcional `docs/design/MOD-002-login.md` y UX/UI v1.3 aprobado en la
  Puerta 3b (dcs, 2026-12-18) para las `TASK` de interfaz `TASK-017` a
  `TASK-026`.
- Aprobación de la Puerta 4 para aprobar y publicar las tareas de interfaz en
  Taiga (pendiente).
- PostgreSQL real para migraciones y pruebas de integración.

## Riesgos

| Riesgo | Impacto | Mitigación |
|---|---|---|
| Sesión sin caducidad (D-3) secuestrada | Alto | `Secure`/`HttpOnly`/`SameSite=Lax`, HTTPS/HSTS, logout en servidor, revalidación de cuenta `activo`; riesgo aceptado por dcs |
| Indisponibilidad o lentitud de Google reCAPTCHA | Alto | Timeout 5 s, fail-closed (`503 CAPTCHA_UNAVAILABLE`), monitorización y reintento |
| Enumeración de cuentas por mensaje, código o tiempo | Medio | Respuesta única `401 LOGIN_FAILED`, rate limit antes de consultar cuenta, scrypt ficticio, CAPTCHA obligatorio |
| Carrera de concurrencia en el rate limit | Medio | Ventana de 15 min, advisory locks al registrar fallo; revisar si se observa abuso |
| Bypass del rate limit por `X-Forwarded-For` falso | Alto | `trust proxy` explícito y limitado; IP de `req.ip` |
| Crecimiento de `sessions` y `login_attempts` | Bajo/Medio | Limpieza oportunista de anónimas > 24 h y de `login_attempts` > 24 h; índices de ventana |
| Robo de cookie por XSS | Alto | `HttpOnly`, CSP, servicio de API encapsulado; logout en servidor |
| Desincronización `openapi.yaml` / `/openapi.json` | Medio | TASK-011 y comprobación de contrato en CI |
| Caída del navegador a los 400 días de cookie | Bajo | El usuario vuelve a iniciar sesión; no es caducidad de servidor |
| Ausencia de alertas en tiempo real (D-2) | Medio | Eventos estructurados consultables en Graylog; riesgo aceptado por dcs |
| Tareas de interfaz pendientes de aprobación/publicación con la Puerta 4 | Medio | UX/UI v1.3 aprobado en Puerta 3b (dcs, 2026-12-18); `TASK-017` a `TASK-026` se aprueban y publican con la Puerta 4, pendiente |
