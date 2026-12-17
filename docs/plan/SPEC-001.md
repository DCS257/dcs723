# Plan: SPEC-001

- **Aprobado por:** dcs · **Fecha:** 2026-12-17 (Puerta 3a)
- **Ampliación UX/UI:** pendiente · pendiente (Puerta 4, tras la Puerta 3b)

> Estado: **aprobado en la Puerta 3a**. Las `TASK` de interfaz que dependan del
> UX/UI se añadirán a este plan tras la Puerta 3b y se aprobarán con la Puerta 4
> (ver §Tareas de interfaz pendientes).
> Especificación: `specs/SPEC-001-registration.md` (MOD-001). Arquitectura:
> `docs/architecture/MOD-001-registration.md`. Contrato:
> `packages/contracts/openapi.yaml`.

## Estrategia

El orden de construcción sigue las dependencias de la arquitectura y reduce el
riesgo de retrabajo:

1. **Contrato y reglas compartidas** primero: la regla pragmática de correo, la
   política de contraseña, el idioma obligatorio (`es`/`en`) y las constantes de
   longitud se implementan una vez y las consumen API y frontend (ADR-0012).
   Los detalles de error usan `code` estable por campo (decisión D-1) y la UI
   traduce por `(error.code, detail.code)`.
2. **Datos** después: las dos migraciones (`users` y `registration_attempts`)
   son la base de la persistencia y se verifican contra PostgreSQL real antes de
   construir repositorios.
3. **Dominio y casos de uso** con puertos, antes de elegir detalles de
   infraestructura: `RegisterUser` y `ConfirmEmail` se prueban con fakes.
4. **Adaptadores** (persistencia, hash, CAPTCHA, correo) detrás de los puertos;
   el envío del correo queda cubierto por la compensación de ADR-0009.
5. **Borde HTTP, configuración, transporte seguro y observabilidad** cierran el
   backend, incluyendo la sincronización del contrato OpenAPI servido en
   `/openapi.json`.
6. **Medición de presupuestos** y, tras la Puerta 3b, las `TASK` de interfaz
   (formulario, confirmación, i18n, accesibilidad y rendimiento web).

Las pruebas de integración, contrato, E2E, seguridad OWASP y la matriz de `CA`
son de la Fase 6 (`test-engineer`); este plan fija los criterios y presupuestos
que esa fase comprobará.

## Tareas

