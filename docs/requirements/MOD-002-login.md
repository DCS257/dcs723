# Módulo: Módulo de Login

- **Identificador:** MOD-002
- **Origen:** `docs/inputs/requirements-specification-v0-6.md`, §2.2 «Módulo de Login» (y §1 «Información del proyecto» para contexto; §3.1 «Requisitos transversales de seguridad» para seguridad)
- **Aprobado por:** dcs · **Fecha:** 2026-12-18
- **Specs:** SPEC-002

> Nota de ediciones OWASP: categorías citadas según **OWASP Top 10:2025** (web) y
> **OWASP API Security Top 10:2023** (API), ediciones vigentes consultadas el
> **2026-12-18** en `https://owasp.org/Top10/` y
> `https://owasp.org/API-Security/` (R-12). La edición no se congela.
>
> **Puerta 1:** aprobada por dcs el **2026-12-18**.

## Propósito

Permitir que un usuario con **cuenta activa** se autentique en DCSTrader con su
dirección de correo electrónico y su contraseña, superando previamente un CAPTCHA,
para obtener una sesión que le dé acceso a los módulos privados y que pueda
cerrar al terminar.

DCSTrader es una herramienta web de registro, seguimiento y análisis de trading;
no es una plataforma de ejecución de órdenes
(`docs/inputs/requirements-specification-v0-6.md`, §1). El módulo es **público**:
es la puerta de entrada a los módulos privados (§1).

## Alcance

**Incluye:**
- Formulario de acceso que solicita correo electrónico y contraseña.
- Validación de credenciales y comprobación de que la cuenta está en estado
  `activo`; la comparación del correo es literal, sin normalización (RT-9; P-5).
- Mecanismo CAPTCHA en el formulario de acceso (proveedor del proyecto: Google
  reCAPTCHA, decisión P-5 de MOD-001 — dcs, 2026-12-17).
- Gestión de errores con un único mensaje genérico que no revela la existencia ni
  el estado de las cuentas (P-1).
- Control de acceso: conceder el acceso tras credenciales válidas y CAPTCHA
  superado.
- Generación y gestión de la sesión del usuario conforme a los mecanismos de
  seguridad establecidos; la sesión no caduca por tiempo (ni expiración absoluta
  ni por inactividad) y no existe opción «recordarme» (P-2; D-3).
- Regeneración del identificador de sesión tras autenticar y protección CSRF de
  login y de las operaciones autenticadas que cambien estado (P-8).
- Cierre de sesión (logout): invalida la sesión actual en servidor y limpia la
  cookie; no incluye «cerrar sesión en todos los dispositivos» en v1 (P-3).
- Protección frente a intentos reiterados de acceso no autorizado: máximo 5
  intentos fallidos cada 15 minutos por IP y por correo, con respuesta controlada
  y genérica y sin bloqueo permanente de la cuenta (P-4; limitación de intentos,
  fuerza bruta y credential stuffing).
- Registro estructurado de eventos de autenticación e intentos (P-7); las alertas
  en tiempo real quedan fuera de v1.
- Enlace visible siempre desde la página de Login a la ruta reservada al Módulo de
  Recuperar contraseña (MOD-003); sin lógica ni pantalla de recuperación en este
  módulo (P-6).
- Interfaz disponible en español e inglés.
- Requisitos de seguridad transversales aplicables, registrados en
  `docs/requirements/reglas-transversales.md` (RT-1 a RT-9).

**No incluye:**
- Registro de usuario, confirmación de correo y activación de cuenta (MOD-001 —
  Módulo de Registro).
- Recuperación o cambio de contraseña (MOD-003 — Módulo de Recuperar contraseña);
  solo el enlace de navegación hacia su ruta reservada.
- Lógica o pantalla de recuperación de contraseña en este módulo (P-6).
- Funcionalidades de los módulos privados (MOD-004 a MOD-008).
- Funcionalidades de administrador: en v1 no existen (§2.1).
- Alta o gestión de cuentas de trading y de operaciones.
- Cierre de sesión en todos los dispositivos (P-3).
- Opción «recordarme» o sesión persistente entre visitas (P-2).
- Caducidad de la sesión por tiempo: no se implementa expiración absoluta ni por
  inactividad (P-2; D-3).
- Alertas en tiempo real de eventos de autenticación (P-7; D-2).
- Segundo factor de autenticación: no figura en la entrada (ver D-1).
- Normalización del correo electrónico para autenticar: la comparación es literal
  (RT-9; P-5).

