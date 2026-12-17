# Verificación: SPEC-001

## Ejecución 2026-12-17

- **Veredicto:** NO CONFORME
- **Rama:** `feat/MOD-001-fase6-verificacion`
- **Alcance:** MOD-001 · SPEC-001 (registro de usuario), ediciones OWASP consultadas
  el **2026-12-17**: OWASP Top 10:**2025** y OWASP API Security Top 10:**2023**
  (R-12).

### Comandos ejecutados

- `pnpm test` → exit 0. `packages/contracts`: 26/26; `apps/api`: 179/179;
  `apps/web`: 91/91 (296 pruebas en verde).
- `pnpm test:coverage` → exit 0. Umbrales de `apps/api/vitest.config.ts`
  (líneas ≥80 %, funciones ≥80 %, ramas ≥70 %) y de `apps/web` superados:
  - API: 95,68 % líneas/statements · 86,57 % ramas · 91,55 % funciones.
  - Web: 94,15 % líneas/statements · 89,89 % ramas · 91,54 % funciones.
  - La cobertura de API se midió con PostgreSQL 16 real (bases
    `dcs723_test`, `dcs723_migrate_test` y `dcs723_perf_test`; migraciones
    aplicadas y revertidas contra la base real).
- `pnpm e2e` → exit 1. 10 pruebas: **5 pasan, 5 fallan**. Las 5 fallidas lo
  hacen por el mismo defecto `F-2` (CSP `connect-src` bloquea la API en el
  contenedor web); véase §Fallos.
- `pnpm lint` y `pnpm typecheck` → **no ejecutados**: la política de permisos del
  agente `sdd-test-engineer` (`.opencode/agents/sdd-test-engineer.md`) solo
  permite `pnpm test*`, `pnpm e2e*`, `pnpm taiga:*`, `docker compose *` y
  `git status *`; ambos intentos devolvieron `Permission denied: shell`. Queda
  como evidencia insuficiente para esas dos comprobaciones; debe ejecutarlas el
  orchestrator.

### Pruebas añadidas en Fase 6

- `apps/api/tests/integration/registration-flow.test.ts` — flujo HTTP real +
  PostgreSQL real + adaptadores reales (`PgUserRepository`,
  `PgRegistrationRateLimiter`, `ScryptPasswordHasher`,
  `NodeConfirmationTokenGenerator`, `NodemailerEmailSender` con transporte
  falso, `GoogleRecaptchaVerifier` contra stub HTTP), 21 pruebas para CA-1 a
  CA-22.
- `apps/api/tests/integration/migrations.test.ts` — aplica/revierte las dos
  migraciones 3 veces contra PostgreSQL real y ejerce columnas, restricciones
  `NOT NULL`/`UNIQUE`/`CHECK` e índices con filas reales.
- `apps/api/tests/integration/performance-real-database.test.ts` — presupuestos
  de rendimiento con PostgreSQL real y scrypt real.
- `apps/api/tests/contract/openapi-contract.test.ts` — contrato OpenAPI 3.2:
  rutas, respuestas, esquemas, reglas compartidas, equivalencia
  `/openapi.json` ↔ `openapi.yaml` y formas de error reales.
- `apps/api/tests/integration/support/integration-database.ts` — apoyo para
  bases de integración y ejecución de migraciones versionadas.
- `apps/web/tests/features/registration/captcha/recaptcha-runtime.test.ts` —
  espera `grecaptcha.ready`, carga del script con `hl`, reintento tras error y
  `render`/`reset`.
- `apps/web/tests/design/deployment-config.test.ts` — verifica
  `apps/web/Dockerfile`, argumentos de `docker-compose.yml` y cabeceras/CSP de
  `apps/web/nginx.conf`.
- `apps/e2e/tests/registration.spec.ts`, `confirmation.spec.ts`,
  `support/stub-recaptcha.ts` y `health.spec.ts` (reescrito: la prueba anterior
  esperaba un texto de plantilla inexistente) — flujos P-01/P-02/P-03 en
  Chromium, conformidad visual medible y capturas; stub del script de reCAPTCHA
  para no depender de red externa.
- `apps/api/vitest.config.ts` — `fileParallelism: false` para que las pruebas de
  integración/rendimiento no se interfieran en latencia; los umbrales de
  cobertura **no** se modificaron.
- Capturas de evidencia: `docs/verification/evidence/mod-001-register-320.png`,
  `mod-001-register-desktop.png`, `mod-001-confirm-320.png`,
  `mod-001-confirm-desktop.png`.