| TASK | Qué | Depende de | Criterios que ayuda a cumplir | Terminado cuando |
|---|---|---|---|---|
| TASK-001 | Módulo puro de validación compartida en `packages/contracts`: regla exacta de correo (ADR-0012), política de contraseña, idioma (`es`/`en`) y constantes de longitud, reutilizable por API y web | — | SPEC-001 · REQ-021, RB-7 · CA-2, CA-5, CA-6, CA-7, CA-22 | El paquete expone funciones puras tipadas; sus tests cubren espacios, recorte, una sola `@`, local 64/65, dominio/TLD, total 254/255, contraseña 7/8/15/16, cada clase, el símbolo ASCII exacto y el idioma ausente/inválido vs `es`/`en`; el esquema Zod de la API consume estas reglas; `pnpm lint && pnpm typecheck && pnpm test` en verde |
| TASK-002 | Migración `<timestamp>_create_users.js` con la tabla `users`, restricciones e índices únicos de ADR-0010 | — | SPEC-001 · CA-1, CA-3, CA-4, CA-5, CA-11, CA-12, CA-13, CA-16, CA-18 | Migración `up` y `down` aplicada y revertida 3 veces contra PostgreSQL real; filas de prueba ejercitan `NOT NULL`, `UNIQUE` (`users_email_key`, `users_confirmation_token_hash_key`) y los `CHECK` de `user_type`, `status` y coherencia token/estado; la unicidad de `email` es literal y sensible a mayúsculas; no hay SQL fuera de migraciones/persistencia |
| TASK-003 | Migración `<timestamp>_create_registration_attempts.js` con `registration_attempts` e índices de ventana de ADR-0010/0011 | — | SPEC-001 · CA-10 | Migración aplicada y revertida 3 veces contra PostgreSQL real; índices `idx_registration_attempts_ip_address_created_at` e `idx_registration_attempts_email_created_at_partial` creados y justificados por las consultas de ventana; se documenta la retención/limpieza de filas antiguas |
| TASK-004 | Dominio: agregado `User`, value objects (`Email`, `PasswordPolicy`, `PasswordHash`, `UserType`, `UserStatus`, `ConfirmationToken`, `Language`) y errores tipados | TASK-001 | SPEC-001 · REQ-021, RB-7 · CA-2, CA-5, CA-6, CA-7, CA-16, CA-18, CA-22 | Tests unitarios de invariantes y fronteras (correo literal sin normalizar, contraseña 8–15 con las cuatro clases, coincidencia, idioma `es`/`en` y `InvalidLanguageError` fuera de dominio, tipo `trader`, `pending` inicial, transición solo `pending→active`); errores de dominio sin conocimiento de HTTP; `domain/` no importa Zod, Express, `pg` ni Winston (ESLint) |
| TASK-005 | Caso de uso `RegisterUser` con sus puertos (`UserRepository`, `PasswordHasher`, `CaptchaVerifier`, `EmailSender`, `ConfirmationTokenGenerator`, `Clock`) y compensación ADR-0009 | TASK-004 | SPEC-001 · REQ-021, RB-7 · CA-1, CA-3, CA-4, CA-9, CA-16, CA-18, CA-21, CA-22 | Tests con fakes: alta feliz devuelve `pending` y no crea sesión; correo `active` y `pending` producen el mismo rechazo genérico; CAPTCHA inválido/no disponible rechaza; idioma ausente/inválido lanza `InvalidLanguageError` y no crea cuenta; el idioma `es`/`en` se pasa a `EmailSender` y el correo se envía en ese idioma; hash y token se generan una vez; fallo de `EmailSender` llama a `deletePendingById` y lanza `EmailDeliveryFailedError`; la violación `UNIQUE` concurrente se traduce a correo ya registrado; el log no contiene contraseña ni token |
| TASK-006 | Caso de uso `ConfirmEmail` con actualización condicional de un solo uso | TASK-004 | SPEC-001 · CA-11, CA-12, CA-13 | Tests con fakes y reloj inyectable: token válido de cuenta `pending` la pasa a `active` y fija `confirmationTokenUsedAt`; token ya usado devuelve `ConfirmationTokenAlreadyUsedError` sin cambio; token inválido devuelve `ConfirmationTokenInvalidError`; token emitido hace mucho tiempo sigue siendo válido (sin caducidad); dos confirmaciones concurrentes solo activan una vez; no se crea sesión ni cookie |
| TASK-007 | Adaptadores PostgreSQL: `PgUserRepository` y `PgRegistrationRateLimiter` con transacción, `pg_advisory_xact_lock`, ventana de 15 min y límite 5 por IP y por correo | TASK-002, TASK-003, TASK-005, TASK-006 | SPEC-001 · CA-1, CA-3, CA-4, CA-5, CA-10, CA-11, CA-12, CA-13, CA-16 | La misma suite de contrato que los fakes pasa contra PostgreSQL real; `findByEmail` es literal (mayúsculas y espacios distinguen); `deletePendingById` solo borra cuentas `pending` no usadas; la confirmación condicional tiene un único ganador; el rate limiter rechaza el sexto intento en la ventana y permite tras 15 min; el límite se aplica por IP y por correo por separado; todo el SQL es parametrizado y vive en `infrastructure/persistence/` |
| TASK-008 | Adaptador `ScryptPasswordHasher` (`node:crypto.scrypt`, sal aleatoria, parámetros almacenados, `timingSafeEqual`) | TASK-005 | SPEC-001 · CA-1, CA-16 | Tests: dos hashes de la misma contraseña son distintos (sal única); `verify` acepta la correcta y rechaza otra; el formato incluye algoritmo, parámetros y sal; el coste cumple el presupuesto de rendimiento; la contraseña nunca aparece en logs ni en el hash |
| TASK-009 | Adaptador `GoogleRecaptchaVerifier` contra `siteverify` con `fetch` nativo, timeout y fail-closed (ADR-0007) | TASK-005 | SPEC-001 · CA-1, CA-9 | Tests con servidor HTTP simulado: token válido acepta; token rechazado/expirado/usado falla como inválido; timeout/5xx falla como `CAPTCHA_UNAVAILABLE`; se envía `secret`, `response` y `remoteip`; el secreto no aparece en logs; la clave se valida al arranque |
| TASK-010 | Adaptador `NodemailerEmailSender` por SMTP con TLS, timeout, sin reintentos automáticos y plantillas `es`/`en` (ADR-0008) | TASK-005 | SPEC-001 · REQ-021, RB-7 · CA-1, CA-21, CA-22 | Tests con transporte falso: el correo contiene el enlace `<APP_PUBLIC_URL>/confirm-email?token=<token>` con la URL base configurada y el token URL-encoded; el asunto/cuerpo salen en el idioma indicado (`es` o `en`); un error SMTP se propaga al caso de uso para compensar; respeta `MAIL_TIMEOUT_MS`; TLS obligatorio fuera de local; contraseña SMTP y token no aparecen en logs; dependencia añadida solo tras aprobar ADR-0008 |
| TASK-011 | Endpoints HTTP `/api/v1/registrations` y `/api/v1/registrations/confirmations`, middleware de rate limit, esquemas Zod (incluido `language` obligatorio), mapeo de errores §11 con `code` estable por detalle (D-1) y sincronización de `openapi.yaml` con `/openapi.json` y `/reference` | TASK-005, TASK-006, TASK-007, TASK-008, TASK-009, TASK-010 | SPEC-001 · REQ-021, RB-7 · CA-1, CA-2, CA-3, CA-4, CA-6, CA-7, CA-9, CA-10, CA-11, CA-12, CA-21, CA-22 | Pruebas HTTP (supertest): 201/200 y todos los códigos y `error.code` del contrato; formato de error unificado con `details` que incluyen `field`, `code` y `message` (p. ej. `INVALID_EMAIL_FORMAT`, `PASSWORD_POLICY`, `PASSWORD_CONFIRMATION_MISMATCH`, `CAPTCHA_INVALID`, `LANGUAGE_INVALID`); idioma ausente o distinto de `es`/`en` devuelve 422 con `body.language`/`LANGUAGE_INVALID`; 409 genérico idéntico para `pending` y `active`; 429 con `Retry-After`; 400 para JSON mal formado; ninguna respuesta define `Set-Cookie`; el middleware de rate limit cuenta intentos antes de validar el esquema; `/openapi.json` sirve un documento equivalente a `packages/contracts/openapi.yaml`; `/reference` sirve Scalar fuera de `/api/v1` |
| TASK-012 | Configuración de entorno y composition root: claves de reCAPTCHA/SMTP, `MAIL_FROM`, `APP_PUBLIC_URL`, `TRUST_PROXY`; `.env.example` y cableado de adaptadores | TASK-007, TASK-008, TASK-009, TASK-010 | SPEC-001 · CA-1, CA-9, CA-15, CA-21 | `parseEnv` valida y falla rápido ante variables obligatorias ausentes o inválidas fuera de `test`; `.env.example` actualizado sin valores reales; el contenedor inyecta adaptadores reales y permite fakes en test; no hay secretos por defecto inseguros en producción; tests de entorno en verde |
| TASK-013 | Transporte seguro y cabeceras: redirección HTTP→HTTPS, TLS 1.2+, HSTS, cabeceras de seguridad, CORS restringido, límite de cuerpo y CSP para reCAPTCHA | TASK-012 | SPEC-001 · CA-15, CA-19 | Configuración de borde/proxy versionada: HTTP redirige a HTTPS, TLS inferior a 1.2 se rechaza, respuestas HTTPS incluyen `Strict-Transport-Security`, cabeceras `nosniff`/frame/referrer y CSP con orígenes de reCAPTCHA permitidos; CORS restringido; límite de tamaño de cuerpo; evidencia de comprobación manual/automatizada en el repositorio |
| TASK-014 | Observabilidad segura del módulo: eventos estructurados con `requestId`, redacción de PII/secretos, niveles 4xx/5xx y fallo de compensación | TASK-011 | SPEC-001 · CA-19 | Events del módulo registrados sin correo completo, contraseña, token ni secretos; 4xx como `warn` y 5xx como `error`; el fallo de compensación deja `error` con `id` y `requestId`; tests de redacción; no se registran cuerpos completos |
| TASK-015 | Medición reproducible de presupuestos de rendimiento de la API y consultas (benchmark con PostgreSQL real y proveedores simulados) | TASK-011, TASK-012 | SPEC-001 · CA-1, CA-10, CA-11 | Existe script/prueba de rendimiento que reporta p95/p99 del alta y la confirmación, latencia de consultas y número de consultas por alta; los resultados cumplen los presupuestos de §Presupuestos de rendimiento; el informe se adjunta como evidencia para Fase 6 |

