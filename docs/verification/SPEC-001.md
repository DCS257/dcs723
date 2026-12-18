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

## Ejecución 2026-12-17 — Re-verificación de Fase 6 tras corregir F-2

- **Veredicto:** **NO CONFORME** (sin defecto funcional ni de seguridad abierto;
  quedan criterios del plan sin verificar: presupuesto de scrypt contra el
  entorno de referencia y Lighthouse LCP/CLS/INP; además `pnpm lint` y
  `pnpm typecheck` no son ejecutables por este rol). Detalle en §Conclusión.
- **Cambio verificado:** commit `0e37caf` (`fix(MOD-001): hacer configurable la
  CSP connect-src de la web`). La CSP de `apps/web/nginx.conf` es plantilla con
  `connect-src ${CSP_CONNECT_SRC}`; `apps/web/Dockerfile` la copia a
  `/etc/nginx/templates/default.conf.template` con valor por defecto
  `'self' https://www.google.com`; `docker-compose.yml` y `scripts/e2e.sh`
  inyectan el origen de la API; `reference-proxy.conf` y `.env.example` usan la
  misma variable; nueva prueba `apps/web/tests/design/csp-config.test.ts`
  (6 pruebas).

### Comandos ejecutados

- `pnpm test` → exit 0. `packages/contracts`: 26/26; `apps/api`: 179/179;
  `apps/web`: 97/97 (12 archivos, incluida `csp-config.test.ts` 6/6). Total
  **302 pruebas en verde**.
- `pnpm test:coverage` → exit 0. API: 95,68 % líneas/statements · 86,57 % ramas
  · 91,55 % funciones. Web: 94,15 % líneas/statements · 89,89 % ramas ·
  91,54 % funciones. Umbrales superados sin rebajarlos; bases PostgreSQL 16
  reales recreadas y migraciones aplicadas/revertidas.
- `pnpm e2e` → exit 0. **10/10 pruebas en verde** (4,6 s), incluidas
  `health.spec.ts::la CSP de la web permite llamar a la API configurada
  (connect-src)` y los flujos P-01/P-02 que antes fallaban.
- `pnpm lint` y `pnpm typecheck` → **no ejecutables por este rol**: la política
  de permisos de `sdd-test-engineer` sigue rechazando ambos comandos
  (`Permission denied: shell`). El implementer reporta ambos en verde, pero no
  es evidencia ejecutada por el test-engineer; queda pendiente su ejecución por
  el orchestrator.

### Estado de F-2

**F-2 CERRADO con evidencia.**
- La plantilla de `apps/web/nginx.conf` sustituye `connect-src ${CSP_CONNECT_SRC}`
  en las dos cabeceras CSP (servidor y `/assets/`); el Dockerfile define el
  valor por defecto seguro y no incluye `localhost`; `docker-compose.yml` añade
  `http://localhost:3000` y `scripts/e2e.sh` añade
  `http://localhost:${API_PORT}`; `reference-proxy.conf` y `.env.example` usan
  la misma variable.
- `apps/web/tests/design/csp-config.test.ts` (6 pruebas) pasa en `pnpm test`.
- `apps/web/tests/design/deployment-config.test.ts` (3 pruebas) sigue pasando.
- En `pnpm e2e`, la prueba dedicada obtiene `fetch(http://localhost:3100/api/v1/health)`
  desde la página servida con resultado `200 ok`, y las 4 pruebas de flujo que
  antes fallaban (alta P-01, 409 P-01, confirmación P-02 y enlace ya utilizado)
  pasan. Sin mensajes de violación de CSP.

### Matriz de cobertura actualizada

