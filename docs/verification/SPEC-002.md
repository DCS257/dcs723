# Verificación: SPEC-002

## Ejecución 2026-12-18

- **Veredicto:** **NO CONFORME**
- **Rama:** `feat/MOD-002-fase6-verificacion` (creada desde `feat/MOD-002-fase5-implementacion`, commit `fdb57bc`)
- **Alcance:** MOD-002 · SPEC-002 (login de usuario), ediciones OWASP consultadas
  el **2026-12-18**: OWASP Top 10:**2025** (web) y OWASP API Security
  Top 10:**2023** (API) (R-12; comprobado en `https://owasp.org/Top10/`, que
  redirige a OWASP Top 10:2025, y `https://owasp.org/API-Security/`, última
  edición 2023).

### Comandos ejecutados

- `pnpm test` → exit 0. `packages/contracts`: 30/30; `apps/api`: 280/280;
  `apps/web`: 152/152. Total **462 pruebas en verde**.
- `pnpm test:coverage` → exit 0. Umbrales de `apps/api/vitest.config.ts` y
  `apps/web/vitest.config.ts` (líneas ≥80 %, funciones ≥80 %, ramas ≥70 %)
  superados sin rebajarlos:
  - API: **96,09 %** líneas/statements · **85,96 %** ramas · **93,41 %**
    funciones.
  - Web: **93,99 %** líneas/statements · **89,27 %** ramas · **92,38 %**
    funciones.
  - La cobertura de API se midió con **PostgreSQL 16 real** (bases
    `dcs723_test`, `dcs723_migrate_test` y `dcs723_perf_test`); las cuatro
    migraciones se aplicaron, revirtieron y re-aplicaron tres veces seguidas.
- `pnpm e2e` → **exit 1**. El stack E2E no llega a levantarse: el build Docker
  de `api`, `migrate` y `web` falla en el paso
  `RUN pnpm --filter @dcs723/contracts build` con los errores de TypeScript
  `TS2304` y `TS7017` (defecto **F-1**). No se ejecutó ninguna prueba
  Playwright; no se generaron capturas.
- `pnpm lint` y `pnpm typecheck` → **no ejecutados** por la política de permisos
  del rol `sdd-test-engineer` (`Permission denied: shell`). El paso de build
  del mismo paquete que ejecuta `pnpm typecheck`/CI falla en `pnpm e2e` (F-1).
- `pnpm taiga:sync verify` → PASS. El tablero se movió según el veredicto
  (§Tablero).

### Pruebas añadidas y adaptadas en Fase 6

- `apps/api/tests/integration/auth-flow.test.ts` (13 pruebas) — flujo HTTP real
  + PostgreSQL real + adaptadores reales (`PgSessionRepository`,
  `PgLoginRateLimiter`, `PgUserRepository`, `NodeSessionTokenGenerator`,
  `NodeCsrfTokenGenerator`, `ScryptPasswordHasher`,
  `GoogleRecaptchaVerifier` contra stub HTTP `siteverify` y middlewares
  `requireSession`/`requireCsrf` con repositorios reales), para CA-1 a CA-19.
- `apps/api/tests/integration/auth-performance-real-database.test.ts` (1
  prueba) — presupuestos de rendimiento de TASK-016 con PostgreSQL real:
  login interno, login HTTP con CAPTCHA simulado, sesión, logout, rate limit,
  búsquedas y consultas por login.
- `apps/api/tests/contract/auth-openapi-contract.test.ts` (4 pruebas) —
  contrato OpenAPI 3.2 de los endpoints de autenticación, esquemas,
  `securitySchemes` (`sessionCookie`, `csrfToken`), equivalentes
  `/openapi.json` ↔ `openapi.yaml`, cabeceras y formas de error reales.
- `apps/api/tests/integration/migrations.test.ts` (5 pruebas) — adaptado a las
  4 migraciones: aplica/revierte/re-aplica 3 veces; verifica columnas,
  restricciones e índices de `sessions` y `login_attempts` y ejerce `NOT NULL`,
  `UNIQUE`, FK con `ON DELETE CASCADE`, `CHECK` anónima/autenticada, `inet` y
  conservación literal de `email`.
- `apps/api/tests/integration/support/integration-database.ts` — truncado
  conjunto de `sessions`, `login_attempts`, `registration_attempts` y `users`
  con `CASCADE`, compatible con la FK de `sessions` a `users`.
- `apps/web/tests/design/LoginConformance.test.tsx` (3 pruebas) — axe-core sin
  violaciones críticas/serias en P-01 (carga, inicial, 401, 429, 503, 403,
  red), P-01b y P-04 (sesión activa y error de logout) en es/en; medición de
  feedback del envío ≤100 ms.
- `apps/e2e/tests/login.spec.ts` (8 escenarios) — P-01/P-01b/P-02/P-03/P-04,
  es/en y conformidad visual medible a 320 px/escritorio con capturas. **No
  ejecutado** porque el build Docker falla por F-1.

No se modificó código de producción, especificación, arquitectura, plan,
diseño, prototipos, gobernanza ni inventario.

### Matriz de cobertura