### Trazabilidad de la ampliación (D-1, D-2 y D-3)

| Decisión | Contrato (`packages/contracts/openapi.yaml`) | Arquitectura | TASK |
|---|---|---|---|
| D-1 errores con código estable | `ErrorDetail.code` obligatorio y enum de códigos de detalle; ejemplos 422 actualizados | §2.3 UI traduce por `(error.code, detail.code)`; §5.1 lista de códigos y mapeo | TASK-011 (y TASK-001 para reglas compartidas) |
| D-2 rutas frontend | Descripciones de alta/confirmación; `confirmationUrl` en arquitectura | §2.3 rutas `/register`, `/confirm-email?token=...`, `/login`; §4.1/§4.2/§7.2 composición del enlace | TASK-010, TASK-011 y tareas de interfaz |
| D-3 idioma obligatorio | `RegisterUserRequest.language` requerido (`es`/`en`) → CA-22 | §1, §2.1 `Language`, §3.2, §4.1, §5.1, §6 (no se persiste), §7.2, §11 `APP_PUBLIC_URL` | TASK-001, TASK-004, TASK-005, TASK-010, TASK-011 y tareas de interfaz |

`REQ-021` y `RB-7` quedan cubiertos por `CA-1` y `CA-22` (SPEC-001).

## Presupuestos de rendimiento

