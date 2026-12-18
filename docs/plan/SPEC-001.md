# Plan: SPEC-001

- **Aprobado por:** dcs · **Fecha:** 2026-12-17 (Puerta 3a)
- **Ampliación UX/UI:** pendiente · pendiente (Puerta 4; Puerta 3b aprobada por
  dcs el 2026-12-17 con UX/UI v1.2)

> Estado: **aprobado en la Puerta 3a** (dcs, 2026-12-17). Tras la **Puerta 3b**
> (UX/UI v1.2 conforme y aprobada por dcs el 2026-12-17) se añaden las `TASK`
> de interfaz `TASK-016` a `TASK-023`. Estas `TASK` **se publican y aprueban
> con la Puerta 4**, todavía pendiente.
> Especificación: `specs/SPEC-001-registration.md` (MOD-001). Arquitectura:
> `docs/architecture/MOD-001-registration.md`. Contrato:
> `packages/contracts/openapi.yaml`. Diseño funcional:
> `docs/design/MOD-001-registration.md`. Sistema visual y prototipos:
> `docs/design/prototypes/system.md` y `docs/design/prototypes/` (v1.2).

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
6. **Medición de presupuestos** y, tras la Puerta 3b (UX/UI v1.2 aprobado por
   dcs el 2026-12-17), las `TASK` de interfaz `TASK-016` a `TASK-023`:
   sistema visual, servicio de API, P-01, P-02, P-03, C-01 y conformidad
   visual/accesibilidad.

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
| TASK-016 | Base del frontend del módulo: tokens CSS de `docs/design/prototypes/system.md` v1.2 con los mismos nombres y valores, contenedor público/layout responsivo, rutas `/register`, `/confirm-email` y `/login` (destino reservado a MOD-002), i18n es/en y carga diferida de rutas | — | SPEC-001 · CA-11, CA-17 | Variables CSS de todos los tokens de `system.md` v1.2 declaradas en `apps/web` con nombres y valores idénticos; sin colores literales fuera de tokens ni `box-shadow`; rutas registradas con carga diferida; textos base y `lang` alternan es/en; reflow sin scroll horizontal a 320 px y objetivos ≥44×44 px en el layout; se implementa con componentes React y tokens, sin copiar DOM/CSS incrustado de los prototipos; `pnpm lint && pnpm typecheck && pnpm test` en verde |
| TASK-017 | Servicio de API del módulo en capa `services/` (sin `fetch` en componentes, con `AbortController`), consumo de la validación compartida y traductor de errores por `(error.code, detail.code)` con textos es/en del diseño funcional | TASK-001, TASK-011, TASK-016 | SPEC-001 · REQ-021, RB-7 · CA-1, CA-2, CA-3, CA-4, CA-6, CA-7, CA-9, CA-10, CA-11, CA-12, CA-17, CA-21, CA-22 | El servicio expone `register` y `confirm` tipados y abortables; ningún componente llama a `fetch`; la traducción cubre toda la tabla «Mapeo de errores del contrato a textos» (detalles `INVALID_EMAIL_FORMAT`, `PASSWORD_POLICY`, `PASSWORD_CONFIRMATION_MISMATCH`, `CAPTCHA_INVALID`, `LANGUAGE_INVALID`, `REQUIRED_FIELD`, `INVALID_FIELD`, `UNEXPECTED_FIELD` y generales `VALIDATION_ERROR`, `REGISTRATION_REJECTED`, `RATE_LIMIT_EXCEEDED`, `EMAIL_DELIVERY_FAILED`, `CAPTCHA_UNAVAILABLE`, `CONFIRMATION_TOKEN_INVALID`, `CONFIRMATION_TOKEN_ALREADY_USED`, `BAD_REQUEST`, `INTERNAL_ERROR` y fallo de red) sin mostrar `message`; tests unitarios de cada combinación y del respaldo; diccionario completo es/en |
| TASK-018 | P-01: widget/CAPTCHA reCAPTCHA v2 en cliente con todos sus estados y alternativa accesible | TASK-009, TASK-012, TASK-013, TASK-016, TASK-017 | SPEC-001 · CA-1, CA-9, CA-17 | Estados sin resolver, superado en cliente, expirado/rechazado con reinicio, no disponible (503), script no cargado (`reg-captcha-load-error`), etiqueta `reg-captcha-label`, errores `reg-captcha-missing`/`err-captcha-invalid` asociados (`aria-invalid`/`aria-describedby`), alternativa de audio accesible, completable solo con teclado y estado anunciado; `VITE_RECAPTCHA_SITE_KEY` leída de entorno; el envío queda bloqueado sin token; tests de estados y de reinicio al recibir `CAPTCHA_INVALID` |
| TASK-019 | P-01 Registro `/register`: formulario y todos los estados del diseño funcional (inicial, validación cliente, carga, errores de campo y alertas generales, éxito, idioma obligatorio, mostrar/ocultar contraseña, migración de datos tras error) | TASK-016, TASK-017, TASK-018 | SPEC-001 · REQ-021, RB-7 · CA-1, CA-2, CA-3, CA-4, CA-5, CA-6, CA-7, CA-8, CA-9, CA-10, CA-14, CA-17, CA-21, CA-22 | Estados inicial, validación cliente con resumen `role="alert"` y foco en primer campo inválido, carga «Creando cuenta…» con controles no editables y anuncio en región viva, errores de campo traducidos por `(error.code, detail.code)`, selector de idioma obligatorio `es`/`en` con `reg-language-placeholder` y `err-language-invalid`, alertas generales 409 genérica idéntica para `pending`/`active` (no asociada al correo), 429, 503 correo, 503 CAPTCHA, red/400/500, éxito `reg-success-*` sin reenvío y sin redirección; correo enviado sin `trim`; control único mostrar/ocultar contraseña y confirmación con `aria-pressed` y textos es/en; todos los literales del diseño en es/en con `lang` correcto; accesibilidad (labels, hints, `aria-invalid`/`aria-describedby`, orden de tabulación, foco visible, regiones vivas); tests de estados, textos es/en y conservación de datos |
| TASK-020 | P-02 Confirmación `/confirm-email?token=...`: lectura del token, invocación `POST` solo tras pulsar el botón y todos los estados del diseño funcional | TASK-016, TASK-017 | SPEC-001 · CA-11, CA-12, CA-13, CA-14, CA-17 | Estados: inicial con token sin llamada automática a la API; token ausente/malformado sin llamada → enlace no válido; carga «Confirmando tu correo…»; éxito «Correo confirmado» con enlace «Ir a iniciar sesión» a `/login`; enlace ya utilizado con nota sin reenvío; enlace no válido; error de red/400/500 con botón «Reintentar» que reutiliza el token; no crea sesión ni cookie; textos es/en y `lang` correcto; foco en el encabezado de cada resultado y anuncios en región viva; tests cubren cada estado y que no se llama a la API en la carga inicial ni con token ausente |
| TASK-021 | P-03 Transición a Login: enlaces/botones a `/login` desde P-01 y P-02, sin datos ni sesión | TASK-019, TASK-020 | SPEC-001 · CA-1, CA-3, CA-11 | Enlaces «Inicia sesión» (P-01) e «Ir a iniciar sesión» (P-02 éxito y estados que apliquen) apuntan a `/login` con objetivo ≥44 px y operables por teclado; la navegación es normal y no inicia sesión ni crea cookie; la ruta `/login` queda reservada a MOD-002 (no se implementa Login en este módulo); tests verifican destinos y ausencia de `Set-Cookie`/sesión |
| TASK-022 | C-01 Plantilla de correo de confirmación es/en con los textos literales del diseño funcional | TASK-010 | SPEC-001 · REQ-021, RB-7 · CA-1, CA-13, CA-14, CA-17, CA-22 | Plantillas `es` y `en` seleccionadas por `language` con asunto, saludo, cuerpo, texto visible del enlace y nota de seguridad literales del diseño; `confirmationUrl = <APP_PUBLIC_URL sin barra final>/confirm-email?token=<token URL-encoded>`; sin contraseña, sin reenvío ni literales de otros estados; tests con transporte falso verifican ambos idiomas, el enlace y la ausencia de secretos/reenvío |
| TASK-023 | Pruebas de conformidad visual y accesibilidad del módulo (tokens, contraste, foco, objetivos ≥44×44 px, reflow 320 px, i18n es/en) y medición de presupuestos frontend | TASK-016, TASK-017, TASK-018, TASK-019, TASK-020, TASK-021, TASK-022 | SPEC-001 · CA-1, CA-2, CA-6, CA-7, CA-8, CA-9, CA-11, CA-17, CA-22 | Suite automatizada verifica: tokens y valores de `system.md` v1.2 sin literales fuera de tokens; ratios de contraste declarados (≥4,5:1 texto, ≥3:1 interfaz/foco); axe-core 0 violaciones críticas o serias en P-01/P-02 en todos sus estados y es/en; foco visible y orden de tabulación; objetivos interactivos ≥44×44 px; reflow sin scroll horizontal a 320 px; `lang` sincronizado es/en; `prefers-reduced-motion`; regiones vivas; y el presupuesto frontend vigente de §Presupuestos de rendimiento (chunk de ruta ≤150 KB gzip) medido y reportado. Lighthouse (LCP/CLS/INP) queda fuera del alcance de MOD-001 por decisión P-2 (dcs, 2026-12-17) y no se exige. `pnpm lint && pnpm typecheck && pnpm test` en verde; evidencia adjunta para Fase 6 |