| CA | Resultado esperado | Evidencia ejecutada | Resultado |
|---|---|---|---|
| CA-1 | Cuenta `activo` con correo/contraseña/CAPTCHA válidos accede; sesión regenerada y cookie `Secure`/`HttpOnly`/`SameSite`, persistente, sin caducidad; acceso a módulos privados | `auth-flow.test.ts::CA-1 y CA-10`; `LoginPage.test.tsx` (éxito navega a `/`); `RootPage.test.tsx`; `LoginPage.test.tsx` P-01b; `auth-flow.test.ts::CA-18` (middleware real); `login.spec.ts::P-01 → P-04 → P-02` **no ejecutado (F-1)** | **CONFORME** (integración/unitario; E2E bloqueado por F-1) |
| CA-2 | Contraseña incorrecta → mensaje genérico, sin acceso ni sesión/cookie | `auth-flow.test.ts::CA-2, CA-3, CA-4 y CA-19`; `LoginPage.test.tsx` (401); `translate-login-error.test.ts`; `login.spec.ts::P-01: 401` no ejecutado (F-1) | CONFORME (integración/unitario) |
| CA-3 | Correo inexistente → idéntico mensaje genérico, sin acceso | `auth-flow.test.ts::CA-2, CA-3, CA-4 y CA-19` (compara cuerpo exacto); `to-app-error.test.ts`; `login.spec.ts` (401) no ejecutado (F-1) | CONFORME (integración/unitario) |
| CA-4 | Cuenta `pendiente` con credenciales/CAPTCHA correctos → idéntico mensaje genérico, sin acceso | `auth-flow.test.ts::CA-2, CA-3, CA-4 y CA-19`; `login-user.test.ts` (cuenta pending); `LoginPage.test.tsx`; E2E bloqueado (F-1) | CONFORME (integración/unitario) |
| CA-5 | Correo literal: mayúsculas o espacios son correos distintos; el exacto accede | `auth-flow.test.ts::CA-5` (valores literales guardados en `login_attempts`); `login-user.test.ts` | CONFORME |
| CA-6 | CAPTCHA ausente/inválido/expirado/usado rechazado en servidor contra Google reCAPTCHA; 503 fail-closed | `auth-flow.test.ts::CA-6` (`GoogleRecaptchaVerifier` + stub HTTP `siteverify`); `google-recaptcha-verifier.test.ts`; `CaptchaWidget.test.tsx`; `LoginPage.test.tsx`; `login.spec.ts` (401/503) no ejecutado (F-1) | CONFORME (integración/unitario) |
| CA-7 | 5 fallos/15 min por IP y por correo independientes; solo fallos; sin reinicio por éxito; sin bloqueo permanente; 429 con `Retry-After` | `auth-flow.test.ts::CA-7` (IP, correo, éxito intermedio, ventana de 15 min con reloj inyectado); `pg-login-rate-limiter.test.ts`; `login.spec.ts` (429) no ejecutado (F-1) | CONFORME (integración/unitario) |
| CA-8 | Sesión sin caducidad absoluta ni por inactividad; cookie persistente; sin «recordarme» | `auth-flow.test.ts::CA-8` (`Max-Age=34560000`, `Expires` ~400 días, sesión con fechas de 2020 sigue válida); `LoginPage.test.tsx` (sin «recordarme»/caducidad); `login.spec.ts` no ejecutado (F-1) | CONFORME (integración/unitario) |
| CA-9 | Logout invalida solo la sesión actual, limpia cookie; cookie reutilizada no accede; otras sesiones persisten | `auth-flow.test.ts::CA-9` (dos sesiones del mismo usuario, `Max-Age=0`, reutilización, idempotencia, CSRF); `LogoutControl.test.tsx`; `LoginPage.test.tsx` P-01b; `RootPage.test.tsx`; `login.spec.ts` no ejecutado (F-1) | CONFORME (integración/unitario) |
| CA-10 | Identificador de sesión regenerado tras autenticar; el previo no sirve | `auth-flow.test.ts::CA-1 y CA-10` (token/cookie distintos, hash SHA-256 en BD, anónima borrada, CSRF distinto); `session.test.ts`; `pg-session-repository.test.ts` | CONFORME |
| CA-11 | Login y operaciones autenticadas que cambian estado exigen CSRF válido; cookie con `SameSite` | `auth-flow.test.ts::CA-11` (sin cookie/cabecera/token incorrecto → 403 sin consumir intento); `auth-flow.test.ts::CA-18` (POST autenticado sin/con CSRF); `auth-middlewares.test.ts`; `auth-service.test.ts`; `login.spec.ts` (403 con reintento) no ejecutado (F-1) | CONFORME (integración/unitario) |
| CA-12 | Eventos estructurados de éxito/fallo/rate limit con `requestId`, IP, usuario y motivo sin datos sensibles; sin alertas en tiempo real | `auth-flow.test.ts::CA-12` (logger capturador; `auth_login_succeeded`, `auth_login_failed` con motivos, `auth_rate_limit_exceeded`; sin contraseña/hash/correo/tokens/CAPTCHA); `login-user.test.ts`; `logout-user.test.ts`; `auth-middlewares.test.ts` | CONFORME |
| CA-13 | Enlace a `/forgot-password` siempre en Login; sin lógica ni pantalla de recuperación en MOD-002 | `LoginPage.test.tsx::P-03` (todos los estados y P-01b); `login-messages.test.ts`; `auth-flow.test.ts::CA-13` (rutas de recuperación 404 en API); `LoginConformance.test.tsx`; `login.spec.ts` no ejecutado (F-1). Observación F-2 sobre el fallback de ruta en `App.tsx` | CONFORME (con observación F-2) |
| CA-14 | Interfaz y mensajes en español e inglés | `login-messages.test.ts`; `LoginPage.test.tsx` (en con `lang`/`title`); `App.test.tsx` (cambio es/en y `lang`); `RootPage.test.tsx`; `LogoutControl.test.tsx`; `LoginConformance.test.tsx` (es/en); `login.spec.ts::?lang=en` no ejecutado (F-1) | CONFORME (unitario; E2E bloqueado por F-1) |
| CA-15 | Hash específico de contraseña con sal única y coste seguro; misma contraseña → hashes distintos; solo contraseña correcta accede | `auth-flow.test.ts::CA-15` (scrypt real `N=32768,r=8,p=3`, sales/hashes distintos, sin texto plano; verificación correcta/incorrecta); `scrypt-password-hasher.test.ts`; `auth-token-generators.test.ts` | CONFORME |
| CA-16 | HTTP redirige a HTTPS/TLS<1.2 rechazado; respuestas HTTPS con HSTS | `auth-flow.test.ts::CA-16` (producción: 301 a `https://…`, HSTS, `nosniff`, `DENY`, `reference-proxy.conf` con TLSv1.2/TLSv1.3 y redirección); `security.test.ts`; `tls-policy.ts` | CONFORME |
| CA-17 | Evidencia de verificación frente a OWASP vigente con fecha de consulta | §Seguridad de este informe, fechada 2026-12-18 (OWASP Top 10:2025 y API Security Top 10:2023); pruebas de seguridad ejecutadas; F-1 abierto (compilación) | CONFORME (evidencia emitida; F-1 abierto) |
| CA-18 | Visitante o sesión cerrada no accede a módulo privado; sesión válida de cuenta `activo` sí | `auth-flow.test.ts::CA-18` (middlewares reales `requireSession`/`requireCsrf` con PostgreSQL real: anónima 401, cuenta pending 401, activa 200, logout 401); `auth-middlewares.test.ts`; `RootPage.test.tsx` (redirección a `/login`); `App.test.tsx`; `login.spec.ts` no ejecutado (F-1) | CONFORME (integración/unitario) |
| CA-19 | Formulario sin correo y/o sin contraseña → idéntico mensaje genérico, sin acceso | `auth-flow.test.ts::CA-2, CA-3, CA-4 y CA-19` (correo vacío, contraseña vacía, campo ausente); `login-user.test.ts`; `LoginPage.test.tsx` (envío vacío mismo literal); `login.spec.ts` no ejecutado (F-1) | CONFORME (integración/unitario) |

**Criterios sin cobertura:** ninguno: los 19 `CA` tienen al menos una prueba
ejecutada y en verde. La suite E2E de navegador preparada
(`apps/e2e/tests/login.spec.ts`, 8 escenarios) **no pudo ejecutarse** por F-1;
la verificación a nivel de navegador, las capturas y la conformidad visual
medible en Chromium quedan pendientes y se declaran como evidencia
insuficiente en ese nivel, no como omisión de prueba unitaria/integración.

### Seguridad (OWASP, consulta 2026-12-18)

Ediciones vigentes consultadas el **2026-12-18** (R-12): **OWASP Top 10:2025**
(web) y **OWASP API Security Top 10:2023** (API); comprobado en
`https://owasp.org/Top10/` (redirige a 2025) y
`https://owasp.org/API-Security/` (edición 2023 vigente). El mapeo declarado en
`specs/SPEC-002-login.md`, `docs/requirements/MOD-002-login.md` y
`docs/requirements/reglas-transversales.md` se contrasta con la evidencia
ejecutada:

