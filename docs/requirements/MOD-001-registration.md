# Módulo: Módulo de Registro

- **Identificador:** MOD-001
- **Origen:** `docs/inputs/requirements-specification-v0-6.md`, sección 2.1 «Módulo de Registro» (y §3.1 «Requisitos transversales de seguridad» para seguridad; §1 «Información del proyecto» para contexto)
- **Aprobado por:** dcs · **Fecha:** 2026-12-17
- **Specs:** pendiente

> Nota de ediciones OWASP: categorías citadas según **OWASP Top 10:2025** (web) y
> **OWASP API Security Top 10:2023** (API), ediciones vigentes consultadas el
> **2026-12-17** en `https://owasp.org/Top10/` y
> `https://owasp.org/API-Security/` (R-12). La edición no se congela.

## Propósito

Permitir que una persona cree una cuenta de acceso a DCSTrader con un correo
electrónico y una contraseña, de modo que pueda quedar registrada como usuario
de la plataforma y, tras confirmar su correo, disponer de una cuenta activa para
acceder a los módulos privados.

DCSTrader es una herramienta web de registro, seguimiento y análisis de trading;
no es una plataforma de ejecución de órdenes (`docs/inputs/requirements-specification-v0-6.md`, §1).

## Alcance

**Incluye:**
- Formulario de registro con correo electrónico, contraseña y su confirmación.
- Validación de formato y unicidad del correo electrónico.
- Validación de requisitos de contraseña y de la confirmación.
- Opción de mostrar contraseña y confirmación.
- Mecanismo CAPTCHA en el formulario de registro.
- Información de errores de registro al usuario.
- Creación de la cuenta y almacenamiento seguro de las credenciales.
- Envío de correo de confirmación y activación de la cuenta al confirmar el enlace.
- Requisitos de seguridad transversales aplicables al módulo (ver
  `docs/requirements/reglas-transversales.md`).

**No incluye:**
- Login, autenticación y gestión de sesión (MOD-002 — Módulo de Login).
- Recuperación de contraseña (MOD-003 — Módulo de Recuperar contraseña).
- Funcionalidades de administrador: en v1 no existen (§2.1).
- Módulos privados (Configuración, Dashboard, Operaciones, Histórico,
  Estadísticas).
- Gestión de cuentas de trading ni de operaciones.
- Importación desde brókeres (v2 futura, §1).

**Idiomas:** español e inglés (§1, «Información del proyecto»).

## Actores y procesos

- **Visitante** (persona no autenticada): inicia el registro (módulo público, §1).
- **Usuario registrado en estado `pendiente`**: debe confirmar su correo para
  activar la cuenta (§2.1).
- **Usuario con cuenta `activa`**: resultado del proceso; podrá acceder a los
  módulos privados (§1).
- **Proveedor del servicio CAPTCHA**: servicio externo contra el que el servidor
  valida el token (§3.1).
- **Servicio de correo electrónico**: canal de envío del correo de confirmación
  (§2.1).

Procesos cubiertos:
1. **Alta de usuario**: introducción y validación de datos → superación de
   CAPTCHA → creación de cuenta en estado `pendiente` → envío de correo de
   confirmación.
2. **Confirmación de correo**: acceso al enlace recibido → confirmación →
   cambio de estado de la cuenta a `activo`.

## Requisitos

> Ediciones OWASP vigentes consultadas el 2026-12-17: OWASP Top 10:2025 (web) y
> OWASP API Security Top 10:2023 (API).

### Funcionales

- REQ-001: El sistema permite registrar un usuario mediante dirección de correo
  electrónico y contraseña para crear una cuenta de acceso. — Fuente:
  `requirements-specification-v0-6.md`, §2.1 «Módulo de Registro».
- REQ-002: Se valida que la dirección de correo electrónico tenga un formato
  válido. El correo se evalúa tal cual se introduce, sin normalización (no se
  recortan espacios ni se ignoran mayúsculas/minúsculas). — Fuente:
  `requirements-specification-v0-6.md`, §2.1 «Módulo de Registro»; Decisión del
  propietario P-3 (dcs, 2026-12-17).
- REQ-003: Se valida que la dirección de correo electrónico no se encuentre
  previamente registrada en el sistema. La comparación es literal, sin
  normalización (no se recortan espacios ni se ignoran mayúsculas/minúsculas); un
  correo existente en estado `pendiente` se rechaza igual que una cuenta ya
  existente. — Fuente: `requirements-specification-v0-6.md`, §2.1 «Módulo de
  Registro»; Decisiones del propietario P-2 y P-3 (dcs, 2026-12-17).
