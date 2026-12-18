# Módulo: Módulo de Login

- **Identificador:** MOD-002
- **Origen:** `docs/inputs/requirements-specification-v0-6.md`, §2.2 «Módulo de Login» (y §1 «Información del proyecto» para contexto; §3.1 «Requisitos transversales de seguridad» para seguridad)
- **Aprobado por:** pendiente (Puerta 1) · **Fecha:** pendiente
- **Specs:** pendiente

> Nota de ediciones OWASP: categorías citadas según **OWASP Top 10:2025** (web) y
> **OWASP API Security Top 10:2023** (API), ediciones vigentes consultadas el
> **2026-12-18** en `https://owasp.org/Top10/` y
> `https://owasp.org/API-Security/` (R-12). La edición no se congela.
>
> La Puerta 1 está **pendiente**: esta ficha no tiene aprobación ni fecha de
> aprobación registradas.

## Propósito

Permitir que un usuario con **cuenta activa** se autentique en DCSTrader con su
dirección de correo electrónico y su contraseña, superando previamente un CAPTCHA,
para obtener una sesión que le dé acceso a los módulos privados.

DCSTrader es una herramienta web de registro, seguimiento y análisis de trading;
no es una plataforma de ejecución de órdenes
(`docs/inputs/requirements-specification-v0-6.md`, §1). El módulo es **público**:
es la puerta de entrada a los módulos privados (§1).

## Alcance

**Incluye:**
- Formulario de acceso que solicita correo electrónico y contraseña.
- Validación de credenciales y comprobación de que la cuenta está en estado
  `activo`.
- Mecanismo CAPTCHA en el formulario de acceso (proveedor del proyecto: Google
  reCAPTCHA, decisión P-5 de MOD-001 — dcs, 2026-12-17).
- Gestión de errores con mensaje informativo que no revela información sensible
  sobre la existencia de cuentas.
- Control de acceso: conceder el acceso tras credenciales válidas y CAPTCHA
  superado.
- Generación y gestión de la sesión del usuario conforme a los mecanismos de
  seguridad establecidos.
- Protección frente a intentos reiterados de acceso no autorizado (limitación de
  intentos, fuerza bruta y credential stuffing).
- Enlace desde la página de Login al Módulo de Recuperar contraseña.
- Interfaz disponible en español e inglés.
- Requisitos de seguridad transversales aplicables, registrados en
  `docs/requirements/reglas-transversales.md` (RT-1 a RT-8).

**No incluye:**
- Registro de usuario, confirmación de correo y activación de cuenta (MOD-001 —
  Módulo de Registro).
- Recuperación o cambio de contraseña (MOD-003 — Módulo de Recuperar contraseña);
  solo el enlace de navegación hacia él.
- Funcionalidades de los módulos privados (MOD-004 a MOD-008).
- Funcionalidades de administrador: en v1 no existen (§2.1).
- Alta o gestión de cuentas de trading y de operaciones.
- Normalización del correo electrónico para autenticar: la comparación literal o
  no se confirma en P-5; hasta entonces no se dá por incluida.
- Cierre de sesión (logout): la entrada no lo menciona; queda pendiente de P-3 y
  fuera de alcance hasta que se decida.
- Persistencia de sesión entre visitas («recordarme»): no figura en la entrada;
  pendiente en P-2.
- Segundo factor de autenticación: no figura en la entrada (ver D-1).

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
- **Proveedor externo de CAPTCHA**: Google reCAPTCHA; el servidor verifica contra
  él el token recibido (§3.1; decisión P-5 de MOD-001, dcs, 2026-12-17).
- **Sistema**: valida credenciales, valida el CAPTCHA, concede el acceso y crea y
  gestiona la sesión (§2.2).

Procesos cubiertos:
1. **Inicio de sesión**: solicitud de correo y contraseña → superación de CAPTCHA
   → validación de credenciales y de estado `activo` → concesión de acceso →
   generación y gestión de la sesión.
2. **Protección de intentos de acceso**: aplicación de limitación de intentos y
   medidas frente a fuerza bruta/credential stuffing antes de conceder el acceso
   (§2.2; §3.1; valores en P-4).
3. **Derivación a recuperación de contraseña**: el usuario sigue el enlace de la
   página de Login hacia MOD-003 (§2.2, párrafo final).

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
  almacenado (REQ-013), nunca contra texto plano. — Fuente:
  `requirements-specification-v0-6.md`, §2.2 «Validación de credenciales»; §3.1
  «Almacenamiento seguro de contraseñas» (RT-1). — Supuesto: la comparación del
  correo se hace tal cual se introduce, sin normalización, coherente con la
  decisión P-3 de MOD-001 (dcs, 2026-12-17); requiere confirmación (P-5).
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
  información sensible sobre la existencia de cuentas. El mensaje es el mismo
  para un correo no registrado y para una contraseña incorrecta. — Fuente:
  `requirements-specification-v0-6.md`, §2.2 «Gestión de errores». — Supuesto:
  que el mismo mensaje se aplique también a una cuenta existente en estado
  `pendiente`; requiere confirmación (P-1).