| Requisito | OWASP declarado | Evidencia ejecutada | Verificado |
|---|---|---|---|
| REQ-003, REQ-004, REQ-006 (antienumeración y fallo genérico) | A07:2025 Authentication Failures; API2:2023 Broken Authentication | `auth-flow.test.ts::CA-2, CA-3, CA-4 y CA-19` (mismo cuerpo `401 LOGIN_FAILED` y `details: []` para contraseña incorrecta, inexistente, `pending`, campos vacíos/ausentes); `auth-flow.test.ts::CA-5` | sí |
| REQ-005, REQ-014, RT-4 (CAPTCHA en servidor) | A07:2025 Authentication Failures; API6:2023 Unrestricted Access to Sensitive Business Flows | `auth-flow.test.ts::CA-6` (stub `siteverify`: válido, invalid-input-response, timeout-or-duplicate, ausente, 503 fail-closed sin consumir intento); `google-recaptcha-verifier.test.ts`; `CaptchaWidget.test.tsx` | sí |
| REQ-009, REQ-015, RT-5 (rate limit y fuerza bruta) | API4:2023 Unrestricted Resource Consumption; A07:2025 Authentication Failures | `auth-flow.test.ts::CA-7` (5/15 min por IP y por correo independientes, solo fallos, éxito no reinicia, ventana caduca, 429 con `Retry-After`); `pg-login-rate-limiter.test.ts` | sí |
| REQ-013, RT-1 (hash de contraseña) | A04:2025 Cryptographic Failures; API2:2023 Broken Authentication | `auth-flow.test.ts::CA-15` (scrypt real `N=32768,r=8,p=3`, sal única, hashes distintos, sin texto plano; solo la correcta verifica); `scrypt-password-hasher.test.ts` | sí |
| REQ-016, REQ-021, P-8 (sesión, regeneración, CSRF) | A01:2025 Broken Access Control; A07:2025 Authentication Failures; API2:2023 Broken Authentication | `auth-flow.test.ts::CA-1 y CA-10`, `CA-9`, `CA-11`, `CA-18` (cookie `Secure`, `HttpOnly`, `SameSite=Lax`, persistente; regeneración de token y CSRF; 403 `CSRF_INVALID` en login/logout/mutación; sesión previa anónima borrada) | sí |
| REQ-019 (logout) | A01:2025 Broken Access Control; A07:2025 Authentication Failures | `auth-flow.test.ts::CA-9` (invalida solo la sesión actual, cookie reutilizada no accede, otra sesión del usuario sigue válida, idempotente sin sesión) | sí |
| REQ-020, P-7 (registro de eventos) | A09:2025 Security Logging and Alerting Failures | `auth-flow.test.ts::CA-12` (eventos estructurados con `requestId`, `ipAddress`, `userId`, `reason`, `dimension`, `retryAfterSeconds`; sin contraseña, hash, correo completo, tokens ni CAPTCHA; sin alertas en tiempo real, D-2 aceptada) | sí |
| REQ-012, RT-7 (acceso a módulos privados) | A01:2025 Broken Access Control; API6:2023 Unrestricted Access to Sensitive Business Flows | `auth-flow.test.ts::CA-18` (middleware real contra PostgreSQL: anónima/pending/logout 401; activa 200; CSRF en mutaciones); `auth-middlewares.test.ts` | sí |
| REQ-017, RT-2 (HTTPS/HSTS/TLS) | A04:2025 Cryptographic Failures; A02:2025 Security Misconfiguration | `auth-flow.test.ts::CA-16` (301 HTTP→HTTPS, HSTS `max-age=31536000; includeSubDomains`, `nosniff`, `DENY`, política TLS 1.2/1.3 en `reference-proxy.conf`); `security.test.ts` | sí |
| REQ-018, RT-3 (OWASP vigente) | Todas las categorías vigentes; declaradas A01/A02/A04/A07/A09:2025 y API2/API4/API6:2023 | Esta sección fechada 2026-12-18 con evidencia por categoría; **F-1 abierto** en compilación/empaquetado (no es un control OWASP de autenticación) | sí (evidencia emitida; F-1 abierto) |

### Conformidad visual (Puerta 3b · `system.md` v1.3)

- **Tokens:** `apps/web/tests/design/Conformance.test.tsx` lee
  `docs/design/prototypes/system.md` v1.3 y exige los tokens con nombres y
  valores idénticos a `apps/web/src/styles/tokens.css`; prohíbe colores
  literales fuera de `tokens.css` y `box-shadow`. Verde en `pnpm test` y
  `pnpm test:coverage` (v1.3 no cambia tokens respecto a v1.2).
- **Contraste declarado:** el mismo test recalcula con tolerancia ±0,05 todos
  los pares de contraste de `system.md` y exige ≥3:1 (interfaz/foco) y ≥4,5:1
  en los pares de texto. Verde.
- **Accesibilidad automatizada:** `LoginConformance.test.tsx` ejecuta axe-core
  (sin violaciones críticas/serias; `color-contrast` desactivado en jsdom y
  medido aparte) sobre P-01 en carga, inicial, 401, 429, 503, 403 y red,
  P-01b y P-04 (sesión activa y error de logout), en es/en. Verde.
- **Foco, objetivos táctiles 44×44 px, reflow a 320 px, contraste real en
  Chromium y capturas:** el escenario
  `apps/e2e/tests/login.spec.ts::conformidad visual medible…` está preparado
  pero **NO EJECUTADO** por F-1 (el build web falla). No se generaron
  `docs/verification/evidence/mod-002-login-320.png` ni
  `mod-002-login-desktop.png`; esta evidencia queda **pendiente**.
- **Feedback de interacción:** `LoginConformance.test.tsx` midió el envío de
  login en **12,54 ms** (≤100 ms); la validación del registro en la ejecución
  final midió 29,36 ms.

### Mediciones y presupuestos

- **Backend (PostgreSQL real, proveedores externos simulados; última ejecución
  de `pnpm test:coverage`):**
  - Login interno: p95 **370,48 ms** (≤800 ms), p99 **370,48 ms** (≤1,5 s);
    `pnpm test` midió p95/p99 400,31 ms.
  - Login extremo a extremo con CAPTCHA simulado de 100 ms: p95 **477,03 ms**
    (≤2,5 s); `pnpm test` 516,68 ms.
  - `GET /api/v1/auth/session`: p95 **4,52 ms** (≤100 ms).
  - `POST /api/v1/auth/logout`: p95 **6,04 ms** (≤100 ms).
  - Rate limit: `check` p95 **2,58 ms**, `recordFailure` p95 **5,27 ms**
    (≤50 ms).
  - Búsqueda de usuario por correo p95 **1,11 ms** y de sesión por `token_hash`
    p95 **1,16 ms** (≤20 ms).
  - Consultas por login: **5** máximo y media (≤7; sin N+1).
  - Scrypt `N=2^15, r=8, p=3` (ADR-0006): mediana **338,87 ms** (muestras
    313,6–340,3 ms) en `test:coverage`; 344,39 ms en `pnpm test`. Se aplica la
    desviación aceptada **P-1 de MOD-001** (dcs, 2026-12-17): en entorno local
    se acepta la medición observada (~346–424 ms/hash); no se rebaja el
    presupuesto de referencia ni se declara cumplido ≤250 ms.
- **Timeout de CAPTCHA ≤5 s fail-closed:** verificado por pruebas de adaptador
  (`google-recaptcha-verifier.test.ts` con timeout 30 ms y 5xx → 503) y
  `auth-flow.test.ts::CA-6`.