### Trazabilidad de la ampliación (D-1, D-2 y D-3)

| Decisión | Contrato (`packages/contracts/openapi.yaml`) | Arquitectura | TASK |
|---|---|---|---|
| D-1 errores con código estable | `ErrorDetail.code` obligatorio y enum de códigos de detalle; ejemplos 422 actualizados | §2.3 UI traduce por `(error.code, detail.code)`; §5.1 lista de códigos y mapeo | TASK-011, TASK-017, TASK-019, TASK-020, TASK-023 (y TASK-001 para reglas compartidas) |
| D-2 rutas frontend | Descripciones de alta/confirmación; `confirmationUrl` en arquitectura | §2.3 rutas `/register`, `/confirm-email?token=...`, `/login`; §4.1/§4.2/§7.2 composición del enlace | TASK-010, TASK-011, TASK-016, TASK-019, TASK-020, TASK-021, TASK-022, TASK-023 |
| D-3 idioma obligatorio | `RegisterUserRequest.language` requerido (`es`/`en`) → CA-22 | §1, §2.1 `Language`, §3.2, §4.1, §5.1, §6 (no se persiste), §7.2, §11 `APP_PUBLIC_URL` | TASK-001, TASK-004, TASK-005, TASK-010, TASK-011, TASK-017, TASK-019, TASK-022, TASK-023 |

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
| Hash scrypt (`N=2^15, r=8, p=3`) | Presupuesto de referencia: ≤ 250 ms por hash en entorno de referencia. **Desviación aceptada P-1 (dcs, 2026-12-17):** para MOD-001 se acepta la medición observada en el entorno local (~346–424 ms/hash) sin cambiar los parámetros de ADR-0006 |
| Timeouts externos | CAPTCHA ≤ 5 s; SMTP ≤ 10 s; fallo cerrado |
| Consultas por alta | ≤ 6, sin N+1 |
| Frontend (P-01/P-02, TASK-016 a TASK-023) | chunk de ruta ≤ 150 KB gzip. **Fuera del alcance de MOD-001 (P-2, dcs, 2026-12-17):** LCP ≤ 2,5 s, CLS ≤ 0,1, INP ≤ 200 ms en Lighthouse móvil |
| Respuesta de validación en formulario (P-01) | ≤ 100 ms tras el evento |