- REQ-007: Una vez verificadas correctamente las credenciales y superado el
  CAPTCHA, el sistema permite el acceso a la plataforma. — Fuente:
  `requirements-specification-v0-6.md`, §2.2 «Control de acceso».
- REQ-008: Tras una autenticación satisfactoria, el sistema genera y gestiona la
  sesión del usuario conforme a los mecanismos de seguridad establecidos (RT-6).
  — Fuente: `requirements-specification-v0-6.md`, §2.2 «Gestión de sesión»; §3.1
  «Gestión de sesiones» (RT-6).
- REQ-009: El sistema dispone de mecanismos de protección frente a intentos
  reiterados de acceso no autorizado. El límite concreto y la ventana quedan
  pendientes de decisión (P-4). — Fuente:
  `requirements-specification-v0-6.md`, §2.2 «Protección frente a intentos
  automatizados»; §3.1 «Protección contra fuerza bruta» (RT-5).
- REQ-010: La página de Login incluye un enlace que permite a un usuario
  recuperar su contraseña, que conduce al Módulo de Recuperar contraseña
  (MOD-003). — Fuente: `requirements-specification-v0-6.md`, §2.2, párrafo
  final.
- REQ-011: La interfaz del módulo está disponible en español e inglés. — Fuente:
  `requirements-specification-v0-6.md`, §1 «Información del proyecto»; RT-8.
- REQ-012: El acceso a los módulos privados (MOD-004 a MOD-008) queda restringido
  a usuarios logueados con cuenta activa; el Módulo de Login es la puerta de
  acceso a ellos. — Fuente: `requirements-specification-v0-6.md`, §1 «Módulos
  principales»; RT-7.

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
  acceso. Límites concretos pendientes de decisión (P-4). — Fuente:
  `requirements-specification-v0-6.md`, §3.1 «Protección contra fuerza bruta»
  (RT-5); §2.2 «Protección frente a intentos automatizados» — OWASP Top 10:2025
  **A07 Authentication Failures**; OWASP API Security Top 10:2023 **API4
  Unrestricted Resource Consumption** (consulta 2026-12-18).
- REQ-016: La sesión usa identificadores seguros, cookies protegidas con los
  atributos `Secure`, `HttpOnly` y `SameSite`, y tiempos de expiración adecuados.
  Los valores concretos de expiración quedan pendientes de decisión (P-2). —
  Fuente: `requirements-specification-v0-6.md`, §3.1 «Gestión de sesiones»
  (RT-6) — OWASP Top 10:2025 **A07 Authentication Failures**; OWASP API Security
  Top 10:2023 **API2 Broken Authentication** (consulta 2026-12-18).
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

> Los requisitos de seguridad REQ-013 a REQ-018 corresponden a reglas
> transversales ya registradas como RT-1 a RT-6 en
> `docs/requirements/reglas-transversales.md` (R-5); no se duplican aquí.

## Capacidades funcionales (US)

- US-001: Como usuario con cuenta activa, quiero iniciar sesión con mi correo
  electrónico y contraseña para acceder a la plataforma.
  - Spec: pendiente · Criterios: pendientes · Taiga `ref`: pendiente.
- US-002: Como usuario, quiero que el acceso exija superar un CAPTCHA para que
  los intentos no puedan automatizarse.
  - Spec: pendiente · Criterios: pendientes · Taiga `ref`: pendiente.
- US-003: Como usuario, quiero ver un mensaje claro que no revele si una cuenta
  existe cuando mis credenciales o el CAPTCHA no son válidos, para corregir mi
  acceso.
  - Spec: pendiente · Criterios: pendientes · Taiga `ref`: pendiente.
- US-004: Como usuario, quiero que la plataforma limite los intentos de acceso
  para que nadie pueda probar contraseñas de forma masiva.
  - Spec: pendiente · Criterios: pendientes · Taiga `ref`: pendiente.
- US-005: Como usuario, quiero llegar desde la página de Login a la recuperación
  de mi contraseña cuando no la recuerdo.
  - Spec: pendiente · Criterios: pendientes · Taiga `ref`: pendiente.
- US-006: Como usuario, quiero usar el módulo de Login en español o en inglés.
  - Spec: pendiente · Criterios: pendientes · Taiga `ref`: pendiente.

## Reglas de negocio

- RB-1: Solo una cuenta en estado `activo` puede iniciar sesión; una cuenta
  `pendiente` no puede (REQ-004).
- RB-2: El acceso exige superar simultáneamente la validación de credenciales y
  la validación CAPTCHA (REQ-005, REQ-007, REQ-014).
- RB-3: El mensaje de error del login es genérico y no revela si el correo está
  registrado ni el estado de la cuenta; se usa el mismo mensaje para correo
  inexistente y contraseña incorrecta (REQ-006; alcance para cuenta `pendiente`
  pendiente de P-1).
- RB-4: Tras una autenticación satisfactoria se genera una sesión conforme a RT-6;
  la posesión de esa sesión es la condición para acceder a los módulos privados
  (REQ-008, REQ-012; RT-7).