**Idiomas:** español e inglés (§1 «Información del proyecto»; RT-8).

**Referencia visual de entrada:** el documento incluye un boceto de la página de
Login (`docs/inputs/media/image1.png`, §2.2). Es una referencia para el diseño
funcional de Fase 3, no un requisito por sí mismo.

## Actores y procesos

- **Visitante** (persona no autenticada): accede a la página de Login (módulo
  público, §1).
- **Usuario con cuenta `activo`**: se autentica y obtiene acceso a la plataforma
  (§2.2).
- **Usuario con cuenta `pendiente`**: no puede autenticarse hasta confirmar su
  correo en MOD-001 (§2.2; §2.1 pasos, punto 1).
- **Usuario autenticado (con sesión activa)**: usa la plataforma y puede cerrar
  su sesión (P-3).
- **Proveedor externo de CAPTCHA**: Google reCAPTCHA; el servidor verifica contra
  él el token recibido (§3.1; decisión P-5 de MOD-001, dcs, 2026-12-17).
- **Sistema**: valida credenciales, valida el CAPTCHA, concede el acceso, crea y
  gestiona la sesión, registra los eventos de autenticación y cierra la sesión
  (§2.2; P-7).

Procesos cubiertos:
1. **Inicio de sesión**: solicitud de correo y contraseña → superación de CAPTCHA
   → validación de credenciales y de estado `activo` → concesión de acceso →
   generación de la sesión (sin caducidad, P-2; D-3) con regeneración del
   identificador de sesión (P-8).
2. **Protección de intentos de acceso**: aplicación de limitación de intentos
   (máximo 5 intentos fallidos cada 15 minutos por IP y por correo, P-4) y medidas
   frente a fuerza bruta/credential stuffing antes de conceder el acceso (§2.2;
   §3.1).
3. **Derivación a recuperación de contraseña**: el usuario sigue el enlace,
   visible siempre en la página de Login, hacia la ruta reservada a MOD-003
   (§2.2, párrafo final; P-6).
4. **Cierre de sesión**: el usuario autenticado cierra su sesión; el servidor
   invalida la sesión actual y limpia la cookie (P-3).
5. **Registro de eventos**: el sistema registra de forma estructurada los intentos
   de autenticación (exitosos y fallidos) y los disparos del límite de intentos
   (P-7).

## Requisitos

> Categorías OWASP citadas según las ediciones vigentes consultadas el
> 2026-12-18: OWASP Top 10:2025 (web) y OWASP API Security Top 10:2023 (API).

### Funcionales

- REQ-001: El sistema dispone de un módulo de autenticación (login) que permite a
  los usuarios activos acceder a la plataforma mediante su dirección de correo
  electrónico y contraseña. — Fuente:
  `requirements-specification-v0-6.md`, §2.2 «Módulo de Login», párrafo 1.
- REQ-002: El formulario de acceso solicita al usuario su dirección de correo
  electrónico y su contraseña. — Fuente:
  `requirements-specification-v0-6.md`, §2.2 «Identificación del usuario».
- REQ-003: Se comprueba que las credenciales introducidas son correctas: el correo
  corresponde a una cuenta de usuario existente y la contraseña coincide con la
  almacenada para esa cuenta. La contraseña se verifica contra su hash
  almacenado (REQ-013), nunca contra texto plano. La comparación del correo es
  literal, sin normalización: no se recortan espacios ni se ignoran
  mayúsculas/minúsculas, igual que en el registro (RT-9; P-5). — Fuente:
  `requirements-specification-v0-6.md`, §2.2 «Validación de credenciales»; §3.1
  «Almacenamiento seguro de contraseñas» (RT-1); decisión del propietario P-5
  (dcs, 2026-12-18).
- REQ-004: La validación de credenciales exige que la cuenta de usuario esté en
  estado `activo`; una cuenta en estado `pendiente` no puede iniciar sesión. —
  Fuente: `requirements-specification-v0-6.md`, §2.2 «Validación de credenciales»;
  §2.1 pasos de registro, punto 1; §1 «Módulos principales».
- REQ-005: El formulario de acceso incorpora un mecanismo CAPTCHA que permite
  verificar que el intento de autenticación procede de una persona y prevenir
  accesos automatizados. El proveedor del proyecto es Google reCAPTCHA; la
  versión/variante se concretará en Fase 3. — Fuente:
  `requirements-specification-v0-6.md`, §2.2 «Captcha»; §3.1; decisión P-5 de
  MOD-001 (dcs, 2026-12-17).