- REQ-004: La contraseña debe tener entre 8 y 15 caracteres e incluir al menos
  una mayúscula, una minúscula, un número y un carácter especial. La longitud se
  mide en caracteres y el máximo de 15 es deliberado; «carácter especial» es un
  símbolo ASCII imprimible no alfanumérico. — Fuente:
  `requirements-specification-v0-6.md`, §2.1 «Módulo de Registro»; Decisión del
  propietario P-4 (dcs, 2026-12-17).
- REQ-005: Se solicita introducir la contraseña dos veces para evitar errores
  durante el registro (confirmación de contraseña). — Fuente:
  `requirements-specification-v0-6.md`, §2.1 «Módulo de Registro».
- REQ-006: El usuario puede mostrar la contraseña introducida y su confirmación.
  — Fuente: `requirements-specification-v0-6.md`, §2.1 «Módulo de Registro».
- REQ-007: El formulario de registro incorpora un mecanismo CAPTCHA que permite
  verificar que la solicitud la realiza una persona y no un proceso automatizado.
  El proveedor de CAPTCHA es Google reCAPTCHA; la versión/variante se concretará
  en Fase 3. — Fuente: `requirements-specification-v0-6.md`, §2.1 «Módulo de
  Registro»; Decisión del propietario P-5 (dcs, 2026-12-17).
- REQ-008: El sistema informa al usuario de los errores del proceso de registro:
  dirección de correo no válida, cuenta ya existente, contraseña que no cumple
  los requisitos y validación CAPTCHA incorrecta. El mensaje para el caso de
  cuenta ya existente es genérico y no revela si el correo está registrado. —
  Fuente: `requirements-specification-v0-6.md`, §2.1 «Módulo de Registro»;
  Decisión del propietario P-7 (dcs, 2026-12-17).
- REQ-009: Superadas todas las validaciones, el sistema crea la cuenta de usuario
  y almacena las credenciales de forma segura. — Fuente:
  `requirements-specification-v0-6.md`, §2.1 «Módulo de Registro».
- REQ-010: Tras el registro, la cuenta del usuario queda en estado `pendiente` y
  la aplicación envía un correo electrónico de confirmación. El enlace de
  confirmación no caduca (sin límite de vigencia) y no existe reenvío del
  correo. — Fuente: `requirements-specification-v0-6.md`, §2.1 «Módulo de
  Registro», pasos de registro, punto 1; Decisión del propietario P-1 (dcs,
  2026-12-17).
- REQ-011: Al acceder al enlace del correo de confirmación y confirmar su
  registro, la cuenta pasa al estado `activo`. El enlace es de un solo uso (se
  invalida tras usarse) y no caduca; tras confirmar, el usuario pasa por Login y
  no se inicia sesión automáticamente. — Fuente:
  `requirements-specification-v0-6.md`, §2.1 «Módulo de Registro», pasos de
  registro, punto 1; Decisiones del propietario P-1 y P-8 (dcs, 2026-12-17).
- REQ-012: Existen dos tipos de usuario: **trader** y **administrador**. En v1
  no hay funcionalidades de administrador. — Fuente:
  `requirements-specification-v0-6.md`, §2.1 «Módulo de Registro», pasos de
  registro, punto 2.
- REQ-013: Toda cuenta creada mediante el registro público tiene el tipo de
  usuario **trader** (confirmado). — Fuente:
  `requirements-specification-v0-6.md`, §2.1 «Módulo de Registro», pasos de
  registro, punto 2; Decisión del propietario P-9 (dcs, 2026-12-17).
- REQ-014: La interfaz del módulo está disponible en español e inglés. — Fuente:
  `requirements-specification-v0-6.md`, §1 «Información del proyecto».
- REQ-021: El proceso de registro exige indicar el idioma (`es` o `en`) como
  parámetro obligatorio, y el correo de confirmación se envía en el idioma del
  usuario. — Fuente: Decisión del propietario D-3 (dcs, 2026-12-17).

### No funcionales / seguridad

- REQ-015: Las contraseñas no se almacenan en texto plano ni con cifrado
  reversible; se almacenan con algoritmos de hash específicos para contraseñas
  (Argon2id, bcrypt o scrypt), con sal única por contraseña y parámetros de coste
  actualizados y considerados seguros. — Fuente:
  `requirements-specification-v0-6.md`, §3.1 «Requisitos transversales de
  seguridad» — OWASP Top 10:2025 **A04 Cryptographic Failures**; OWASP API
  Security Top 10:2023 **API2 Broken Authentication** (consulta 2026-12-17).