Verificables en Fase 6 con PostgreSQL real y proveedores externos simulados. Los
tiempos de Google y SMTP se miden aparte de los timeout configurados.

| Métrica | Presupuesto |
|---|---|
| `POST /api/v1/registrations` interno (sin CAPTCHA ni SMTP) | p95 ≤ 800 ms; p99 ≤ 1,5 s |
| `POST /api/v1/registrations` extremo a extremo con proveedores simulados ≤ 1 s | p95 ≤ 2,5 s |
| `POST /api/v1/registrations/confirmations` | p95 ≤ 300 ms |
| Rate limit: consulta + inserción de intento | p95 ≤ 50 ms |
| Unicidad por correo y búsqueda por hash de token | p95 ≤ 20 ms (índices únicos) |
| Hash scrypt (`N=2^15, r=8, p=3`) | ≤ 250 ms por hash en entorno de referencia |
| Timeouts externos | CAPTCHA ≤ 5 s; SMTP ≤ 10 s; fallo cerrado |
| Consultas por alta | ≤ 6, sin N+1 |
| Frontend (tras 3b) | LCP ≤ 2,5 s, CLS ≤ 0,1, INP ≤ 200 ms en Lighthouse móvil; chunk de ruta ≤ 150 KB gzip |
| Respuesta de validación en formulario (tras 3b) | ≤ 100 ms tras el evento |

## Presupuestos de accesibilidad

Objetivo WCAG 2.1 AA (constitución §13). Se verifican en Fase 6 y en la revisión
de conformidad de la Puerta 3b; las `TASK` de interfaz deben incluir su
comprobación en el criterio de terminado.

| Criterio | Presupuesto verificable |
|---|---|
| Axe-core | 0 violaciones críticas o serias en registro, confirmación y estados de error/éxito |
| Contraste | ≥ 4,5:1 texto normal; ≥ 3:1 controles, focos e interfaz; pares declarados en `docs/design/prototypes/system.md` |
| Teclado | Recorrido completo Tab/Shift+Tab, activación Enter/Espacio, foco visible y sin trampas |
| Formulario | `label` asociado, `aria-describedby` y `aria-invalid` en errores; error no solo por color |
| CAPTCHA | Alternativa accesible disponible; estado anunciado; registro completable sin ratón |
| Anuncios | Errores generales y éxito en región viva (`role="alert"`/`aria-live`) |
| Reflow y táctil | Sin scroll horizontal a 320 px; objetivos ≥ 44×44 px |
| Movimiento | Respeta `prefers-reduced-motion` |
| Idiomas | Español e inglés (CA-17) con `lang` correcto |
| Mostrar contraseña | Control accesible con estado anunciado para contraseña y confirmación (CA-8) |