- REQ-006: Si las credenciales son incorrectas o no se supera la validación
  CAPTCHA, el sistema muestra al usuario un mensaje informativo que no revela
  información sensible sobre la existencia de cuentas. El mensaje es siempre el
  mismo y genérico para credenciales incorrectas, correo inexistente, cuenta en
  estado `pendiente` o CAPTCHA fallido; no revela la existencia ni el estado de
  la cuenta. — Fuente: `requirements-specification-v0-6.md`, §2.2 «Gestión de
  errores»; decisión del propietario P-1 (dcs, 2026-12-18).
- REQ-007: Una vez verificadas correctamente las credenciales y superado el
  CAPTCHA, el sistema permite el acceso a la plataforma. — Fuente:
  `requirements-specification-v0-6.md`, §2.2 «Control de acceso».
- REQ-008: Tras una autenticación satisfactoria, el sistema genera y gestiona la
  sesión del usuario conforme a los mecanismos de seguridad establecidos (RT-6),
  con regeneración del identificador de sesión (REQ-021). La sesión no caduca por
  tiempo: no tiene expiración absoluta ni por inactividad, y no existe opción
  «recordarme» (P-2; desviación D-3). Permanece válida hasta que el usuario cierra
  sesión (REQ-019). — Fuente: `requirements-specification-v0-6.md`, §2.2
  «Gestión de sesión»; §3.1 «Gestión de sesiones» (RT-6); decisiones del
  propietario P-2 y P-8 (dcs, 2026-12-18).
- REQ-009: El sistema dispone de mecanismos de protección frente a intentos
  reiterados de acceso no autorizado: como máximo se admiten 5 intentos fallidos
  cada 15 minutos por IP y por correo. Al superarse el límite, la respuesta es
  controlada y genérica, sin revelar si la cuenta existe, y sin bloqueo permanente
  de la cuenta. — Fuente: `requirements-specification-v0-6.md`, §2.2
  «Protección frente a intentos automatizados»; §3.1 «Protección contra fuerza
  bruta» (RT-5); decisión del propietario P-4 (dcs, 2026-12-18).
- REQ-010: La página de Login muestra siempre un enlace a la ruta reservada al
  Módulo de Recuperar contraseña (MOD-003). MOD-002 no implementa lógica ni
  pantalla de recuperación. — Fuente: `requirements-specification-v0-6.md`,
  §2.2, párrafo final; decisión del propietario P-6 (dcs, 2026-12-18).
- REQ-011: La interfaz del módulo está disponible en español e inglés. — Fuente:
  `requirements-specification-v0-6.md`, §1 «Información del proyecto»; RT-8.
- REQ-012: El acceso a los módulos privados (MOD-004 a MOD-008) queda restringido
  a usuarios logueados con cuenta activa; el Módulo de Login es la puerta de
  acceso a ellos. — Fuente: `requirements-specification-v0-6.md`, §1 «Módulos
  principales»; RT-7.
- REQ-019: El usuario autenticado puede cerrar su sesión (logout): el sistema
  invalida la sesión actual en el servidor y limpia la cookie. En v1 no existe
  «cerrar sesión en todos los dispositivos». — Fuente: decisión del propietario
  P-3 (dcs, 2026-12-18).

### No funcionales / seguridad

- REQ-013: La contraseña se verifica contra su hash almacenado, generado con un
  algoritmo específico para contraseñas (Argon2id, bcrypt o scrypt), con sal única
  por contraseña y parámetros de coste actualizados y seguros; nunca se almacena
  ni se compara en texto plano o con cifrado reversible. — Fuente:
  `requirements-specification-v0-6.md`, §3.1 «Almacenamiento seguro de
  contraseñas» (RT-1) — OWASP Top 10:2025 **A04 Cryptographic Failures**; OWASP
  API Security Top 10:2023 **API2 Broken Authentication** (consulta 2026-12-18).