- REQ-016: Todas las comunicaciones entre navegador y plataforma usan HTTPS con
  TLS 1.2 o superior; no se transmiten credenciales ni datos sensibles por HTTP
  sin cifrar; se redirige automáticamente de HTTP a HTTPS y se configura HSTS. —
  Fuente: `requirements-specification-v0-6.md`, §3.1 «Requisitos transversales
  de seguridad» — OWASP Top 10:2025 **A04 Cryptographic Failures** y **A02
  Security Misconfiguration** (consulta 2026-12-17).
- REQ-017: El CAPTCHA se valida obligatoriamente en el servidor contra el
  proveedor del servicio (Google reCAPTCHA, P-5): el servidor comprueba el token
  antes de ejecutar la operación y rechaza peticiones sin token, con token
  expirado o ya utilizado cuando el proveedor lo permita; no basta la validación
  en el navegador. — Fuente:
  `requirements-specification-v0-6.md`, §3.1 «Requisitos transversales de
  seguridad»; Decisión del propietario P-5 (dcs, 2026-12-17) — OWASP Top
  10:2025 **A07 Authentication Failures**; OWASP API Security Top 10:2023
  **API6 Unrestricted Access to Sensitive Business Flows** (consulta 2026-12-17).
- REQ-018: Se implementan mecanismos de limitación de intentos (rate limiting) y
  protección frente a fuerza bruta y credential stuffing. Límite concreto: máximo
  5 intentos cada 15 minutos por IP y por correo (el reenvío de correo no aplica
  porque no existe, P-1). — Fuente:
  `requirements-specification-v0-6.md`, §3.1 «Requisitos transversales de
  seguridad»; Decisión del propietario P-6 (dcs, 2026-12-17) — OWASP API
  Security Top 10:2023 **API4 Unrestricted Resource Consumption**; OWASP Top
  10:2025 **A07 Authentication Failures** (consulta 2026-12-17).
- REQ-019: Se utilizan identificadores de sesión seguros, cookies protegidas con
  los atributos Secure, HttpOnly y SameSite, y tiempos de expiración adecuados.
  — Fuente: `requirements-specification-v0-6.md`, §3.1 «Requisitos transversales
  de seguridad» — OWASP Top 10:2025 **A07 Authentication Failures**; OWASP API
  Security Top 10:2023 **API2 Broken Authentication** (consulta 2026-12-17).
  Aplicabilidad al alta: al confirmar el correo no se inicia sesión (el usuario
  pasa por Login); no se crea sesión en el registro (decisión P-8, dcs,
  2026-12-17).
- REQ-020: La plataforma implementa las medidas para prevenir, detectar y
  mitigar los riesgos de las versiones vigentes de OWASP Top 10 Web Application
  Security Risks y OWASP API Security Top 10 según sus características; el
  cumplimiento se verifica con pruebas de seguridad específicas antes de
  producción y periódicamente. — Fuente:
  `requirements-specification-v0-6.md`, §3.1 «Requisitos transversales de
  seguridad» — OWASP: todas las categorías vigentes (Top 10:2025 y API Security
  Top 10:2023) (consulta 2026-12-17).

> Los requisitos de seguridad REQ-015 a REQ-020 son transversales al proyecto
> (afectan a más de un módulo) y se registran como `RT-1` a `RT-6` en
> `docs/requirements/reglas-transversales.md` (R-5).

## Capacidades funcionales (US)

- US-001: Como visitante, quiero crear una cuenta con mi correo electrónico y una
  contraseña válida para acceder a la plataforma.
  - Spec: SPEC-001 · Criterios: CA-1, CA-2, CA-3, CA-4, CA-5, CA-6, CA-7, CA-15, CA-16, CA-18, CA-19, CA-20, CA-21 · Taiga `ref`: #1.
- US-002: Como nuevo usuario, quiero mostrar la contraseña y su confirmación
  para comprobar que los valores introducidos son correctos.
  - Spec: SPEC-001 · Criterios: CA-8 · Taiga `ref`: #2.
- US-003: Como nuevo usuario, quiero ver un mensaje claro cuando algún dato o el
  CAPTCHA no son válidos para corregir el registro.
  - Spec: SPEC-001 · Criterios: CA-2, CA-3, CA-4, CA-6, CA-7, CA-9, CA-10, CA-21 · Taiga `ref`: #3.
- US-004: Como usuario con cuenta pendiente, quiero confirmar mi correo desde el
  enlace recibido para activar mi cuenta.
  - Spec: SPEC-001 · Criterios: CA-11, CA-12, CA-13, CA-14 · Taiga `ref`: #4.