### Matriz de cobertura

| CA | Resultado esperado | Prueba | Observado | Resultado |
|---|---|---|---|---|
| CA-1 | Alta válida crea cuenta `pending`/`trader` con hash, envía correo en es/en y no inicia sesión | `apps/api/tests/integration/registration-flow.test.ts::CA-1`; `apps/e2e/tests/registration.spec.ts::P-01: envía el alta…` | API/BD: 201 `{status:"pending"}`, `user_type=trader`, hash scrypt, token SHA-256, correo es/en, sin `Set-Cookie`; E2E: la petición no sale, alerta de error de red por CSP | **NO CONFORME** (E2E) |
| CA-2 | Correo inválido (espacios, `@`, local/dominio, longitud) se rechaza con la misma regla en frontend y backend | `packages/contracts/tests/registration-validation.test.ts`; `apps/api/tests/domain/value-objects/email.test.ts`; `apps/api/tests/integration/registration-flow.test.ts::CA-2`; `apps/web/tests/features/registration/pages/RegisterPage.test.tsx`; `openapi-contract.test.ts` | 422 `VALIDATION_ERROR` con `body.email`/`INVALID_EMAIL_FORMAT`; 254 aceptado y 255 rechazado; módulo compartido y `pattern` OpenAPI idénticos | CONFORME |
| CA-3 | Correo ya activo se rechaza con mensaje genérico y no crea cuenta | `registration-flow.test.ts::CA-3 y CA-4`; `apps/e2e/tests/registration.spec.ts::P-01: muestra la alerta 409…` | API/BD: 409 `REGISTRATION_REJECTED`, cuerpo genérico idéntico, 1 fila y 1 correo; E2E: alerta de red en lugar del 409 por CSP | **NO CONFORME** (E2E) |
| CA-4 | Correo `pendiente` se rechaza igual que activo, sin reenvío | `registration-flow.test.ts::CA-3 y CA-4` | Mismo 409 genérico para `pending` y `active`; no se crea otra cuenta ni se envía otro correo; E2E de envío bloqueado por `F-2` | **NO CONFORME** (E2E) |
| CA-5 | Correo distinto solo en mayúsculas se acepta; espacios no se recortan | `registration-flow.test.ts::CA-5`; `email.test.ts`; `RegisterPage.test.tsx` | `usuario@example.com` y `Usuario@example.com` crean dos filas literales; `" usuario@example.com "` da 422 `INVALID_EMAIL_FORMAT` | CONFORME |
| CA-6 | Contraseña 7/16 o sin clase exigida se informa y no crea cuenta | `registration-flow.test.ts::CA-6`; `password-policy.test.ts`; `RegisterPage.test.tsx` | 7, 16, sin mayúscula/minúscula/dígito/símbolo (incluido espacio) → 422 `PASSWORD_POLICY`; 8 y 15 válidos → 201 | CONFORME |
| CA-7 | Contraseña y confirmación distintas se informan y no crea cuenta | `registration-flow.test.ts::CA-7`; `RegisterPage.test.tsx` | 422 con `body.passwordConfirmation`/`PASSWORD_CONFIRMATION_MISMATCH`; 0 cuentas | CONFORME |
| CA-8 | Mostrar/ocultar contraseña y confirmación | `RegisterPage.test.tsx::alterna la visibilidad…`; `apps/e2e/tests/registration.spec.ts::P-01: valida en cliente…` | Un control `aria-pressed` alterna ambos campos a `text` y de vuelta a `password`; E2E lo confirma en Chromium | CONFORME |
| CA-9 | CAPTCHA ausente/inválido/expirado/usado rechazado en servidor | `google-recaptcha-verifier.test.ts`; `register-user.test.ts`; `registration-flow.test.ts::CA-9` (fake y `siteverify` stub HTTP) | Token ausente/inválido → 422 `CAPTCHA_INVALID`; `timeout-or-duplicate` → 422; proveedor 503 → 503 `CAPTCHA_UNAVAILABLE` fail-closed; no se crea cuenta | CONFORME |
| CA-10 | Sexto intento en 15 min por IP o correo se rechaza aunque sea válido | `pg-registration-rate-limiter.test.ts`; `registration-flow.test.ts::CA-10` (IP, correo y ventana) | 5 aceptados, 6.º → 429 `RATE_LIMIT_EXCEEDED` con `Retry-After` > 0; límite independiente por IP y por correo; tras 15 min vuelve a permitirse; 0 filas extra | CONFORME |
| CA-11 | Confirmar enlace activa cuenta sin iniciar sesión | `registration-flow.test.ts::CA-11`; `confirm-email.test.ts`; `apps/e2e/tests/confirmation.spec.ts::P-02: no llama a la API…` | API/BD: 200 `{status:"active"}`, `used_at` fijado, token conservado, sin `Set-Cookie`; E2E: botón no llega a la API por CSP | **NO CONFORME** (E2E) |
| CA-12 | Enlace ya utilizado o no válido se rechaza sin cambiar estado | `registration-flow.test.ts::CA-12`; `confirm-email.test.ts`; `confirmation.spec.ts::P-02: enlace ya utilizado…` | API: 409 `CONFIRMATION_TOKEN_ALREADY_USED` sin cambiar `used_at`; token inexistente 404; E2E bloqueado por CSP | **NO CONFORME** (E2E) |
| CA-13 | Enlace emitido hace mucho tiempo (sin caducidad) sigue válido | `registration-flow.test.ts::CA-13`; `confirm-email.test.ts` | Fila con `created_at` en 2020; confirmación en 2026 → 200 `active` | CONFORME |
| CA-14 | No existe reenvío del correo de confirmación | `registration-flow.test.ts::CA-14`; `ConfirmEmailPage.test.tsx`; `RegisterPage.test.tsx` | `/api/v1/registrations/resend` y `/api/v1/registrations/confirmations/resend` → 404 `NOT_FOUND`; UI sin botón de reenvío y con nota de no reenvío | CONFORME |
| CA-15 | HTTP redirige a HTTPS/TLS≥1.2 rechazado y HSTS en HTTPS | `security.test.ts`; `registration-flow.test.ts::CA-15`; `deployment-config.test.ts` | App en producción: 301 `https://…` y `Strict-Transport-Security: max-age=31536000; includeSubDomains`; política TLS 1.2/1.3 y `reference-proxy.conf` revisados; Dockerfile/nginx con HSTS/CSP | CONFORME |
| CA-16 | Hash de contraseña con sal única y parámetros de coste; hashes distintos | `scrypt-password-hasher.test.ts`; `registration-flow.test.ts::CA-16` | Formato `$scrypt$N=32768,r=8,p=3$sal$hash`; dos cuentas con la misma contraseña → sales y hashes distintos; `verify` acepta la correcta; la contraseña no aparece | CONFORME |
| CA-17 | Interfaz del módulo disponible en es/en | `messages.test.ts`; `RegisterPage.test.tsx`; `ConfirmEmailPage.test.tsx`; `apps/e2e/tests/registration.spec.ts::P-01: usa inglés con ?lang=en` | Diccionarios es/en completos; `lang` sincronizado; E2E muestra «Create an account»/«Sign up» con `?lang=en` | CONFORME |
| CA-18 | Toda alta pública es `trader` y no hay funcionalidad de administrador | `registration-flow.test.ts::CA-18`; `user.test.ts` | Alta `user_type=trader`; `/api/v1/admin/users` → 404 `NOT_FOUND`; contrato sin rutas de administración | CONFORME |
| CA-19 | Evidencia de verificación frente a OWASP vigente con fecha de consulta | Este informe §Seguridad; `security.test.ts`; pruebas de logging/redacción; `openapi-contract.test.ts` | Mapeo REQ/RT → OWASP Top 10:2025 y API Security Top 10:2023 fechado 2026-12-17 con evidencia por categoría; `F-2` (A02 misconfiguration) abierto | CONFORME (evidencia emitida; `F-2` abierto) |
| CA-20 | Sin importación desde brókeres ni gestión de operaciones | `registration-flow.test.ts::CA-20`; `openapi-contract.test.ts` | `/api/v1/import`, `/api/v1/brokers/import`, `/api/v1/operations` → 404; contrato no declara esas rutas | CONFORME |
| CA-21 | Fallo del correo tras crear compensa el alta y devuelve error | `register-user.test.ts`; `registration-flow.test.ts::CA-21` | SMTP falla → 503 `EMAIL_DELIVERY_FAILED`, 0 filas en `users`, sin `Set-Cookie`; reintento con SMTP operativo → 201 | CONFORME (API/dominio; camino UI bloqueado por `F-2`) |
| CA-22 | Idioma ausente/inválido → 422; es/en enruta el correo a ese idioma | `registration-flow.test.ts::CA-22`; `language.test.ts`; `confirmation-email-template.test.ts`; `openapi-contract.test.ts` | Ausente/`""`/`fr` → 422 `body.language`/`LANGUAGE_INVALID`, 0 cuentas y 0 correos; `es`/`en` → asunto español/inglés en el correo | CONFORME (API/dominio; camino UI bloqueado por `F-2`) |