- **Frontend:**
  - Chunk de ruta ≤150 KB gzip: **NO VERIFICADO**; el build de la web falla
    por F-1 y no se puede medir el bundle.
  - Lighthouse móvil LCP ≤2,5 s, CLS ≤0,1, INP ≤200 ms: **NO VERIFICADO**. No
    hay herramienta/entorno Lighthouse controlado en este rol y no existe
    decisión del propietario que los retire para MOD-002.
  - Interacción de formulario ≤100 ms: **12,54 ms** en `LoginConformance`.

### Desviaciones declaradas

| Id | Norma | Estado en esta ejecución |
|---|---|---|
| D-1 | OWASP Top 10:2025 A07 Authentication Failures (sin MFA) | Vigente; aceptada por dcs (2026-12-18); riesgo residual documentado; no bloquea |
| D-2 | OWASP Top 10:2025 A09 Security Logging and Alerting Failures (sin alertas en tiempo real) | Vigente; aceptada por dcs (2026-12-18); el registro estructurado de eventos sí se verifica |
| D-3 | §3.1 Gestión de sesiones y OWASP Top 10:2025 A07 (sesión sin caducidad) | Vigente; aceptada por dcs (2026-12-18); mitigada con `Secure`/`HttpOnly`/`SameSite=Lax`, HTTPS/HSTS y logout en servidor |
| F-1 | Compilación de `@dcs723/contracts` (`tsc -p tsconfig.build.json`) | **Abierto · bloqueante** (ver §Fallos) |

### Fallos

- **F-1 · Bloqueante · Dueño: implementer (TASK-001 / `packages/contracts`).**
  El build de `packages/contracts` falla y bloquea la construcción de las
  imágenes Docker de API, migraciones y web, por lo que `pnpm e2e` no puede
  ejecutarse.
  - **Reproducción:** `pnpm e2e` → `scripts/e2e.sh` ejecuta
    `docker compose ... up -d --build`; los builds de `api`, `web` y `migrate`
    ejecutan `RUN pnpm --filter @dcs723/contracts build`, que termina con
    exit code 2:
    ```
    src/registration-validation.ts(100,7): error TS2304: Cannot find name 'TextEncoder'.
    src/registration-validation.ts(205,32): error TS7017: Element implicitly has an 'any' type because type 'typeof globalThis' has no index signature.
    ```
  - **Causa:** `packages/contracts/tsconfig.json` hereda
    `lib: ["ES2022"]` de `tsconfig.base.json` sin `DOM` ni tipos de Node;
    `packages/contracts` no declara `@types/node`. Los helpers añadidos en
    TASK-001 para MOD-002 usan `TextEncoder` en `hashTokenSha256` (línea 100) y
    `globalThis.crypto` en `generateOpaqueToken` (línea 205); `tsconfig.build.json`
    no tiene esos tipos disponibles en el build limpio de Docker.
  - **Efecto:** no se construyen las imágenes; el stack E2E no arranca; las
    pruebas E2E de `apps/e2e/tests/login.spec.ts`, las capturas
    `mod-002-login-{320,desktop}.png`, la conformidad visual en Chromium y la
    medición del chunk gzip no se ejecutan. En CI/despliegue el mismo paso
    impediría construir la aplicación.
  - **No corregido** por el test-engineer (prohibido editar producción). La
    corrección debe ser del implementer: declarar los tipos/lib necesarios en
    `packages/contracts` (p. ej. `DOM` o tipos adecuados para `TextEncoder` y
    `crypto`), manteniendo el paquete utilizable en navegador y Node.

- **F-2 · Observación no bloqueante · Dueño: implementer (TASK-017/ rutas).**
  La ruta reservada `/forgot-password` no tiene entrada propia en
  `apps/web/src/App.tsx`: el `else` final renderiza `RegisterPage`, de modo que
  navegar a `/forgot-password` muestra el formulario de registro. No implementa
  lógica ni pantalla de recuperación (CA-13 no se incumple por contenido de
  recuperación) pero contradice `docs/architecture/MOD-002-login.md` §2.3
  («MOD-002 no implementa lógica ni pantalla en esta ruta»). No se pudo
  confirmar en navegador por F-1; se observa por lectura de `App.tsx` líneas
  56–63. No es bloqueante para una entrega futura si el propietario acepta el
  fallback hasta MOD-003, pero debe resolverse o declararse.

- **Limitación de entorno del rol:** `pnpm lint` y `pnpm typecheck` no son
  ejecutables por `sdd-test-engineer` (`Permission denied: shell`). El fallo de
  compilación equivalente de `packages/contracts` se evidenció en `pnpm e2e`
  (F-1). La ejecución de `lint`/`typecheck` completos corresponde al
  orchestrator.

### Conclusión

Las 462 pruebas unitarias, de integración contra PostgreSQL real y de contrato
están en verde; la cobertura supera los umbrales sin rebajarlos (API 96,09 %
líneas / 85,96 % ramas; web 93,99 % / 89,27 %); las cuatro migraciones se
aplican, revierten y re-aplican tres veces contra PostgreSQL 16 real; los
presupuestos de rendimiento de backend medidos con PostgreSQL real se cumplen
(login interno p95 370,48 ms, extremo simulado p95 477,03 ms, 5 consultas por
login, etc.); los `CA-1` a `CA-19` tienen pruebas ejecutadas en verde y la
evidencia OWASP fechada el 2026-12-18 está emitida.

No obstante, el veredicto es **NO CONFORME** por el defecto bloqueante **F-1**:
el build TypeScript de `@dcs723/contracts` falla dentro del build Docker, de
modo que `pnpm e2e` no puede levantar el stack ni ejecutar los 8 escenarios E2E
preparados, no se generan las capturas de evidencia ni se puede medir el chunk
de ruta; además Lighthouse LCP/CLS/INP no está verificado y `pnpm lint`/
`pnpm typecheck` no son ejecutables por este rol. No se declara `CONFORME` con
estas verificaciones sin ejecutar.

### Tablero (R-7/R-9)

`pnpm taiga:sync verify` → PASS (proyecto `dcs723`, modo kanban, sin dejar
elementos de prueba). Al iniciar la Fase 6 se movieron una a una con
`pnpm taiga:sync status` y releyendo cada respuesta las historias
`US-001`–`US-007`: `New` → `Ready for test`. Dado el veredicto `NO CONFORME`,
se devolvieron una a una a `In progress`, también releídas:
`US-001`–`US-007`: `Ready for test` → **`In progress`**. No se movió ninguna
tarea ni historia a `Done`.

## Puerta 5 — Entrega

- **Aprobado por:** pendiente (no solicitada; veredicto `NO CONFORME`) ·
  **Fecha:** pendiente

## Re-verificación 2026-12-18 — Correcciones de Fase 5 (`46a5380`)

- **Veredicto:** **NO CONFORME** (F-1 y F-2 cerrados; nuevo defecto **F-3**
  bloqueante en P-04).
- **Rama:** `feat/MOD-002-fase6-verificacion` (con el merge de las correcciones
  de Fase 5 `46a5380`).
- **Alcance:** MOD-002 · SPEC-002. Ediciones OWASP vigentes consultadas el
  **2026-12-18**: OWASP Top 10:2025 y OWASP API Security Top 10:2023.

### Estado de F-1 y F-2