- REQ-014: El CAPTCHA se valida obligatoriamente en el servidor contra el
  proveedor (Google reCAPTCHA): el servidor comprueba el token antes de conceder
  el acceso y rechaza peticiones sin token, con token expirado o ya utilizado
  cuando el proveedor lo permita; no basta con la validación en el navegador. —
  Fuente: `requirements-specification-v0-6.md`, §3.1 «Validación de CAPTCHA en
  servidor» (RT-4) — OWASP Top 10:2025 **A07 Authentication Failures**; OWASP API
  Security Top 10:2023 **API6 Unrestricted Access to Sensitive Business Flows**
  (consulta 2026-12-18).
- REQ-015: Se aplican mecanismos de limitación de intentos (rate limiting) y
  medidas de protección frente a fuerza bruta y credential stuffing sobre el
  acceso, con el límite de 5 intentos fallidos cada 15 minutos por IP y por
  correo, respuesta controlada y genérica al superarlo y sin bloqueo permanente
  de la cuenta (REQ-009; P-4). — Fuente:
  `requirements-specification-v0-6.md`, §3.1 «Protección contra fuerza bruta»
  (RT-5); §2.2 «Protección frente a intentos automatizados»; decisión del
  propietario P-4 (dcs, 2026-12-18) — OWASP Top 10:2025 **A07 Authentication
  Failures**; OWASP API Security Top 10:2023 **API4 Unrestricted Resource
  Consumption** (consulta 2026-12-18).
- REQ-016: La sesión usa identificadores seguros y cookies protegidas con los
  atributos `Secure`, `HttpOnly` y `SameSite`. La sesión no caduca por tiempo (ni
  expiración absoluta ni por inactividad) según la decisión P-2 y la desviación
  D-3. — Fuente: `requirements-specification-v0-6.md`, §3.1 «Gestión de sesiones»
  (RT-6); decisión del propietario P-2 (dcs, 2026-12-18) — OWASP Top 10:2025
  **A07 Authentication Failures**; OWASP API Security Top 10:2023 **API2 Broken
  Authentication** (consulta 2026-12-18).
- REQ-017: Todas las comunicaciones entre navegador y plataforma usan HTTPS con
  TLS 1.2 o superior; no se transmiten credenciales ni datos sensibles por HTTP
  sin cifrar; se redirige automáticamente de HTTP a HTTPS y se configura HSTS. —
  Fuente: `requirements-specification-v0-6.md`, §3.1 «Comunicaciones seguras»
  (RT-2) — OWASP Top 10:2025 **A04 Cryptographic Failures** y **A02 Security
  Misconfiguration** (consulta 2026-12-18).
- REQ-018: La plataforma implementa las medidas para prevenir, detectar y
  mitigar los riesgos de las versiones vigentes de OWASP Top 10 Web Application
  Security Risks y OWASP API Security Top 10; el cumplimiento se verifica con
  pruebas de seguridad específicas antes de producción y periódicamente. —
  Fuente: `requirements-specification-v0-6.md`, §3.1 «Requisitos de seguridad
  OWASP Top 10 Web y OWASP API Security Top 10» (RT-3) — OWASP: todas las
  categorías vigentes (Top 10:2025 y API Security Top 10:2023) (consulta
  2026-12-18).
- REQ-020: El sistema registra de forma estructurada los eventos de autenticación
  (intentos exitosos y fallidos, con el motivo del fallo sin datos sensibles —
  sin contraseña ni hash—, el `requestId` de correlación, la IP y el usuario
  cuando exista) y los disparos de la limitación de intentos (rate limit). Las
  alertas en tiempo real quedan fuera de v1. — Fuente: decisión del propietario
  P-7 (dcs, 2026-12-18); `requirements-specification-v0-6.md`, §3.1 — OWASP Top
  10:2025 **A09 Security Logging and Alerting Failures**; **A07 Authentication
  Failures** (consulta 2026-12-18).
- REQ-021: Tras una autenticación satisfactoria el sistema regenera el
  identificador de sesión. El login y las operaciones autenticadas que cambian
  estado se protegen frente a CSRF mediante cookie `SameSite` y token CSRF. —
  Fuente: decisión del propietario P-8 (dcs, 2026-12-18);
  `requirements-specification-v0-6.md`, §3.1 — OWASP Top 10:2025 **A01 Broken
  Access Control**; **A07 Authentication Failures**; OWASP API Security Top
  10:2023 **API2 Broken Authentication** (consulta 2026-12-18).

> Los requisitos de seguridad REQ-013 a REQ-018 corresponden a reglas
> transversales ya registradas como RT-1 a RT-6 en
> `docs/requirements/reglas-transversales.md` (R-5); no se duplican aquí.
> REQ-020 y REQ-021 derivan de las decisiones del propietario P-7 y P-8
> (dcs, 2026-12-18); REQ-003 cita la regla transversal RT-9.