### Decisiones del propietario al cerrar la Fase 6 (2026-12-17)

Registradas por el propietario humano (**dcs**, **2026-12-17**) al cerrar la
Fase 6, en respuesta a los criterios pendientes `P-1` y `P-2` de
`docs/verification/SPEC-001.md`. No modifican requisitos ni criterios `CA` de
`SPEC-001`. Detalle en `docs/architecture/MOD-001-registration.md` §9.1.

| Id | Decisión | Aprobado por | Fecha | Motivo | Riesgo residual |
|---|---|---|---|---|---|
| P-1 | **Desviación aceptada del presupuesto de scrypt.** El presupuesto de referencia sigue siendo ≤ 250 ms/hash, pero para MOD-001 se acepta la medición observada en el entorno local (~346–424 ms/hash) con los parámetros de ADR-0006 (`N=2^15, r=8, p=3`) sin cambios | dcs | 2026-12-17 | El entorno local no es el entorno de referencia (no hay entorno de referencia/CI accesible en Fase 6) y el coste medido es el esperado del algoritmo con ese perfil | Mayor latencia de alta/verificación y consumo de CPU bajo concurrencia, mitigados por el rate limit de ADR-0011; revisable si se mide en el entorno de referencia. No se cambian ADR-0006 ni sus parámetros. En CI sobre el NAS (recursos limitados) scrypt mide ~721 ms frente a ~338 ms local y el presupuesto de alta `p95 ≤ 800 ms` no es alcanzable: en MOD-001 (piloto) los presupuestos wall-clock se verifican en el entorno local de referencia; CI mide y reporta, manteniendo bloqueantes los controles deterministas (consultas por alta ≤ 6 y presupuestos con hasher rápido). Decisión del propietario (dcs, 2026-12-17) |
| P-2 | **Lighthouse (LCP/CLS/INP) fuera del alcance de MOD-001.** Se retira el presupuesto `LCP ≤ 2,5 s, CLS ≤ 0,1, INP ≤ 200 ms en Lighthouse móvil` de este módulo y de `TASK-023`; se mantienen los presupuestos de chunk ≤ 150 KB gzip, accesibilidad, tokens y conformidad visual | dcs | 2026-12-17 | No hay herramienta Lighthouse ni entorno de laboratorio móvil controlado en la verificación de Fase 6 | El rendimiento de carga percibido (LCP/CLS/INP) no queda medido en MOD-001; el tamaño de bundle (chunk gzip) y las métricas de interacción de formulario siguen siendo el control de rendimiento frontend vigente |