- RB-5: El módulo se ofrece en español e inglés (REQ-011; RT-8).

Las reglas que afectan a más de un módulo están en
`docs/requirements/reglas-transversales.md`.

## Dependencias entre módulos

- **Depende de:**
  - MOD-001 Módulo de Registro: cuentas registradas, su estado (`pendiente` /
    `activo`), el hash de la contraseña y la identidad de la cuenta por correo
    electrónico (§1, §2.1, §2.2). El flujo de confirmación de MOD-001 remite al
    usuario a Login sin iniciar sesión (decisión P-8 de MOD-001, dcs,
    2026-12-17).
  - MOD-003 Módulo de Recuperar contraseña: destino del enlace de recuperación
    (REQ-010). El enlace existe en la página de Login con independencia de que
    MOD-003 esté implementado (ver P-6).
  - Proveedor externo de CAPTCHA (Google reCAPTCHA), validado en servidor
    (§3.1; decisión P-5 de MOD-001, dcs, 2026-12-17).
- **Dependen de él:**
  - MOD-004 a MOD-008 (módulos privados): solo accesibles por usuarios logueados
    con cuenta activa (§1; RT-7).
  - MOD-001: el usuario recién activado pasa por Login (§2.1 pasos, punto 1;
    decisión P-8 de MOD-001).

## Publicación

- **Aprobado por:** pendiente (Puerta 4) · **Fecha:** pendiente
- **Estado de idempotencia:** pendiente
- **Historias y tareas:** pendiente

## Preguntas abiertas

- [ ] P-1: Si el correo existe pero la cuenta está en estado `pendiente`, ¿se
  muestra el mismo mensaje genérico que para credenciales incorrectas o un
  mensaje distinto (p. ej. «confirma tu correo»)? — Bloquea: REQ-004, REQ-006,
  RB-3 — Responde: propietario (dcs).
- [ ] P-2: ¿Qué duración tiene la sesión y cuál es su expiración por inactividad?
  ¿Existe opción «recordarme» o sesión persistente entre visitas? — Bloquea:
  REQ-008, REQ-016, alcance — Responde: propietario (dcs) + architect.
- [ ] P-3: ¿El módulo incluye cierre de sesión (logout)? La entrada no lo
  menciona. — Bloquea: alcance y requisitos nuevos — Responde: propietario
  (dcs).
- [ ] P-4: ¿Cuál es el límite concreto de intentos fallidos y su ventana? ¿Se
  aplica el mismo de MOD-001 (5 intentos cada 15 minutos por IP y por correo,
  P-6 de MOD-001) o uno distinto? ¿Existe bloqueo temporal de la cuenta? —
  Bloquea: REQ-009, REQ-015 — Responde: propietario (dcs) + architect.
- [ ] P-5: ¿La comparación del correo electrónico en el login es literal, sin
  normalización (ni recorte de espacios ni ignorar mayúsculas/minúsculas), igual
  que en el registro (P-3 de MOD-001)? Si se confirma, la regla pasa a ser
  transversal (RT-9) por afectar a MOD-001, MOD-002 y MOD-003. — Bloquea:
  REQ-003 — Responde: propietario (dcs).
- [ ] P-6: ¿El enlace de recuperación de contraseña se muestra en la página de
  Login aunque MOD-003 aún no esté implementado? — Bloquea: REQ-010, alcance —
  Responde: propietario (dcs).
- [ ] P-7: ¿Se exige registro/auditoría de los intentos de acceso (exitosos y
  fallidos) y alertas? No figura en la entrada; OWASP Top 10:2025 A09 Security
  Logging and Alerting Failures lo recomienda. — Bloquea: requisito nuevo (ver
  D-2) — Responde: propietario (dcs).
- [ ] P-8: ¿Se exige protección frente a CSRF y regeneración del identificador de
  sesión tras autenticar? No está explícito en la entrada; OWASP Top 10:2025
  A01 Broken Access Control y A07 Authentication Failures lo recomiendan. —
  Bloquea: ampliación de REQ-016 y REQ-018 — Responde: propietario (dcs) +
  architect.

## Desviaciones declaradas

- D-1: OWASP Top 10:2025 **A07 Authentication Failures** (recomienda
  autenticación multifactor) — Motivo: la entrada solo exige correo, contraseña y
  CAPTCHA; no contempla un segundo factor — Riesgo residual: el robo o
  reutilización de la contraseña basta para acceder; un credential stuffing que
  supere el CAPTCHA no se detiene por este medio — Estado: pendiente.
- D-2: OWASP Top 10:2025 **A09 Security Logging and Alerting Failures**
  (recomienda registrar y alertar sobre fallos de autenticación) — Motivo: la
  entrada no exige registro ni alertas de intentos de acceso fallidos — Riesgo
  residual: los intentos de fuerza bruta o credential stuffing no dejan evidencia
  auditable ni generan alertas; solo actúa la limitación de intentos (REQ-015) —
  Estado: pendiente (vinculada a P-7).