- **F-1 · CERRADO con evidencia.** `packages/contracts/src/registration-validation.ts`
  sustituye `TextEncoder` por un codificador UTF-8 manual (`utf8Bytes`) y tipa
  el acceso a `globalThis.crypto` mediante `CryptoLike`. En `pnpm e2e` los
  pasos `RUN pnpm --filter @dcs723/contracts build` de `api` y `web` terminan
  `DONE`; también terminan `DONE` los builds `tsc -p tsconfig.build.json` de
  `api` y `web` (`tsc && vite build`, 49 módulos) y se construyen y arrancan
  las imágenes `dcs723-e2e-api`, `dcs723-e2e-web` y `dcs723-e2e-migrate`.
- **F-2 · CERRADO con evidencia.** `apps/web/src/App.tsx` atiende
  `FRONTEND_FORGOT_PASSWORD_ROUTE` con `<main className="route-reserved" />`
  (ruta reservada vacía, sin lógica ni pantalla de recuperación). La prueba
  unitaria nueva `App.test.tsx::mantiene /forgot-password reservada sin
  renderizar Registro ni recuperación` pasa (web 153/153) y el escenario E2E
  nuevo `login.spec.ts::P-03: /forgot-password es una ruta reservada vacía sin
  recuperación ni registro` pasa en Chromium (sin `heading`, sin `form`, sin
  texto de recuperación y sin llamadas a `/api/v1/`).

### Comandos ejecutados

- `pnpm test` → **exit 0**. `packages/contracts`: 30/30; `apps/api`: 280/280;
  `apps/web`: 153/153. Total **463 pruebas en verde**, sin regresiones.
- `pnpm test:coverage` → **exit 0**. Umbrales sin rebajar:
  - API: **96,09 %** líneas/statements · **85,96 %** ramas · **93,41 %**
    funciones.
  - Web: **93,99 %** líneas/statements · **89,29 %** ramas · **92,38 %**
    funciones.
  - PostgreSQL 16 real (`dcs723_test`, `dcs723_migrate_test`,
    `dcs723_perf_test`): las cuatro migraciones se aplican, revierten y
    re-aplican tres veces seguidas; sin regresiones.
- `pnpm e2e` → **exit 1**. El stack E2E se construye y arranca correctamente;
  Playwright ejecuta **19 pruebas: 18 pasan y 1 falla** por el defecto **F-3**
  (`login.spec.ts::P-01 → P-04 → P-02 → P-01: login exitoso, raíz autenticada
  y logout con aviso`). Pasan health/CSP, registro, confirmación, los estados
  de error de login (401/429/503/403 con reintento/red), i18n en, P-01b/P-04,
  la ruta reservada `/forgot-password`, la conformidad visual de login y el
  resto de flujos.
- `pnpm lint` / `pnpm typecheck` → no ejecutables por la política de permisos
  del rol (`Permission denied: shell`); los builds `tsc -p tsconfig.build.json`
  de `contracts`, `api` y `web` pasan dentro de `pnpm e2e`.

### Defecto F-3 (bloqueante)

- **F-3 · Bloqueante · Dueño: implementer (TASK-017/TASK-023, layout de P-04).**
  En la página raíz autenticada P-04 (`/`), el selector global de idioma
  (`.language-switcher`, `position: fixed; top: 12px; right: 12px; z-index: 20`)
  se superpone al botón «Cerrar sesión» (`#logout-button`, dentro de
  `.root-tools`, alineado a la esquina superior derecha). El botón recibe el
  foco y el logout del backend funciona, pero el clic de puntero en su centro
  lo intercepta el botón «Español» del selector de idioma; el usuario no puede
  cerrar sesión con el ratón desde P-04.
  - **Reproducción:** `pnpm e2e` → 1 fallo / 18 pass. Diagnóstico en el test:
    `rect = {top:24, right:1256, bottom:74, left:1122}` a 1280×720 y
    `document.elementFromPoint(centro)` devuelve
    `{"targetTag":"BUTTON","targetId":"","targetText":"Español"}` en lugar de
    `logout-button`.
  - **Efecto:** incumple CA-9 en su camino observable de interfaz (el usuario
    autenticado no puede cerrar sesión con el puntero en P-04) y el presupuesto
    de accesibilidad de controles no ocultados/operables; la sesión sí se
    invalida cuando el logout se invoca por API o teclado.
  - **Evidencia:** `apps/e2e/tests/login.spec.ts` (aserción
    `elementFromPoint` antes de `logoutButton.click()`), salida de `pnpm e2e`
    (18 passed / 1 failed) y `apps/e2e/test-results/.../error-context.md`.
  - **No corregido** por el test-engineer (prohibido editar producción).

### Matriz de cobertura actualizada

| CA | Resultado en esta re-verificación | Evidencia nueva o vigente |
|---|---|---|
| CA-1 | CONFORME | Integración `auth-flow.test.ts::CA-1 y CA-10`; E2E login llega a P-04 y verifica sesión/raíz (el fallo posterior es F-3) |
| CA-2 | CONFORME | `auth-flow.test.ts::CA-2, CA-3, CA-4 y CA-19`; E2E 401 en verde |
| CA-3 | CONFORME | `auth-flow.test.ts`; E2E 401 en verde |
| CA-4 | CONFORME | `auth-flow.test.ts`; unitarios `login-user.test.ts`; E2E 401 en verde |
| CA-5 | CONFORME | `auth-flow.test.ts::CA-5` |
| CA-6 | CONFORME | `auth-flow.test.ts::CA-6` (stub `siteverify`); E2E 401/503/red en verde |
| CA-7 | CONFORME | `auth-flow.test.ts::CA-7`; E2E 429 en verde |
| CA-8 | CONFORME | `auth-flow.test.ts::CA-8`; E2E verifica ausencia de «recordarme»/caducidad y P-01b |
| CA-9 | **NO CONFORME** | Backend/logout y P-01b pasan, pero en P-04 el clic de «Cerrar sesión» queda cubierto por el selector de idioma (F-3) |
| CA-10 | CONFORME | `auth-flow.test.ts::CA-1 y CA-10` |
| CA-11 | CONFORME | `auth-flow.test.ts::CA-11` y `CA-18`; E2E 403 con reintento en verde |
| CA-12 | CONFORME | `auth-flow.test.ts::CA-12` |
| CA-13 | CONFORME | E2E `P-03: /forgot-password es una ruta reservada vacía…` en verde; `App.test.tsx` P-03 en verde; F-2 cerrado |
| CA-14 | CONFORME | `LoginPage.test.tsx`, `App.test.tsx`, `LoginConformance.test.tsx`; E2E `?lang=en` y cambio a español en verde |
| CA-15 | CONFORME | `auth-flow.test.ts::CA-15` |
| CA-16 | CONFORME | `auth-flow.test.ts::CA-16`; `security.test.ts` |
| CA-17 | CONFORME | Este informe, OWASP consulta 2026-12-18; sin hallazgos de seguridad abiertos; F-3 es defecto de UI, no de control OWASP |
| CA-18 | CONFORME | `auth-flow.test.ts::CA-18`; E2E P-01b/P-04 (redirección sin sesión a `/login`) en verde |
| CA-19 | CONFORME | `auth-flow.test.ts::CA-2, CA-3, CA-4 y CA-19`; E2E 401 en verde |

Criterios sin cobertura: **ninguno**. Único criterio no conforme: **CA-9** por
F-3.

### Conformidad visual y rendimiento (evidencia que faltaba por F-1)