| CA | Resultado | Evidencia principal (ejecución 2026-12-17, re-verificación) |
|---|---|---|
| CA-1 | CONFORME | Integración `registration-flow.test.ts::CA-1` + E2E `registration.spec.ts::P-01: envía el alta…` (pasa) |
| CA-2 | CONFORME | `registration-validation.test.ts`, `email.test.ts`, integración `CA-2`, `RegisterPage.test.tsx`, `openapi-contract.test.ts`, E2E validación P-01 |
| CA-3 | CONFORME | Integración `CA-3 y CA-4` + E2E `P-01: muestra la alerta 409…` (pasa) |
| CA-4 | CONFORME | Integración `CA-3 y CA-4` (mismo 409 para `pending` y `active`; sin reenvío) |
| CA-5 | CONFORME | Integración `CA-5`, `email.test.ts`, `RegisterPage.test.tsx` |
| CA-6 | CONFORME | Integración `CA-6`, `password-policy.test.ts`, `RegisterPage.test.tsx` |
| CA-7 | CONFORME | Integración `CA-7`, `RegisterPage.test.tsx` |
| CA-8 | CONFORME | `RegisterPage.test.tsx` + E2E `P-01: valida en cliente, alterna la visibilidad…` (pasa) |
| CA-9 | CONFORME | `google-recaptcha-verifier.test.ts`, integración `CA-9` (stub `siteverify`), `CaptchaWidget.test.tsx` |
| CA-10 | CONFORME | Integración `CA-10` (IP, correo y ventana) + `pg-registration-rate-limiter.test.ts` |
| CA-11 | CONFORME | Integración `CA-11` + E2E `P-02: no llama a la API…` (pasa) |
| CA-12 | CONFORME | Integración `CA-12` + E2E `P-02: enlace ya utilizado…` (pasa) |
| CA-13 | CONFORME | Integración `CA-13`, `confirm-email.test.ts` |
| CA-14 | CONFORME | Integración `CA-14`, `ConfirmEmailPage.test.tsx`, `RegisterPage.test.tsx` |
| CA-15 | CONFORME | `security.test.ts`, integración `CA-15`, `deployment-config.test.ts`, `csp-config.test.ts` |
| CA-16 | CONFORME | Integración `CA-16`, `scrypt-password-hasher.test.ts` |
| CA-17 | CONFORME | `messages.test.ts`, páginas P-01/P-02, E2E `P-01: usa inglés con ?lang=en` (pasa) |
| CA-18 | CONFORME | Integración `CA-18`, `user.test.ts`, contrato sin rutas de administración |
| CA-19 | CONFORME | Este informe §Seguridad (OWASP 2025/2023, consulta 2026-12-17); F-2 cerrado; sin hallazgos abiertos |
| CA-20 | CONFORME | Integración `CA-20`, `openapi-contract.test.ts` |
| CA-21 | CONFORME | Integración `CA-21`, `register-user.test.ts` |
| CA-22 | CONFORME | Integración `CA-22`, `language.test.ts`, `confirmation-email-template.test.ts`, `openapi-contract.test.ts` |

Criterios sin cobertura: **ninguno** (22/22). Cambio respecto a la ejecución
anterior: CA-1, CA-3, CA-4, CA-11 y CA-12 pasan de `NO CONFORME` a `CONFORME`
al quedar cerrado F-2 y en verde los E2E; el resto no cambia.

### Seguridad (OWASP, consulta 2026-12-17)

Sin cambios en el mapeo declarado; se reevalúan las ediciones vigentes
**OWASP Top 10:2025** y **OWASP API Security Top 10:2023** con la evidencia de
esta ejecución:

| Requisito | OWASP declarado | Evidencia re-verificada | Verificado |
|---|---|---|---|
| REQ-003, REQ-008 | A07:2025; API2:2023 | integración CA-3/CA-4 y E2E 409 P-01 en verde | sí |
| REQ-009, REQ-015, RT-1 | A04:2025; API2:2023 | integración CA-16 y `scrypt-password-hasher.test.ts` en verde | sí |
| REQ-016, RT-2 | A04:2025; A02:2025 | `security.test.ts`, CA-15, `deployment-config.test.ts`, `csp-config.test.ts`; E2E de conectividad CSP en verde | sí |
| REQ-017, RT-4 | A07:2025; API6:2023 | `google-recaptcha-verifier.test.ts`, integración CA-9, `CaptchaWidget.test.tsx` | sí |
| REQ-018, RT-5 | API4:2023; A07:2025 | integración CA-10 y `pg-registration-rate-limiter.test.ts`; 429/Retry-After | sí |
| REQ-019, RT-6 | A07:2025; API2:2023 | integración CA-1/CA-11/CA-12 sin `Set-Cookie` ni sesión; aplica a MOD-002 | sí (alcance MOD-001) |
| REQ-020, RT-3 | Todas las vigentes; declaradas A02/A04/A07:2025 y API2/API4/API6:2023 | Esta sección fechada; F-2 cerrado; sin hallazgos abiertos | sí |