- US-005: Como visitante, quiero indicar mi idioma (`es` o `en`) al registrarme
  para recibir el correo de confirmación en ese idioma.
  - Spec: SPEC-001 · Criterios: CA-1, CA-17, CA-22 · Taiga `ref`: #5.

## Reglas de negocio

- RB-1: La contraseña cumple la política de 8 a 15 caracteres (longitud en
  caracteres; máximo 15 deliberado) con al menos una mayúscula, una minúscula,
  un número y un carácter especial (símbolo ASCII imprimible no alfanumérico)
  (REQ-004; decisión P-4, dcs, 2026-12-17).
- RB-2: Un correo electrónico no puede estar previamente registrado; la
  comparación es literal, sin normalización (sin recortar espacios ni ignorar
  mayúsculas/minúsculas), y un correo en estado `pendiente` se rechaza igual que
  una cuenta existente (REQ-003; decisiones P-2 y P-3, dcs, 2026-12-17).
- RB-3: La confirmación de contraseña debe solicitarse dos veces (REQ-005).
- RB-4: Toda cuenta nace en estado `pendiente` y solo pasa a `activo` al
  confirmar el enlace enviado por correo. El enlace no caduca, no hay reenvío y
  es de un solo uso (se invalida tras usarse); tras confirmar, el usuario pasa
  por Login sin inicio de sesión automático (REQ-010, REQ-011; decisiones P-1 y
  P-8, dcs, 2026-12-17).
- RB-5: Existen dos tipos de usuario (`trader` y `administrador`); en v1 no
  existen funcionalidades de administrador. Toda cuenta creada por el registro
  público es de tipo `trader` (REQ-012, REQ-013; decisión P-9, dcs, 2026-12-17).
- RB-6: En v1 el registro manual de operaciones es la única vía de incorporación
  de operaciones; la importación desde brókeres (IBKR, XTB) es futura (v2). — Fuente:
  `requirements-specification-v0-6.md`, §1 «Información del proyecto» (afecta a
  otros módulos; se registra además como `RT-7`).
- RB-7: El registro exige indicar el idioma (`es` o `en`) como parámetro
  obligatorio; el correo de confirmación se envía en el idioma del usuario
  (REQ-021; decisión D-3, dcs, 2026-12-17).

Las reglas que afectan a más de un módulo están en
`docs/requirements/reglas-transversales.md`.

## Dependencias entre módulos

- **Depende de:** ninguno (módulo público de entrada).
- **Dependen de él:**
  - MOD-002 Módulo de Login: requiere cuentas registradas y en estado `activo`
    (§1, §2.2).
  - MOD-003 Módulo de Recuperar contraseña: requiere cuentas registradas (§1).
  - Módulos privados MOD-004 a MOD-008: solo accesibles por usuarios logueados
    con cuenta activa (§1).

## Publicación

- **Aprobado por:** dcs · **Fecha:** 2026-12-17 (Puerta 4)
- **Estado de idempotencia:** `.taiga/state.json`
- **Historias y tareas:** `US-001` → #1 · `US-002` → #2 · `US-003` → #3 · `US-004` → #4 · `US-005` → #5 · `TASK-001` → #6 · `TASK-002` → #7 · `TASK-004` → #8 · `TASK-005` → #9 · `TASK-007` → #10 · `TASK-008` → #11 · `TASK-011` → #12 · `TASK-012` → #13 · `TASK-013` → #14 · `TASK-014` → #15 · `TASK-015` → #16 · `TASK-016` → #17 · `TASK-023` → #18 · `TASK-019` → #19 · `TASK-003` → #20 · `TASK-009` → #21 · `TASK-017` → #22 · `TASK-018` → #23 · `TASK-006` → #24 · `TASK-010` → #25 · `TASK-020` → #26 · `TASK-021` → #27 · `TASK-022` → #28

### Paquete publicado (verificado)

Historias (5): US-001 → #1, US-002 → #2, US-003 → #3, US-004 → #4, US-005 → #5.

Tareas (23) y su historia padre:

- US-001: TASK-001 → #6, TASK-002 → #7, TASK-004 → #8, TASK-005 → #9, TASK-007 → #10, TASK-008 → #11, TASK-011 → #12, TASK-012 → #13, TASK-013 → #14, TASK-014 → #15, TASK-015 → #16, TASK-016 → #17, TASK-023 → #18
- US-002: TASK-019 → #19
- US-003: TASK-003 → #20, TASK-009 → #21, TASK-017 → #22, TASK-018 → #23
- US-004: TASK-006 → #24, TASK-010 → #25, TASK-020 → #26, TASK-021 → #27
- US-005: TASK-022 → #28