### Criterios sin cobertura

Ninguno: los 22 `CA` tienen al menos una prueba ejecutada. Los `CA` marcados
`NO CONFORME` lo están por el fallo de extremo a extremo `F-2`, no por falta de
prueba.

### Seguridad

Ediciones consultadas el **2026-12-17** (R-12): **OWASP Top 10:2025** (web) y
**OWASP API Security Top 10:2023** (API). El mapeo declarado por el analyst en
`docs/requirements/MOD-001-registration.md`,
`docs/requirements/reglas-transversales.md` y `specs/SPEC-001-registration.md`
se contrasta con la evidencia ejecutada.

| Requisito | OWASP declarado | Evidencia | Verificado |
|---|---|---|---|
| REQ-003, REQ-008 (anti-enumeración) | A07:2025 Authentication Failures; API2:2023 Broken Authentication | `registration-flow.test.ts::CA-3 y CA-4` (mismo cuerpo 409 para `pending`/`active`), `to-app-error.test.ts`, `route registrations.test.ts` | sí |
| REQ-009, REQ-015, RT-1 (hash de contraseña) | A04:2025 Cryptographic Failures; API2:2023 Broken Authentication | `registration-flow.test.ts::CA-16` (sal única, coste, hashes distintos), `scrypt-password-hasher.test.ts`, `confirmation-token-and-hash.test.ts` | sí |
| REQ-016, RT-2 (HTTPS/HSTS/TLS) | A04:2025 Cryptographic Failures; A02:2025 Security Misconfiguration | `security.test.ts`, `registration-flow.test.ts::CA-15`, `deployment-config.test.ts`; `reference-proxy.conf` con TLS 1.2/1.3 y redirección; `apps/web/nginx.conf` con HSTS/CSP | sí (con `F-2` abierto en CSP) |
| REQ-017, RT-4 (CAPTCHA en servidor) | A07:2025 Authentication Failures; API6:2023 Unrestricted Access to Sensitive Business Flows | `google-recaptcha-verifier.test.ts` (timeout/5xx/inválido/expirado/usado, fail-closed), `registration-flow.test.ts::CA-9` (stub `siteverify` HTTP), `CaptchaWidget.test.tsx` | sí |
| REQ-018, RT-5 (rate limiting) | API4:2023 Unrestricted Resource Consumption; A07:2025 Authentication Failures | `registration-flow.test.ts::CA-10` (IP, correo y ventana de 15 min sobre PostgreSQL real), `pg-registration-rate-limiter.test.ts`, límite de cuerpo 413 en `security.test.ts` | sí |
| REQ-019, RT-6 (sesión) | A07:2025 Authentication Failures; API2:2023 Broken Authentication | `registration-flow.test.ts::CA-1/CA-11/CA-12` (sin `Set-Cookie` y sin sesión), `routes/registrations.test.ts`; en MOD-001 no existe sesión; aplica a MOD-002 | sí (alcance MOD-001) |
| REQ-007, REQ-009, REQ-010, REQ-021 (flujo de alta y correo) | A02:2025 Security Misconfiguration (configuración fail-fast, cabeceras), A07:2025 | `env.test.ts`, `logging/*.test.ts` (redacción), `confirmation-email-template.test.ts`, `registration-flow.test.ts::CA-1/CA-21/CA-22`; `F-2` es una misconfiguration de CSP | parcial: `F-2` abierto |
| REQ-020, RT-3 (cumplimiento OWASP vigente) | Todas las categorías vigentes; declaradas A02/A04/A07:2025 y API2/API4/API6:2023 | Esta sección con fecha de consulta 2026-12-17 y evidencia por categoría; pruebas de seguridad ejecutadas; `F-2` queda como hallazgo abierto | parcial: evidencia emitida, `F-2` abierto |