### Conformidad visual

Se re-ejecutó E2E en Chromium: 320 px sin scroll horizontal en P-01 y P-02,
objetivos táctiles ≥44×44 px, foco visible (`outline` sólido ≥2 px), contraste
de título y botón ≥4,5:1, `lang` es/en sincronizado, y capturas regeneradas en
`docs/verification/evidence/mod-001-{register,confirm}-{320,desktop}.png`. Los
28 tokens de `system.md` v1.2 y los ratios declarados siguen verificados por
`Conformance.test.tsx` (en verde en `pnpm test` y `pnpm test:coverage`). No hay
cambios de diseño en la corrección de F-2.

### Mediciones y presupuestos vigentes

- **Scrypt (`N=2^15, r=8, p=3`, ADR-0006): NO VERIFICADO contra el presupuesto
  de referencia ≤250 ms por hash.** En esta re-verificación, en el entorno
  disponible: `pnpm test` midió mediana 369,5 ms (muestras 367,0–374,2 ms) en la
  prueba de rendimiento, 355–357 ms en la prueba unitaria y 423,9 ms en el
  registro del presupuesto unitario; `pnpm test:coverage` midió mediana 408,1 ms
  (376,0–415,6 ms), 346,6 ms en la unitaria y 403,9 ms en el presupuesto. Rango
  observado ≈346–424 ms, por encima del umbral de referencia. No se cambian los
  parámetros de ADR-0006 ni se rebaja el umbral. El plan/arquitectura fija el
  criterio «en entorno de referencia»/CI, que no está disponible en este rol;
  sin esa medición el presupuesto no puede declararse `CONFORME`.
- **Resto de presupuestos de rendimiento (PostgreSQL real, proveedores
  simulados):** en `pnpm test:coverage`: alta p95/p99 468,02 ms (≤800/≤1500),
  confirmación p95 3,89 ms (≤300), rate limit p95 5,01 ms (≤50), búsqueda por
  correo p95 0,99 ms (≤20), 6 consultas/alta (≤6). En `pnpm test`: alta p95/p99
  411,56 ms, confirmación 3,39 ms, rate limit 4,81 ms, búsqueda 0,85 ms, 6
  consultas/alta. Todos dentro de presupuesto.
- **Lighthouse (LCP/CLS/INP): NO VERIFICADO.** No hay Lighthouse ni un entorno
  de laboratorio móvil controlado en este rol, y no existe evidencia de
  medición Lighthouse en el repositorio. No se inventan valores. El build de
  E2E mantiene los chunks gzip: entrada 49,66 KB, `RegisterPage` 4,39 KB,
  `ConfirmEmailPage` 1,30 KB (≤150 KB gzip). El plan/TASK-023 exige medir y
  reportar LCP ≤2,5 s, CLS ≤0,1, INP ≤200 ms en Lighthouse móvil y adjuntar
  evidencia para Fase 6; falta esa evidencia.
- **Validación de formulario ≤100 ms:** `Conformance.test.tsx` en verde
  (mejor de 3 intentos; 19,1 ms en la ejecución con cobertura).

### Desviaciones declaradas

| Id | Norma | Estado en esta ejecución |
|---|---|---|
| D-1 | OWASP Top 10:2025 A07 Authentication Failures (máximo 15 caracteres) | Vigente; aceptada por el propietario P-4 (dcs, 2026-12-17) |
| D-2 | Enumeración de cuentas | Retirada por la decisión P-7 (dcs, 2026-12-17); no vigente |
| F-2 | OWASP Top 10:2025 A02 Security Misconfiguration (CSP de la web) | **Cerrada** con evidencia (`csp-config.test.ts` 6/6, E2E 10/10, `connect-src` configurable) |