Todos los 28 elementos quedaron publicados, asignados a `dcs` (id 6) y
verificados releyendo (`pnpm taiga:sync list --spec SPEC-001` y `assign --all`).

## Preguntas abiertas

- [x] P-1: ¿Qué vigencia tiene el enlace de confirmación de correo, es de un
  solo uso y existe reenvío del correo? — Bloquea: REQ-010, REQ-011 — Responde:
  propietario (dcs). — **Decisión (dcs, 2026-12-17):** el enlace no caduca, no
  hay reenvío y es de un solo uso (se invalida tras usarse).
- [x] P-2: Si se intenta registrar un correo ya existente en estado `pendiente`,
  ¿qué debe ocurrir (rechazar, reenviar confirmación, otro)? — Bloquea: REQ-003,
  REQ-008, REQ-010 — Responde: propietario (dcs). — **Decisión (dcs,
  2026-12-17):** se rechaza igual que una cuenta ya existente.
- [x] P-3: ¿El correo electrónico se normaliza (p. ej. sin distinguir
  mayúsculas/minúsculas y sin espacios) para comprobar unicidad? — Bloquea:
  REQ-002, REQ-003 — Responde: propietario (dcs). — **Decisión (dcs, 2026-12-17):**
  sin normalización; se compara tal cual se introduce (no se recortan espacios ni
  se ignoran mayúsculas/minúsculas).
- [x] P-4: ¿Qué conjunto exacto de caracteres cuenta como «carácter especial»,
  la longitud se mide en caracteres o bytes y el máximo de 15 es deliberado?
  — Bloquea: REQ-004, D-1 — Responde: propietario (dcs). — **Decisión (dcs,
  2026-12-17):** se mantiene 8–15 caracteres (longitud en caracteres; máximo 15
  deliberado); «carácter especial» = símbolo ASCII imprimible no alfanumérico.
- [x] P-5: ¿Se exige un proveedor externo de CAPTCHA (como sugiere el anexo) o
  se admite una alternativa sin proveedor? — Bloquea: REQ-007, REQ-017 —
  Responde: propietario (dcs) + architect. — **Decisión (dcs, 2026-12-17):**
  proveedor Google reCAPTCHA; la versión/variante se concretará en Fase 3.
- [x] P-6: ¿Qué límites y ventana debe aplicar la protección frente a intentos
  (registro, captcha, reenvío de correo)? — Bloquea: REQ-018 — Responde:
  propietario (dcs) + architect. — **Decisión (dcs, 2026-12-17):** máximo 5
  intentos cada 15 minutos por IP y por correo; el reenvío de correo no aplica
  porque no existe.
- [x] P-7: ¿Se mantiene el mensaje «cuenta ya existente» en el registro pese a
  permitir enumeración de cuentas (D-2) o se sustituye por un mensaje genérico?
  — Bloquea: REQ-008, D-2 — Responde: propietario (dcs). — **Decisión (dcs,
  2026-12-17):** se sustituye por un mensaje genérico que no revela si el correo
  está registrado (corrige la enumeración).
- [x] P-8: Al confirmar el correo y activar la cuenta, ¿se inicia sesión
  automáticamente o el usuario debe pasar por Login? — Bloquea: REQ-011,
  REQ-019 — Responde: propietario (dcs). — **Decisión (dcs, 2026-12-17):** tras
  confirmar el correo, el usuario pasa por Login; no se inicia sesión
  automáticamente.
- [x] P-9: ¿Toda cuenta creada por el registro público es de tipo `trader`
  (confirmar el supuesto REQ-013)? — Bloquea: REQ-012, REQ-013 — Responde:
  propietario (dcs). — **Decisión (dcs, 2026-12-17):** confirmado; toda cuenta
  creada por el registro público es de tipo `trader` (REQ-013 deja de ser
  supuesto).

## Desviaciones declaradas

- D-1: OWASP Top 10:2025 **A07 Authentication Failures** (política de
  contraseñas robustas, sin máximo corto) — Motivo: REQ-004 impone un máximo de
  15 caracteres — Riesgo residual: reduce la entropía posible y rechaza
  passphrases largas — Estado: aceptada por decisión del propietario P-4 (dcs,
  2026-12-17).
- D-2: retirada — resuelta por la decisión del propietario P-7 (dcs, 2026-12-17):
  REQ-008 usa un mensaje genérico que no revela si el correo está registrado; no
  constituye una desviación vigente.