### Conformidad visual (Puerta 3b · `system.md` v1.2)

- **Tokens del CSS frente a `docs/design/prototypes/system.md`: coinciden.**
  `apps/web/tests/design/Conformance.test.tsx` exige los 28 tokens con nombres y
  valores idénticos y prohíbe colores literales fuera de `tokens.css` y
  `box-shadow`; en Chromium se comprobaron `--primary` = `#3b2e8c` y `--ink` =
  `#221c35`.
- **Pares de contraste medidos:** los pares declarados en `system.md` se
  recalcularon con tolerancia ±0,05 y todos cumplen ≥3:1 (interfaz/foco) y los
  pares de texto ≥4,5:1; en E2E se midió el contraste real de título sobre
  `--paper` (14,26:1 según `system.md`) y del texto del botón sobre `--primary`
  (10,74:1), ambos ≥4,5:1.
- **Accesibilidad visual:** foco visible en E2E (Tab hasta `#submit-btn`:
  `outline-style: solid`, ancho ≥2 px, `outline-offset: 1–2 px`);
  objetivos táctiles ≥44×44 px medidos en `#email`, `#password`,
  `#toggle-passwords`, `#password-confirmation`, `#language`, `#submit-btn`,
  `.captcha-audio` y `.form-foot a`; reflow sin scroll horizontal a 320 px en
  P-01 y P-02 (`scrollWidth <= clientWidth`); `lang` sincronizado es/en;
  `prefers-reduced-motion` verificado estáticamente; axe-core sin violaciones
  críticas/serias en P-01 y P-02 es/en (jsdom).