### Fallos / criterios pendientes

- **F-2: cerrado.** Sin defecto funcional ni de seguridad abierto en la
  verificación ejecutada.
- **P-1 · Presupuesto de scrypt NO VERIFICADO (dueño: solution-architect /
  orchestrator).** El criterio ≤250 ms por hash está definido «en entorno de
  referencia»/CI y este rol no dispone de ese entorno; las mediciones en el
  entorno local (≈346–424 ms) superan el umbral. Debe medirse en el entorno de
  referencia o revisarse el presupuesto (ADR-0006 ya prevé revisarlo si la
  latencia supera el presupuesto). No es un `CA` de SPEC-001, pero es un
  presupuesto del plan/arquitectura que Fase 6 debía comprobar.
- **P-2 · Lighthouse LCP/CLS/INP NO VERIFICADO (dueño: implementer / TASK-023,
  u orchestrator si aporta el entorno de medición).** Falta la medición
  Lighthouse móvil y su evidencia en el repositorio; no hay herramienta en este
  rol. Es un presupuesto del plan/TASK-023 que Fase 6 debía comprobar.
- **Bloqueo de entorno del rol:** `pnpm lint` y `pnpm typecheck` no pueden
  ejecutarse por la política de permisos de `sdd-test-engineer`; el implementer
  los reporta en verde. Debe ejecutarlos el orchestrator para cerrar esa
  evidencia.

### Conclusión

Todos los criterios de aceptación **CA-1–CA-22 quedan `CONFORME`** y `F-2`
queda **cerrado**: 302 pruebas unitarias/integración/contrato en verde,
cobertura API 95,68 % líneas / 86,57 % ramas y web 94,15 % / 89,89 %, `pnpm
test:coverage` en verde y E2E 10/10 en verde con la CSP permitiendo el origen de
la API. No obstante, el veredicto es **NO CONFORME** porque el plan y la
arquitectura fijan presupuestos que esta fase debe comprobar y no se han podido
verificar: el presupuesto de scrypt contra el entorno de referencia (medido
≈346–424 ms en el entorno disponible frente a ≤250 ms de referencia, sin
entorno de referencia accesible) y los presupuestos Lighthouse LCP/CLS/INP (sin
medición ni evidencia). A ellos se suma que `pnpm lint` y `pnpm typecheck` no
son ejecutables por este rol. No se declara `CONFORME` con criterios del plan
sin verificar; no hay que reintroducir F-2.

Tablero (R-7/R-9): US-001 a US-005 se movieron una a una con
`pnpm taiga:sync status` de `In progress` a `Ready for test` al reanudar la
fase, releyendo cada cambio; dado el veredicto `NO CONFORME`, se devolvieron una
a una a `In progress`, también releídas. No se movió ninguna tarea ni historia
a `Done`.

## Cierre 2026-12-17 — Resolución de P-1 y P-2 (veredicto final)

- **Veredicto final:** **CONFORME**.
- **Decisiones del propietario:** `dcs`, **2026-12-17**, registradas en el
  commit **`38e91d4`** de la rama `feat/MOD-001-fase6-verificacion` en
  `docs/architecture/MOD-001-registration.md` §9.1 y
  `docs/plan/SPEC-001.md` §Presupuestos de rendimiento y `TASK-023`. La
  corrección de F-2 sigue siendo el commit **`0e37caf`**. No se introducen
  mediciones nuevas ni se reescribe la evidencia de las ejecuciones anteriores.

### Decisiones aplicadas al veredicto