## Capacidades funcionales (US)

- US-001: Como usuario con cuenta activa, quiero iniciar sesión con mi correo
  electrónico y contraseña para acceder a la plataforma.
  - Spec: SPEC-002 · Criterios: CA-1 · Taiga `ref`: #30.
- US-002: Como usuario, quiero que el acceso exija superar un CAPTCHA para que
  los intentos no puedan automatizarse.
  - Spec: SPEC-002 · Criterios: CA-6 · Taiga `ref`: #31.
- US-003: Como usuario, quiero ver un mensaje claro que no revele si una cuenta
  existe cuando mis credenciales o el CAPTCHA no son válidos, para corregir mi
  acceso.
  - Spec: SPEC-002 · Criterios: CA-2, CA-3, CA-4, CA-6, CA-19 · Taiga `ref`: #32.
- US-004: Como usuario, quiero que la plataforma limite los intentos de acceso
  para que nadie pueda probar contraseñas de forma masiva.
  - Spec: SPEC-002 · Criterios: CA-7 · Taiga `ref`: #33.
- US-005: Como usuario, quiero llegar desde la página de Login a la recuperación
  de mi contraseña cuando no la recuerdo.
  - Spec: SPEC-002 · Criterios: CA-13 · Taiga `ref`: #34.
- US-006: Como usuario, quiero usar el módulo de Login en español o en inglés.
  - Spec: SPEC-002 · Criterios: CA-14 · Taiga `ref`: #35.
- US-007: Como usuario autenticado, quiero cerrar mi sesión para que deje de ser
  válida al terminar.
  - Spec: SPEC-002 · Criterios: CA-9 · Taiga `ref`: #36.

## Reglas de negocio

- RB-1: Solo una cuenta en estado `activo` puede iniciar sesión; una cuenta
  `pendiente` no puede (REQ-004).
- RB-2: El acceso exige superar simultáneamente la validación de credenciales y
  la validación CAPTCHA (REQ-005, REQ-007, REQ-014).
- RB-3: El mensaje de error del login es siempre el mismo y genérico: no revela
  si el correo está registrado ni el estado de la cuenta. Se usa igual para
  credenciales incorrectas, correo inexistente, cuenta `pendiente` y CAPTCHA
  fallido (REQ-006; P-1).
- RB-4: Tras una autenticación satisfactoria se genera una sesión conforme a RT-6;
  la posesión de esa sesión es la condición para acceder a los módulos privados
  (REQ-008, REQ-012; RT-7).
- RB-5: El módulo se ofrece en español e inglés (REQ-011; RT-8).
- RB-6: La sesión no caduca por tiempo (ni expiración absoluta ni por inactividad)
  y no existe opción «recordarme»; permanece válida hasta que el usuario cierra
  sesión, que invalida la sesión actual en servidor y limpia la cookie. En v1 no
  existe «cerrar sesión en todos los dispositivos» (REQ-008, REQ-016, REQ-019;
  P-2, P-3; D-3).
- RB-7: Como máximo se admiten 5 intentos fallidos de acceso cada 15 minutos por
  IP y por correo; al superarse el límite la respuesta es controlada y genérica,
  sin revelar si la cuenta existe, y no existe bloqueo permanente de la cuenta
  (REQ-009, REQ-015; P-4).

La regla de comparación literal del correo electrónico (sin normalización) es
transversal y está registrada como RT-9 en
`docs/requirements/reglas-transversales.md`. Las demás reglas que afectan a más
de un módulo están también allí.

## Dependencias entre módulos

- **Depende de:**
  - MOD-001 Módulo de Registro: cuentas registradas, su estado (`pendiente` /
    `activo`), el hash de la contraseña y la identidad de la cuenta por correo
    electrónico (§1, §2.1, §2.2). El flujo de confirmación de MOD-001 remite al
    usuario a Login sin iniciar sesión (decisión P-8 de MOD-001, dcs,
    2026-12-17).
  - MOD-003 Módulo de Recuperar contraseña: el enlace de la página de Login se
    muestra siempre y apunta a la ruta reservada a MOD-003; MOD-002 no implementa
    lógica ni pantalla de recuperación (REQ-010; P-6, dcs, 2026-12-18).
  - Proveedor externo de CAPTCHA (Google reCAPTCHA), validado en servidor
    (§3.1; decisión P-5 de MOD-001, dcs, 2026-12-17).