- **Conformidad visual en Chromium (`login.spec.ts::conformidad visual…`, en
  verde):** a 320 px sin scroll horizontal (`scrollWidth <= clientWidth`);
  objetivos táctiles ≥44×44 px en `#email`, `#password`, `#toggle-password`,
  `#submit-btn`, `.captcha-audio`, `#login-forgot-link` y `.language-button`;
  foco visible en `#submit-btn` (`outline-style: solid`, ancho ≥2 px);
  contraste ≥4,5:1 en título sobre `--paper`, texto de botón sobre `--primary`
  y alerta sobre `--error-bg`; tokens `--primary=#3b2e8c`,
  `--ink=#221c35`, `--focus=#0b5fff`. Capturas generadas:
  `docs/verification/evidence/mod-002-login-320.png` y
  `docs/verification/evidence/mod-002-login-desktop.png`.
- **Tokens, ratios y axe-core:** `Conformance.test.tsx` y
  `LoginConformance.test.tsx` en verde (P-01, P-01b, P-04, es/en).
- **P-04:** la superposición del selector de idioma sobre «Cerrar sesión» es
  F-3; la conformidad visual de P-04 no se declara cumplida.
- **Chunk gzip (build de `web` en `pnpm e2e`):** entrada `index-*.js`
  **50,77 KB gzip**, `LoginPage` **2,26 KB gzip**, `RootPage` **0,58 KB gzip**,
  CSS **2,73 KB gzip** (≤150 KB gzip).
- **Rendimiento (última ejecución de `pnpm test:coverage`, PostgreSQL real):**
  login interno p95 **450,14 ms** / p99 **450,14 ms** (≤800 / ≤1500);
  login extremo con CAPTCHA simulado 100 ms p95 **495,73 ms** (≤2500);
  session p95 **5,26 ms** (≤100); logout p95 **5,92 ms** (≤100); rate limit
  check p95 **2,35 ms** / recordFailure p95 **5,32 ms** (≤50); búsqueda usuario
  p95 **1,59 ms** / sesión por hash p95 **1,09 ms** (≤20); **5** consultas por
  login (≤7, sin N+1); scrypt mediana **322,77 ms** (muestras 322,4–336,6 ms;
  P-1 aceptada en entorno local).
- **Interacción de formulario ≤100 ms:** `LoginConformance` midió **7,16 ms**
  en `pnpm test`; 27,58 ms en `test:coverage` la validación del registro.
- **Lighthouse móvil (LCP/CLS/INP):** sigue **NO VERIFICADO** (sin herramienta
  en este rol y sin decisión del propietario que lo retire para MOD-002).

### Desviaciones declaradas

| Id | Norma | Estado en esta re-verificación |
|---|---|---|
| D-1 | OWASP Top 10:2025 A07 Authentication Failures (sin MFA) | Vigente; aceptada por dcs (2026-12-18) |
| D-2 | OWASP Top 10:2025 A09 (sin alertas en tiempo real) | Vigente; aceptada por dcs (2026-12-18) |
| D-3 | §3.1 Gestión de sesiones y OWASP Top 10:2025 A07 (sesión sin caducidad) | Vigente; aceptada por dcs (2026-12-18) |
| F-1 | Compilación de `@dcs723/contracts` | **Cerrado** (build contracts/api/web y E2E construyen) |
| F-2 | Ruta `/forgot-password` con fallback a Registro | **Cerrado** (ruta reservada vacía; unitario y E2E en verde) |
| F-3 | P-04: selector de idioma superpuesto a «Cerrar sesión» | **Abierto · bloqueante** (ver §Defecto F-3) |

### Conclusión

F-1 y F-2 quedan cerrados con evidencia: el build de `@dcs723/contracts` pasa
y las imágenes Docker/E2E se construyen y arrancan; `/forgot-password` es una
ruta reservada vacía verificada en unitario y en Chromium. Las 463 pruebas y
la cobertura siguen en verde, los presupuestos de rendimiento de backend se
cumplen y la conformidad visual de Login (320 px, escritorio, objetivos, foco,
contraste y capturas) queda verificada. Sin embargo, `pnpm e2e` falla en 1 de
19 pruebas por el defecto bloqueante **F-3**: en P-04 el selector global de
idioma cubre el centro del botón «Cerrar sesión», impidiendo cerrar sesión con
el puntero; **CA-9 queda NO CONFORME** y el veredicto es **NO CONFORME**. No se
mueven historias a `Done`.

### Tablero (R-7/R-9)

Dado el veredicto `NO CONFORME`, no se movió ninguna historia a `Done`. Las
historias `US-001`–`US-007` permanecen en **`In progress`**; no se movió ninguna
tarea.

## Re-verificación 2026-12-18 — Corrección de Fase 5 (`b513c80`)

- **Veredicto:** **NO CONFORME** (F-1, F-2 y F-3 cerrados; los 19 `CA` quedan
  `CONFORME`; queda sin verificar el presupuesto formal de **Lighthouse móvil
  LCP/CLS/INP** del plan y la arquitectura, sin decisión del propietario que lo
  retire y sin herramienta Lighthouse en este rol).
- **Rama:** `feat/MOD-002-fase6-verificacion` (con el merge de las correcciones
  de Fase 5 `b513c80`).
- **Alcance:** MOD-002 · SPEC-002. Ediciones OWASP vigentes consultadas el
  **2026-12-18**: OWASP Top 10:2025 y OWASP API Security Top 10:2023.

### Estado de F-1, F-2 y F-3

- **F-1 · CERRADO.** Continúa el build correcto de `@dcs723/contracts`
  (`tsc -p tsconfig.build.json`), de `api` y de `web` (`tsc && vite build`, 49
  módulos) dentro de `pnpm e2e`; imágenes Docker construidas y stack arrancado.
- **F-2 · CERRADO.** `/forgot-password` sigue siendo `<main
  className="route-reserved" />`; pasan `App.test.tsx` (7/7) y el E2E
  `P-03: /forgot-password es una ruta reservada vacía sin recuperación ni
  registro`.
- **F-3 · CERRADO con evidencia.** `apps/web/src/styles/app.css` reserva
  espacio vertical para el selector global de idioma:
  `.root-stage { padding: 76px 24px 24px; }` en escritorio y
  `@media (max-width: 420px) { .root-stage { padding: 68px 16px 16px; } }`.
  En Chromium:
  - El escenario existente `P-01 → P-04 → P-02 → P-01: login exitoso, raíz
    autenticada y logout con aviso` pasa con **clic real** en «Cerrar sesión»:
    `document.elementFromPoint` en el centro devuelve `logout-button`, navega a
    `/login` y muestra `info-status` «Sesión cerrada. Puedes iniciar sesión de
    nuevo.».
  - Nuevo escenario `F-3: P-04: Cerrar sesión es clicable a escritorio y
    320 px sin scroll horizontal` pasa en **1280×800** y **320×800**:
    `elementFromPoint(centro) = logout-button`, clic real, logout y aviso; sin
    scroll horizontal (`scrollWidth <= clientWidth`).
  - Nota de prueba: se ajustó en `login.spec.ts` la aserción del aviso de
    `toHaveText` a `toContainText` para ignorar el icono decorativo `aria-hidden`
    «i» del marcado; no cambia el comportamiento ni el criterio.

### Comandos ejecutados