## Presupuestos de accesibilidad

Objetivo WCAG 2.1 AA (constitución §13). La revisión de conformidad de la
Puerta 3b (v1.2) fue **conforme**; la conformidad visual/accesibilidad se
verifica en `TASK-023` y en Fase 6.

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

## Ampliación UX/UI (Puerta 3b) y trazabilidad de tareas

La **Puerta 3b** fue aprobada por `dcs` el **2026-12-17** con el UX/UI **v1.2**
conforme (`docs/design/prototypes/README.md`, `docs/design/prototypes/system.md`
y prototipos de P-01, P-02 y C-01). El diseño funcional es
`docs/design/MOD-001-registration.md`.

Las `TASK-016` a `TASK-023` añadidas arriba se **aprueban y publican con la
Puerta 4** (todavía pendiente; no se registra en este cambio). No implementan
pantallas fuera de alcance: no hay administración, importación ni reenvío
(CA-14, CA-18, CA-20). El diseño funcional y el sistema visual prevalecen sobre
los prototipos; no se copia DOM/CSS incrustado de los prototipos.

| Pantalla / artefacto | TASK que lo cubre |
|---|---|
| P-01 Registro (`/register`) | TASK-016, TASK-017, TASK-018, TASK-019, TASK-021, TASK-023 |
| P-02 Confirmación (`/confirm-email?token=...`) | TASK-016, TASK-017, TASK-020, TASK-021, TASK-023 |
| P-03 Transición a Login (`/login`) | TASK-021 (enlazado desde TASK-019 y TASK-020) |
| C-01 Plantilla de correo es/en | TASK-022 (sobre el adaptador de TASK-010) |
| Sistema visual v1.2 en CSS de la app | TASK-016, TASK-023 |
| Pruebas de conformidad visual/accesibilidad y presupuestos frontend | TASK-023 |

## Prerrequisitos

- Puerta 3a aprobada por `dcs` el 2026-12-17, incluida la dependencia nueva
  `nodemailer` (ADR-0008 aceptado; constitución §2.1 y §18).
- Diseño funcional `docs/design/MOD-001-registration.md` y UX/UI v1.2 aprobado
  en la Puerta 3b por `dcs` el 2026-12-17 (`docs/design/prototypes/`).
- Aprobación de la Puerta 4 para publicar y aprobar las `TASK-016` a `TASK-023`
  en Taiga (pendiente).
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
| Coste de scrypt en CPU/memoria bajo concurrencia | Medio | Rate limit, presupuesto de latencia y parámetros revisables por hash; desviación `P-1` aceptada por dcs el 2026-12-17 |
| Bypass del rate limit por `X-Forwarded-For` falso | Alto | `trust proxy` explícito y limitado; IP de `req.ip` |
| Desincronización entre `openapi.yaml` y `/openapi.json` | Medio | TASK-011 y comprobación de contrato en CI |
| Dependencia `nodemailer` | Medio | ADR-0008 aprobado en Puerta 3a (2026-12-17); versión fijada en lockfile y auditada en CI |
| Ampliación UX/UI pendiente de publicación/aprobación | Medio | UX/UI v1.2 aprobado en Puerta 3b; `TASK-016` a `TASK-023` se aprueban y publican con la Puerta 4 |