- **Dependen de él:**
  - MOD-004 a MOD-008 (módulos privados): solo accesibles por usuarios logueados
    con cuenta activa (§1; RT-7).
  - MOD-001: el usuario recién activado pasa por Login (§2.1 pasos, punto 1;
    decisión P-8 de MOD-001).

## Publicación

- **Aprobado por:** dcs · **Fecha:** 2026-12-18 (Puerta 4)
- **Estado de idempotencia:** `.taiga/state.json`
- **Historias y tareas:** `US-001` → #30 · `US-002` → #31 · `US-003` → #32 · `US-004` → #33 · `US-005` → #34 · `US-006` → #35 · `US-007` → #36 · `TASK-001` → #37 · `TASK-002` → #38 · `TASK-003` → #39 · `TASK-004` → #40 · `TASK-005` → #41 · `TASK-006` → #42 · `TASK-007` → #43 · `TASK-008` → #44 · `TASK-009` → #45 · `TASK-010` → #46 · `TASK-011` → #47 · `TASK-012` → #48 · `TASK-013` → #49 · `TASK-014` → #50 · `TASK-015` → #51 · `TASK-016` → #52 · `TASK-017` → #53 · `TASK-018` → #54 · `TASK-019` → #55 · `TASK-020` → #56 · `TASK-021` → #57 · `TASK-022` → #58 · `TASK-023` → #59 · `TASK-024` → #60 · `TASK-025` → #61 · `TASK-026` → #62

### Paquete publicado (verificado)

Historias (7): US-001 → #30, US-002 → #31, US-003 → #32, US-004 → #33, US-005 → #34, US-006 → #35, US-007 → #36.

Tareas (26) y su historia padre:

- US-001: TASK-001 → #37, TASK-002 → #38, TASK-004 → #40, TASK-005 → #41, TASK-006 → #42, TASK-008 → #44, TASK-010 → #46, TASK-011 → #47, TASK-012 → #48, TASK-013 → #49, TASK-014 → #50, TASK-015 → #51, TASK-016 → #52, TASK-017 → #53, TASK-021 → #57, TASK-024 → #60, TASK-026 → #62
- US-002: TASK-020 → #56
- US-003: TASK-018 → #54
- US-004: TASK-003 → #39, TASK-009 → #45
- US-005: TASK-025 → #61
- US-006: TASK-019 → #55
- US-007: TASK-007 → #43, TASK-022 → #58, TASK-023 → #59

Todos los 33 elementos quedaron publicados, asignados a `dcs` (id 6) y
verificados releyendo (`pnpm taiga:sync list --spec SPEC-002` y `assign --all`).

## Preguntas abiertas

- [x] P-1: Si el correo existe pero la cuenta está en estado `pendiente`, ¿se
  muestra el mismo mensaje genérico que para credenciales incorrectas o un
  mensaje distinto (p. ej. «confirma tu correo»)? — Bloquea: REQ-004, REQ-006,
  RB-3 — Responde: propietario (dcs). — **Decisión (dcs, 2026-12-18):** mensaje
  genérico siempre; el mismo para credenciales incorrectas, correo inexistente,
  cuenta `pendiente` o CAPTCHA fallido; no revela estado ni existencia de la
  cuenta.
- [x] P-2: ¿Qué duración tiene la sesión y cuál es su expiración por inactividad?
  ¿Existe opción «recordarme» o sesión persistente entre visitas? — Bloquea:
  REQ-008, REQ-016, alcance — Responde: propietario (dcs) + architect. —
  **Decisión (dcs, 2026-12-18):** sesión sin caducidad (ni expiración absoluta ni
  por inactividad); no se añade opción «recordarme»; se declara como desviación
  D-3.
- [x] P-3: ¿El módulo incluye cierre de sesión (logout)? La entrada no lo
  menciona. — Bloquea: alcance y requisitos nuevos — Responde: propietario
  (dcs). — **Decisión (dcs, 2026-12-18):** se incluye logout: invalida la sesión
  actual en servidor y limpia la cookie; en v1 no existe «cerrar sesión en todos
  los dispositivos».