- `pnpm test` → **exit 0**. `packages/contracts`: 30/30; `apps/api`: 280/280;
  `apps/web`: 154/154. Total **464 pruebas en verde**, sin regresiones.
- `pnpm test:coverage` → **exit 0**. Umbrales sin rebajar:
  - API: **96,09 %** líneas/statements · **85,96 %** ramas · **93,41 %**
    funciones.
  - Web: **93,99 %** líneas/statements · **89,29 %** ramas · **92,38 %**
    funciones.
  - PostgreSQL 16 real: cuatro migraciones aplicadas, revertidas y re-aplicadas
    3 veces; sin regresiones.
- `pnpm e2e` → **exit 0**. **20/20 pruebas en verde** (incluye los 19 escenarios
  previos y el nuevo escenario de F-3). Stack Docker completo construido y
  arrancado; health/CSP, registro, confirmación, login (todos los estados),
  i18n, P-01b/P-04, `/forgot-password`, F-3 y conformidad visual pasan.
  Capturas vigentes: `docs/verification/evidence/mod-002-login-320.png` y
  `mod-002-login-desktop.png`.
- `pnpm lint` / `pnpm typecheck` → no ejecutables por la política de permisos
  del rol (`Permission denied: shell`); los pasos `tsc -p tsconfig.build.json`
  de `contracts`, `api` y `web` terminan `DONE` en `pnpm e2e`.

### Matriz de cobertura actualizada

| CA | Resultado | Evidencia principal |
|---|---|---|
| CA-1 | CONFORME | `auth-flow.test.ts::CA-1 y CA-10`; E2E `P-01 → P-04` (sesión y raíz autenticada) |
| CA-2 | CONFORME | `auth-flow.test.ts::CA-2, CA-3, CA-4 y CA-19`; E2E 401 |
| CA-3 | CONFORME | `auth-flow.test.ts`; E2E 401 |
| CA-4 | CONFORME | `auth-flow.test.ts`; `login-user.test.ts`; E2E 401 |
| CA-5 | CONFORME | `auth-flow.test.ts::CA-5` |
| CA-6 | CONFORME | `auth-flow.test.ts::CA-6` (stub `siteverify`); E2E 401/503/red |
| CA-7 | CONFORME | `auth-flow.test.ts::CA-7`; E2E 429 |
| CA-8 | CONFORME | `auth-flow.test.ts::CA-8`; E2E sin «recordarme»/caducidad y P-01b |
| CA-9 | **CONFORME** (F-3 cerrado) | `auth-flow.test.ts::CA-9`; E2E logout real en P-04 a escritorio y 320 px, sin intercepción ni scroll horizontal; aviso `info-status` |
| CA-10 | CONFORME | `auth-flow.test.ts::CA-1 y CA-10` |
| CA-11 | CONFORME | `auth-flow.test.ts::CA-11` y `CA-18`; E2E 403 con reintento |
| CA-12 | CONFORME | `auth-flow.test.ts::CA-12` |
| CA-13 | CONFORME | E2E `P-03` ruta reservada vacía; `App.test.tsx` P-03; F-2 cerrado |
| CA-14 | CONFORME | `LoginPage.test.tsx`, `App.test.tsx`, `LoginConformance.test.tsx`; E2E `?lang=en` y cambio a español |
| CA-15 | CONFORME | `auth-flow.test.ts::CA-15`; `scrypt-password-hasher.test.ts` |
| CA-16 | CONFORME | `auth-flow.test.ts::CA-16`; `security.test.ts` |
| CA-17 | CONFORME | Este informe, OWASP consulta 2026-12-18; sin hallazgos de seguridad abiertos |
| CA-18 | CONFORME | `auth-flow.test.ts::CA-18`; E2E P-01b/P-04 (redirección sin sesión a `/login`) |
| CA-19 | CONFORME | `auth-flow.test.ts`; `login-user.test.ts`; E2E 401 |

**Criterios sin cobertura:** ninguno. **CA-9** pasa de `NO CONFORME` a
`CONFORME` al quedar cerrado F-3.

### Conformidad visual y rendimiento

- **Conformidad visual (Chromium, E2E en verde):** 320 px sin scroll
  horizontal; objetivos táctiles ≥44×44 px en `#email`, `#password`,
  `#toggle-password`, `#submit-btn`, `.captcha-audio`, `#login-forgot-link` y
  `.language-button`; foco visible en `#submit-btn` (`outline-style: solid`,
  ancho ≥2 px); contraste ≥4,5:1 en título, botón y alerta; tokens
  `--primary=#3b2e8c`, `--ink=#221c35`, `--focus=#0b5fff`. Capturas:
  `docs/verification/evidence/mod-002-login-320.png` y
  `docs/verification/evidence/mod-002-login-desktop.png`. `Conformance.test.tsx`
  y `LoginConformance.test.tsx` (axe-core P-01/P-01b/P-04, es/en) en verde.
- **Chunk gzip (build de `web` en `pnpm e2e`):** entrada `index-*.js`
  **50,77 KB gzip**, `LoginPage` **2,26 KB gzip**, `RootPage` **0,58 KB gzip**,
  CSS **2,75 KB gzip** (≤150 KB gzip).
- **Backend (última ejecución de `pnpm test:coverage`, PostgreSQL real):**
  login interno p95 **375,79 ms** / p99 **375,79 ms** (≤800 / ≤1500);
  login extremo con CAPTCHA simulado 100 ms p95 **441,97 ms** (≤2500);
  session p95 **7,51 ms** (≤100); logout p95 **7,91 ms** (≤100); rate limit
  check p95 **2,09 ms** / recordFailure p95 **6,80 ms** (≤50); búsqueda usuario
  p95 **1,66 ms** / sesión por hash p95 **1,26 ms** (≤20); **5** consultas por
  login (≤7, sin N+1); scrypt mediana **301,52 ms** (muestras 296,9–304,7 ms;
  P-1 aceptada en entorno local).
- **Interacción de formulario ≤100 ms:** `LoginConformance` midió **9,14 ms**
  en `pnpm test`; 44,80 ms en `test:coverage` la validación del registro.
- **Lighthouse móvil LCP ≤2,5 s, CLS ≤0,1, INP ≤200 ms: NO VERIFICADO.** No hay
  herramienta/entorno Lighthouse en este rol y el `docs/plan/SPEC-002.md` §
  Presupuestos de rendimiento y `docs/architecture/MOD-002-login.md` §9 lo
  mantienen para MOD-002 «salvo decisión del propietario»; no existe esa
  decisión en el repositorio. No se rebaja el umbral ni se sustituye el método.

### Desviaciones declaradas

| Id | Norma | Estado en esta re-verificación |
|---|---|---|
| D-1 | OWASP Top 10:2025 A07 Authentication Failures (sin MFA) | Vigente; aceptada por dcs (2026-12-18) |
| D-2 | OWASP Top 10:2025 A09 (sin alertas en tiempo real) | Vigente; aceptada por dcs (2026-12-18) |
| D-3 | §3.1 Gestión de sesiones y OWASP Top 10:2025 A07 (sesión sin caducidad) | Vigente; aceptada por dcs (2026-12-18) |
| F-1 | Compilación de `@dcs723/contracts` | **Cerrado** |
| F-2 | `/forgot-password` con fallback a Registro | **Cerrado** |
| F-3 | P-04: selector de idioma superpuesto a «Cerrar sesión» | **Cerrado** (E2E escritorio y 320 px) |
| P-3 | Plan/arquitectura §9: presupuesto Lighthouse móvil LCP/CLS/INP | **Pendiente / evidencia insuficiente** (sin herramienta en el rol; requiere medición en entorno con Lighthouse o decisión del propietario que lo retire) |