## Tareas de interfaz pendientes (tras la Puerta 3b)

No se detallan como `TASK` en la Puerta 3a porque dependen del sistema visual y
de los prototipos aprobados por el propietario. El arquitecto las añadirá a este
plan tras la Puerta 3b y se aprobarán/publicarán con la Puerta 4. Cubrirán, como
mínimo:

- Formulario de registro en `/register` con campos (incluido el idioma
  obligatorio `es`/`en`), estados de carga/error/éxito y consumo de la
  validación compartida (SPEC-001 · REQ-021, RB-7 · CA-1, CA-2, CA-6, CA-7,
  CA-22).
- Control de mostrar/ocultar contraseña y confirmación (CA-8).
- Widget de reCAPTCHA v2 y manejo del error de CAPTCHA (CA-9).
- Mensaje genérico de correo ya existente y errores de red/servicio (CA-3, CA-4,
  CA-21); traducción de errores por `(error.code, detail.code)` (D-1),
  incluido `LANGUAGE_INVALID` (CA-22).
- Pantalla de confirmación en `/confirm-email?token=...` y sus resultados
  válido/ya usado/no válido (CA-11, CA-12, CA-13), ausencia de reenvío (CA-14) y
  redirección a `/login` tras confirmar.
- Servicio de API del módulo (sin `fetch` en componentes), internacionalización
  español/inglés (CA-17) y no implementación de importación/administración
  (CA-18, CA-20).
- Verificación de accesibilidad (axe, teclado, contraste, anuncios) y de los
  presupuestos frontend/UX definidos arriba.

## Prerrequisitos

- Aprobación de la Puerta 3a, incluida la aprobación de la dependencia nueva
  `nodemailer` propuesta en ADR-0008 (constitución §2.1 y §18).
- Diseño funcional `docs/design/MOD-001-registration.md` y, para las tareas de
  interfaz, UX/UI aprobado en la Puerta 3b (`docs/design/prototypes/`).
- PostgreSQL real para migraciones y pruebas de integración; migraciones
  ejecutadas como paso explícito de despliegue, no al arrancar la API.
- Credenciales de Google reCAPTCHA (clave pública y secreta) y servidor SMTP con
  remitente válido para entornos no locales; `.env.example` sin secretos.
- Documento de contrato `packages/contracts/openapi.yaml` aprobado en la Puerta
  3a y sincronizado con `/openapi.json` en la implementación.

## Riesgos

| Riesgo | Impacto | Mitigación |
|---|---|---|
| Indisponibilidad o lentitud de Google reCAPTCHA | Alto | Timeout 5 s, fail-closed, monitorización y mensaje de reintento |
| Fallo del SMTP o baja entregabilidad | Alto | Compensación del alta, timeout, configuración SPF/DKIM/DMARC y registro de error |
| Cuenta `pending` huérfana por caída entre inserción y compensación | Medio | Compensación idempotente, lógica de limpieza operativa y logs con `id`/`requestId` |
| Enumeración de cuentas por mensajes o tiempos | Medio | Mensaje y código genéricos idénticos, validaciones y CAPTCHA antes de la unicidad |
| Crecimiento de `registration_attempts` | Bajo/Medio | Índices de ventana y limpieza de filas fuera de retención |
| Coste de scrypt en CPU/memoria bajo concurrencia | Medio | Rate limit, presupuesto de latencia y parámetros revisables por hash |
| Bypass del rate limit por `X-Forwarded-For` falso | Alto | `trust proxy` explícito y limitado; IP de `req.ip` |
| Desincronización entre `openapi.yaml` y `/openapi.json` | Medio | TASK-011 y comprobación de contrato en CI |
| Aprobación no concedida de `nodemailer` | Medio | ADR-0008 explícito; no implementar el adaptador antes de Puerta 3a |
| Dependencia del diseño/UX/UI para cerrar los CA de interfaz | Medio | Tareas de interfaz planificadas y bloqueadas por Puerta 3b |