- [x] P-4: ¿Cuál es el límite concreto de intentos fallidos y su ventana? ¿Se
  aplica el mismo de MOD-001 (5 intentos cada 15 minutos por IP y por correo,
  P-6 de MOD-001) o uno distinto? ¿Existe bloqueo temporal de la cuenta? —
  Bloquea: REQ-009, REQ-015 — Responde: propietario (dcs) + architect. —
  **Decisión (dcs, 2026-12-18):** máximo 5 intentos fallidos cada 15 minutos por
  IP y por correo, con respuesta controlada/genérica al superar el límite, sin
  revelar si la cuenta existe y sin bloqueo permanente de la cuenta.
- [x] P-5: ¿La comparación del correo electrónico en el login es literal, sin
  normalización (ni recorte de espacios ni ignorar mayúsculas/minúsculas), igual
  que en el registro (P-3 de MOD-001)? Si se confirma, la regla pasa a ser
  transversal (RT-9) por afectar a MOD-001, MOD-002 y MOD-003. — Bloquea:
  REQ-003 — Responde: propietario (dcs). — **Decisión (dcs, 2026-12-18):**
  confirmada la comparación literal, sin normalización; se registra RT-9.
- [x] P-6: ¿El enlace de recuperación de contraseña se muestra en la página de
  Login aunque MOD-003 aún no esté implementado? — Bloquea: REQ-010, alcance —
  Responde: propietario (dcs). — **Decisión (dcs, 2026-12-18):** el enlace se
  muestra siempre en la página de Login y apunta a la ruta reservada a MOD-003;
  MOD-002 no implementa lógica ni pantalla de recuperación.
- [x] P-7: ¿Se exige registro/auditoría de los intentos de acceso (exitosos y
  fallidos) y alertas? No figura en la entrada; OWASP Top 10:2025 A09 Security
  Logging and Alerting Failures lo recomienda. — Bloquea: requisito nuevo (ver
  D-2) — Responde: propietario (dcs). — **Decisión (dcs, 2026-12-18):** se
  incluye registro estructurado de eventos de autenticación (intentos exitosos y
  fallidos, motivo de fallo sin datos sensibles, `requestId`, IP y usuario cuando
  exista) y de disparos del rate limit; las alertas en tiempo real quedan fuera
  de v1.
- [x] P-8: ¿Se exige protección frente a CSRF y regeneración del identificador de
  sesión tras autenticar? No está explícito en la entrada; OWASP Top 10:2025
  A01 Broken Access Control y A07 Authentication Failures lo recomiendan. —
  Bloquea: ampliación de REQ-016 y REQ-018 — Responde: propietario (dcs) +
  architect. — **Decisión (dcs, 2026-12-18):** se incluye regeneración del
  identificador de sesión tras autenticar y protección CSRF (cookie `SameSite` y
  token CSRF) en login y en las operaciones autenticadas que cambien estado.

> No quedan preguntas abiertas pendientes de decisión para la Puerta 1.

## Desviaciones declaradas

- D-1: OWASP Top 10:2025 **A07 Authentication Failures** (recomienda
  autenticación multifactor) — Motivo: la entrada solo exige correo, contraseña y
  CAPTCHA; no contempla un segundo factor — Riesgo residual: el robo o
  reutilización de la contraseña basta para acceder; un credential stuffing que
  supere el CAPTCHA no se detiene por este medio — Estado: aceptada por dcs,
  2026-12-18.
- D-2: OWASP Top 10:2025 **A09 Security Logging and Alerting Failures**
  (recomienda registrar y alertar sobre fallos de autenticación) — Motivo: la
  entrada no exige alertas; con P-7 se incluye el registro estructurado de eventos
  de autenticación e intentos, pero las alertas en tiempo real quedan fuera de v1
  — Riesgo residual: los intentos de fuerza bruta o credential stuffing quedan
  registrados, pero no generan alertas en tiempo real — Estado: aceptada por dcs,
  2026-12-18.
- D-3: §3.1 «Gestión de sesiones» (establecer tiempos de expiración adecuados) y
  OWASP Top 10:2025 **A07 Authentication Failures** — Motivo: decisión del
  propietario P-2 de que la sesión no caduque (ni expiración absoluta ni por
  inactividad) — Riesgo residual: una sesión secuestrada permanece válida
  indefinidamente; se mitiga con cookies `Secure`/`HttpOnly`/`SameSite`, HTTPS y
  el cierre de sesión (REQ-016, REQ-017, REQ-019) — Estado: aceptada por dcs,
  2026-12-18.