### Conclusión

F-1, F-2 y F-3 quedan cerrados con evidencia reproducible: el build de
contratos/API/web y las imágenes Docker pasan; `/forgot-password` es una ruta
reservada vacía; y en P-04 el botón «Cerrar sesión» es clicable con puntero a
escritorio y 320 px, sin scroll horizontal, con logout real y aviso visible.
Las **464 pruebas** y la cobertura superan los umbrales sin rebajarlos, `pnpm
e2e` pasa **20/20**, la conformidad visual de Login y el chunk gzip están
verificados, y los `CA-1`–`CA-19` quedan todos **`CONFORME`**. No se ha
detectado ningún defecto funcional, de seguridad, de accesibilidad ni de
regate.

No obstante, el veredicto es **NO CONFORME** porque el plan y la arquitectura
de MOD-002 mantienen el presupuesto **Lighthouse móvil (LCP/CLS/INP)** «salvo
decisión del propietario», no existe esa decisión y este rol no dispone de
Lighthouse ni de entorno de laboratorio móvil controlado; no se declara
`CONFORME` con un presupuesto de Fase 6 sin verificar. Resolverlo requiere la
medición Lighthouse en el entorno adecuado o la decisión del propietario que
lo retire, como se hizo con P-2 en MOD-001.

### Tablero (R-7/R-9)

Dado el veredicto `NO CONFORME`, no se movió ninguna historia a `Done`. Las
historias `US-001`–`US-007` permanecen en **`In progress`**; no se movió ninguna
tarea.

## Cierre 2026-12-18 — Decisión P-9 y veredicto final

- **Veredicto final:** **CONFORME**
- **Decisión del propietario:** **P-9** (`dcs`, **2026-12-18**), registrada en
  `docs/architecture/MOD-002-login.md` §9 (líneas 426–435) y
  `docs/plan/SPEC-002.md` §Presupuestos de rendimiento y
  §Trazabilidad de decisiones del propietario (líneas 92–100, 159–165):
  > se retira el presupuesto Lighthouse móvil (LCP ≤ 2,5 s, CLS ≤ 0,1,
  > INP ≤ 200 ms) del alcance de MOD-002 y no se tendrá en cuenta. Motivo: no
  > hay herramienta Lighthouse ni entorno móvil controlado en la Fase 6.
  > Riesgo residual: el rendimiento percibido de carga (LCP/CLS/INP) no queda
  > medido en MOD-002; los presupuestos vigentes de rendimiento frontend son el
  > tamaño del chunk de ruta (≤ 150 KB gzip) y la respuesta de interacción de
  > formulario (≤ 100 ms). No modifica requisitos ni criterios `CA` de
  > `SPEC-002`.
- **Cierre de P-3:** la observación pendiente P-3 (presupuesto Lighthouse móvil
  no verificado) queda **cerrada** por P-9: el presupuesto sale del alcance de
  MOD-002. No se modifica ningún requisito ni ningún `CA` de `SPEC-002`.
- **Riesgo residual aceptado:** el rendimiento percibido de carga
  (LCP/CLS/INP) no queda medido en MOD-002. Los presupuestos frontend vigentes
  sí están verificados en la última re-verificación: chunk de ruta **50,77 KB
  gzip** de entrada y **2,26 KB gzip** para `LoginPage` (≤150 KB), interacción
  de formulario **9,14 ms** en `pnpm test` / **44,80 ms** de validación de
  registro en `test:coverage` (≤100 ms), accesibilidad WCAG 2.1 AA (axe-core sin
  violaciones críticas/serias en P-01, P-01b y P-04 es/en; contraste, foco y
  objetivos ≥44×44 px medidos en Chromium), conformidad visual con `system.md`
  v1.3 y capturas `docs/verification/evidence/mod-002-login-{320,desktop}.png`.
  Los presupuestos de backend con PostgreSQL real (login interno/extremo,
  session, logout, rate limit, búsquedas, 5 consultas por login, scrypt con
  P-1) y el timeout de CAPTCHA ≤5 s también siguen verificados.
- **Resultados vigentes de la última re-verificación (2026-12-18, sin nueva
  ejecución):** `pnpm test` 464/464 (contracts 30, API 280, web 154);
  `pnpm test:coverage` en verde con API 96,09 % líneas / 85,96 % ramas /
  93,41 % funciones y web 93,99 % / 89,29 % / 92,38 %; `pnpm e2e` 20/20 en
  Chromium; F-1 (build de `@dcs723/contracts`), F-2 (`/forgot-password`
  reservada vacía) y F-3 (P-04 «Cerrar sesión» clicable a escritorio y 320 px
  sin scroll horizontal) cerrados con evidencia; `CA-1`–`CA-19` todos
  **`CONFORME`**, sin criterios sin cobertura; desviaciones D-1, D-2 y D-3
  aceptadas por `dcs` (2026-12-18).
- **Conclusión:** con P-9 registrada, no queda ningún criterio `CA`, presupuesto
  vigente del plan ni hallazgo abierto sin resolver. El riesgo residual de
  rendimiento percibido (LCP/CLS/INP) queda aceptado por el propietario. El
  veredicto final de MOD-002 / SPEC-002 es **CONFORME**.

### Tablero (R-7/R-9)

Con el veredicto `CONFORME` registrado en esta sección, se mueven las historias
`US-001`–`US-007` a `Done` una a una mediante `pnpm taiga:sync status`,
releyendo cada cambio. No se mueve ninguna tarea.

### Estado de tarjetas tras el cierre 2026-12-18

Movidas una a una con `pnpm taiga:sync status` y releídas en la respuesta del
comando:

- `SPEC-002/US-001 (#30)`: `In progress` → **`Done`**
- `SPEC-002/US-002 (#31)`: `In progress` → **`Done`**
- `SPEC-002/US-003 (#32)`: `In progress` → **`Done`**
- `SPEC-002/US-004 (#33)`: `In progress` → **`Done`**
- `SPEC-002/US-005 (#34)`: `In progress` → **`Done`**
- `SPEC-002/US-006 (#35)`: `In progress` → **`Done`**
- `SPEC-002/US-007 (#36)`: `In progress` → **`Done`**

No se movió ninguna tarea: su estado corresponde a la implementación.

## Puerta 5 — Entrega

- **Aprobado por:** dcs · **Fecha:** 2026-12-18
- **Registro:** aprobación registrada a solicitud del orchestrator el
  2026-12-18, con el veredicto final `CONFORME` y la decisión **P-9**
  (Lighthouse móvil LCP/CLS/INP fuera del alcance de MOD-002) y las
  desviaciones **D-1** (sin MFA), **D-2** (sin alertas en tiempo real) y
  **D-3** (sesión sin caducidad), aceptadas por dcs el 2026-12-18, como
  contexto. La sección «Puerta 5 — Entrega» de la primera ejecución
  (`NO CONFORME`) se conserva como histórica y queda superada por esta
  aprobación final.
- **Efecto:** cierre de la Puerta 5 de MOD-002 / SPEC-002.