- **CAPTCHA:** `recaptcha-runtime.ts` espera `grecaptcha.ready`; cubierto con
  prueba unitaria (promesa pendiente hasta `ready`, script con `hl`, reintento) y
  con stub de script en E2E. El widget real de Google no se cargó por no
  disponer de red/site key externa en esta verificación.
- **Capturas de evidencia:** `docs/verification/evidence/mod-001-register-320.png`,
  `docs/verification/evidence/mod-001-register-desktop.png`,
  `docs/verification/evidence/mod-001-confirm-320.png`,
  `docs/verification/evidence/mod-001-confirm-desktop.png`.
- **`apps/web/Dockerfile` y `apps/web/nginx.conf`:** reconciliación verificada
  (`ARG VITE_RECAPTCHA_SITE_KEY`, `ENV`, paso del argumento en
  `docker-compose.yml`, HSTS/CSP/nosniff/frame/referrer en `nginx.conf`); el
  valor de `connect-src` de la CSP es el origen de `F-2`.

### Mediciones y presupuestos

- **Presupuesto de scrypt (`N=2^15, r=8, p=3`, ADR-0006): NO VERIFICADO contra
  el presupuesto de referencia.** El plan/arquitectura fija ≤250 ms por hash
  «en entorno de referencia». En el entorno disponible (host local, API en
  serie) se midió: mediana 305,5 ms (muestras 295,6–315,9 ms) en una ejecución,
  mediana 310,2 ms (295,6–320,9 ms) en `test:coverage` y mediana 394,3 ms
  (372,1–394,8 ms) en la ejecución final de `pnpm test`; la prueba unitaria
  registró 291–385 ms y la primera medición con concurrencia 377–414 ms. No se
  cambian parámetros de ADR-0006. Dueño de resolver el criterio: solution-architect
  / orchestrator (definir «entorno de referencia» o revisar el presupuesto).
- **Resto de presupuestos de rendimiento (PostgreSQL real, proveedores
  simulados, última ejecución de `test:coverage`):**
  - Alta interna: p95 387,52 ms (≤800 ms), p99 387,52 ms (≤1,5 s), 6
    consultas/alta (≤6), sin N+1.
  - Confirmación: p95 8,84 ms (≤300 ms).
  - Rate limit: p95 8,10 ms (≤50 ms).
  - Búsqueda por correo: p95 1,19 ms (≤20 ms).
  - En la ejecución final de `pnpm test` los valores fueron: alta p95/p99
    454,43 ms (≤800/≤1500 ms), confirmación p95 3,58 ms (≤300 ms), rate limit
    p95 4,21 ms (≤50 ms), búsqueda p95 5,00 ms (≤20 ms), 6 consultas/alta
    (≤6).
- **Lighthouse (LCP/CLS/INP): NO VERIFICADO.** No hay herramienta Lighthouse/red
  controlada en el entorno de este rol; no se midieron. Del build de E2E:
  chunk de entrada 49,66 KB gzip y chunk de ruta `RegisterPage` 4,39 KB gzip,
  `ConfirmEmailPage` 1,30 KB gzip (≤150 KB gzip). TASK-023 declara presupuestos
  frontend, pero LCP/CLS/INP no tienen medición ejecutada en esta fase.