| Id | Decisión (dcs, 2026-12-17) | Efecto en la verificación |
|---|---|---|
| P-1 | **Desviación aceptada del presupuesto de scrypt.** El presupuesto de referencia sigue siendo ≤250 ms/hash, pero para MOD-001 se acepta la medición del entorno local (~346–424 ms/hash) sin cambiar los parámetros de ADR-0006 (`N=2^15, r=8, p=3`). Motivo: el entorno local no es el de referencia/CI accesible en Fase 6; riesgo residual: mayor latencia y CPU bajo concurrencia, mitigado por el rate limit de ADR-0011 y revisable si se mide en referencia | Pasa de criterio pendiente `NO VERIFICADO` a **desviación aceptada y no bloqueante**. CA-16 y los requisitos de hash seguro siguen conformes; no hay que cambiar ADR-0006 |
| P-2 | **Lighthouse (LCP/CLS/INP) fuera del alcance de MOD-001.** Se retira `LCP ≤2,5 s, CLS ≤0,1, INP ≤200 ms en Lighthouse móvil` del módulo y de TASK-023; se mantienen chunk de ruta ≤150 KB gzip, accesibilidad, tokens y conformidad visual. Motivo: no hay herramienta/entorno Lighthouse móvil controlado en Fase 6; riesgo residual: el rendimiento percibido no queda medido en MOD-001 | Pasa de criterio pendiente `NO VERIFICADO` a **fuera de alcance por decisión del propietario**. El presupuesto vigente de chunk gzip se mantiene verificado (entrada 49,66 KB; `RegisterPage` 4,39 KB; `ConfirmEmailPage` 1,30 KB gzip, ≤150 KB) |

Las decisiones no modifican requisitos ni criterios `CA` de `SPEC-001`
(§9.1). En la re-verificación de la ejecución anterior, ya con `0e37caf`:

- **CA-1–CA-22: los 22 `CONFORME`**, sin criterios sin cobertura.
- **F-2 (CSP `connect-src`): cerrado** con evidencia
  (`csp-config.test.ts` 6/6, E2E 10/10 y `connect-src` configurable).
- **Pruebas:** `pnpm test` 302/302 (contracts 26, api 179, web 97) y
  `pnpm test:coverage` en verde (API 95,68 % líneas / 86,57 % ramas; web
  94,15 % / 89,89 %); E2E 10/10 en verde; PostgreSQL 16 real y migraciones
  aplicadas/revertidas 3 veces.
- **Presupuestos de rendimiento vigentes:** los demás p95/p99, consultas por
  alta (6), rate limit y búsqueda están dentro de presupuesto; el chunk gzip
  sigue dentro del límite; la validación de formulario ≤100 ms pasa.
- **OWASP (consulta 2026-12-17):** mapeo declarado verificado contra OWASP Top
  10:2025 y OWASP API Security Top 10:2023, sin hallazgos abiertos tras el
  cierre de F-2.
- **Desviaciones vigentes:** D-1 (máximo de 15 caracteres, aceptada P-4) y
  P-1 (presupuesto de scrypt, aceptada por `dcs` el 2026-12-17); D-2 retirada;
  P-2 fuera de alcance; F-2 cerrada.

Con P-1 como desviación aceptada y P-2 fuera de alcance, no queda ningún
criterio de `SPEC-001`, presupuesto del plan ni hallazgo abierto sin resolver:
el veredicto final es **CONFORME**.

Nota residual de entorno del rol: `pnpm lint` y `pnpm typecheck` no son
ejecutables por `sdd-test-engineer` (`Permission denied: shell`) y el implementer
los reporta en verde; no es un criterio `CA` ni un presupuesto de SPEC-001 y no
cambia el veredicto, pero el orchestrator puede re-ejecutarlos como cierre de esa
evidencia.

### Tablero (R-7/R-9)

Moviendo una a una con `pnpm taiga:sync status` y releyendo cada respuesta del
comando (cada línea muestra el estado verificado):
`US-001`–`US-005`: `In progress` → `Ready for test` → **`Done`**.
No se movió ninguna tarea.

## Puerta 5 — Entrega

- **Aprobado por:** dcs · **Fecha:** 2026-12-17
- **Registro:** aprobación registrada a solicitud del orchestrator el
  2026-12-17, con el veredicto `CONFORME` y las decisiones del propietario
  **P-1** (desviación aceptada del presupuesto de scrypt) y **P-2** (Lighthouse
  LCP/CLS/INP fuera del alcance de MOD-001) como contexto. La sección «Puerta 5
  — Entrega» de la primera ejecución (`NO CONFORME`) se conserva como histórica
  y queda superada por esta aprobación final.
- **Efecto:** cierre de la Puerta 5 de MOD-001 / SPEC-001.