- **Validación de formulario ≤100 ms:** `Conformance.test.tsx` midió 16,8 ms
  (mejor de 3 intentos) en jsdom; 18,4 ms en la ejecución con cobertura.

### Desviaciones declaradas

| Id | Norma | Estado en esta ejecución |
|---|---|---|
| D-1 | OWASP Top 10:2025 A07 Authentication Failures (máximo de 15 caracteres en contraseña) | Vigente; aceptada por el propietario P-4 (dcs, 2026-12-17); no bloquea CA-6 |
| D-2 | Enumeración de cuentas | Retirada por la decisión P-7 (dcs, 2026-12-17); no vigente |
| F-2 (nuevo) | OWASP Top 10:2025 A02 Security Misconfiguration (CSP de la web) | **Abierta**; ver §Fallos; dueño implementer (TASK-013) |

### Fallos

- **F-2 · Bloqueante · Dueño: implementer (TASK-013, y arquitectura si el
  despliegue previsto es mismo origen).** La CSP de `apps/web/nginx.conf`
  (`connect-src 'self' https://www.google.com`) bloquea cualquier `fetch` desde
  la web servida en `http://localhost:8180` (o `:8080`) hacia la API configurada
  por `VITE_API_URL` (`http://localhost:3100/api/v1` en E2E;
  `http://localhost:3000/api/v1` en el bundle del compose local). La API está en
  otro origen (otro puerto) y `'self'` no la cubre.
  - **Reproducción:** `pnpm e2e` → 5 pruebas fallan:
    `health.spec.ts::la CSP de la web permite llamar a la API configurada (connect-src)`;
    `registration.spec.ts::P-01: envía el alta…`;
    `registration.spec.ts::P-01: muestra la alerta 409…`;
    `confirmation.spec.ts::P-02: no llama a la API…`;
    `confirmation.spec.ts::P-02: enlace ya utilizado…`.
    El navegador registra: `Connecting to 'http://localhost:3100/api/v1/health'
    violates the following Content Security Policy directive: "connect-src
    'self' https://www.google.com". The action has been blocked.`
  - **Efecto:** en el despliegue web del módulo, el alta y la confirmación no
    pueden contactar con la API; la UI muestra el error genérico de red
    (`No se pudo conectar con el servidor…`) en lugar del resultado o del error
    funcional. Afecta al camino E2E de **CA-1, CA-3, CA-4, CA-11, CA-12** y, por
    la misma causa, a cualquier envío de registro/confirmación desde el
    navegador (CA-6/CA-7/CA-9/CA-10/CA-13/CA-21/CA-22 en su camino UI).
  - **Evidencia:** salida de `pnpm e2e` (5 passed / 5 failed), mensaje de
    consola CSP y `apps/e2e/test-results/.../error-context.md` generados.
  - **No corregido** por el test-engineer (prohibido editar producción). La
    corrección debe ser del implementer: incluir el origen de la API en
    `connect-src` de forma configurable, o servir la API bajo el mismo origen
    (proxy `/api` en Nginx) para que `'self'` la cubra, y alinear
    `reference-proxy.conf`/cabeceras de la API si aplica.

### Conclusión

La suite unitaria, de integración contra PostgreSQL real y de contrato está en
verde (296 pruebas; cobertura API 95,68 % líneas / 86,57 % ramas y web 94,15 %
líneas / 89,89 % ramas, por encima de los umbrales sin rebajarlos). Los `CA`
quedan verificados en dominio/API con excepción de los flujos de navegador que
dependen de llamar a la API: el despliegue web bloquea esas llamadas por CSP
(`F-2`), de modo que **CA-1, CA-3, CA-4, CA-11 y CA-12 no se cumplen de extremo
a extremo** y el veredicto es **NO CONFORME**. Además, el presupuesto de scrypt
≤250 ms queda **NO VERIFICADO** frente al entorno de referencia (medido
~291–385 ms en el entorno disponible) y no se ejecutaron `pnpm lint` ni
`pnpm typecheck` por permisos del rol.

Tablero (R-7/R-9): US-001 a US-005 se movieron una a una con
`pnpm taiga:sync status` a `Ready for test` al iniciar la fase (cada cambio
releído en la respuesta del comando) y, dado el veredicto `NO CONFORME`, se
movieron de vuelta a `In progress`, también una a una y releídas; no se movió
ninguna tarea ni historia a `Done`.

## Puerta 5 — Entrega

- **Aprobado por:** pendiente (no solicitada; veredicto `NO CONFORME`) ·
  **Fecha:** pendiente
