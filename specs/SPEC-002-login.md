# SPEC-002 — Login de usuario

- **Módulo:** MOD-002
- **Estado:** Borrador
- **Aprobada por:** pendiente (Puerta 2) · **Fecha:** pendiente
- **Tipo:** Funcionalidad

> Ediciones OWASP vigentes consultadas el **2026-12-18**: OWASP Top
> 10:**2025** (web) y OWASP API Security Top 10:**2023** (API). La edición no
> se congela (R-12). Fuente funcional: `docs/requirements/MOD-002-login.md`
> (MOD-002, aprobada en Puerta 1 por dcs, 2026-12-18).
>
> La Puerta 2 está **pendiente**: esta especificación no tiene aprobación ni
> fecha de aprobación registradas.

## Contexto

DCSTrader es una herramienta web de registro, seguimiento y análisis de trading;
no es una plataforma de ejecución de órdenes
(`docs/inputs/requirements-specification-v0-6.md`, §1). Los módulos públicos son
Registro, Login y Recuperar contraseña; los módulos privados (Configuración,
Dashboard, Operaciones, Histórico y Estadísticas) solo son accesibles por
usuarios logueados con cuenta activa (§1).

El Módulo de Login es la puerta de entrada a la plataforma: permite que un
usuario con **cuenta activa** se autentique con su dirección de correo
electrónico y su contraseña, supere un CAPTCHA y obtenga una sesión válida. Las
cuentas las crea y activa MOD-001 (Módulo de Registro); una cuenta `pendiente`
no puede autenticarse. La recuperación de contraseña pertenece a MOD-003 y este
módulo solo enlaza a su ruta reservada.

## Alcance

**Incluye:**

- Formulario de acceso con correo electrónico y contraseña.
- Validación de credenciales y exigencia de cuenta activa; comparación literal
  del correo, sin normalización (RT-9).
- CAPTCHA en el formulario de acceso (proveedor del proyecto: Google reCAPTCHA,
  validado en servidor).
- Mensaje de error único y genérico que no revela existencia ni estado de la
  cuenta.
- Control de acceso tras credenciales válidas y CAPTCHA superado.
- Generación y gestión de la sesión; la sesión no caduca por tiempo (ni
  expiración absoluta ni por inactividad) y no existe opción «recordarme»
  (decisión P-2; desviación D-3).
- Regeneración del identificador de sesión tras autenticar y protección CSRF de
  login y de las operaciones autenticadas que cambien estado (P-8).
- Cierre de sesión (logout): invalida la sesión actual en servidor y limpia la
  cookie; sin «cerrar sesión en todos los dispositivos» en v1 (P-3).
- Protección frente a intentos reiterados: máximo 5 intentos fallidos cada 15
  minutos por IP y por correo, respuesta controlada y genérica y sin bloqueo
  permanente de la cuenta (P-4).
- Registro estructurado de eventos de autenticación e intentos y de disparos del
  límite de intentos; sin alertas en tiempo real en v1 (P-7; desviación D-2).
- Enlace visible siempre en la página de Login a la ruta reservada a MOD-003;
  sin lógica ni pantalla de recuperación en este módulo (P-6).
- Interfaz en español e inglés.
- Requisitos de seguridad transversales aplicables (RT-1 a RT-9).

**No incluye:**

- Registro, confirmación de correo y activación de cuentas (MOD-001).
- Recuperación o cambio de contraseña: lógica o pantalla (MOD-003); solo el
  enlace a su ruta reservada.
- Funcionalidades de los módulos privados (MOD-004 a MOD-008).
- Funcionalidades de administrador: en v1 no existen.
- Alta o gestión de cuentas de trading y operaciones.
- Cierre de sesión en todos los dispositivos (P-3).
- Opción «recordarme» (P-2).
- Caducidad de la sesión por tiempo (P-2; D-3).
- Alertas en tiempo real de eventos de autenticación (P-7; D-2).
- Segundo factor de autenticación (D-1).
- Normalización del correo electrónico (RT-9; P-5).

## Comportamiento esperado

Los dominios funcionales del módulo son: **acceso**, **CAPTCHA**, **errores y
mensajes**, **sesión**, **protección frente a intentos**, **cierre de sesión**,
**registro de eventos**, **navegación a recuperación**, **idiomas** y
**seguridad transversal**.

### Acceso y validación de credenciales

1. La página de Login es pública y presenta un formulario que solicita la
   dirección de correo electrónico y la contraseña del usuario.
2. El usuario introduce su correo y su contraseña y resuelve el CAPTCHA.
3. El sistema comprueba que:
   - el correo, comparado literalmente (sin recortar espacios ni ignorar
     mayúsculas/minúsculas), corresponde a una cuenta de usuario existente;
   - la contraseña coincide con la almacenada para esa cuenta, verificándola
     contra su hash (nunca contra texto plano);
   - la cuenta está en estado `activo` (una cuenta `pendiente` no puede iniciar
     sesión);
   - el CAPTCHA se ha superado.
4. La validación del CAPTCHA se realiza en el servidor antes de conceder el
   acceso (§3.1; RT-4, RT-5).
5. Superadas todas las comprobaciones y no estando limitado el usuario por
   intentos fallidos, el sistema concede el acceso a la plataforma: crea la
   sesión del usuario y le habilita el acceso a los módulos privados.
6. Cualquier fallo de credenciales, de estado de la cuenta o de CAPTCHA produce
   el mismo mensaje genérico (ver «Errores y mensajes») y no concede acceso ni
   crea sesión ni cookie de sesión.

### CAPTCHA

- El formulario de acceso incorpora un mecanismo CAPTCHA que verifica que el
  intento procede de una persona. El proveedor del proyecto es Google reCAPTCHA;
  la versión/variante se concreta en Fase 3.
- El servidor comprueba la validez del token contra el proveedor antes de
  conceder el acceso y rechaza peticiones sin token, con token inválido,
  expirado o ya utilizado cuando el proveedor lo permita. La validación
  exclusiva en el navegador no es suficiente.
- Un CAPTCHA no superado se trata como fallo de autenticación: mismo mensaje
  genérico, sin acceso y sin sesión.

### Errores y mensajes

- Ante credenciales incorrectas (correo inexistente o contraseña incorrecta),
  cuenta en estado `pendiente`, CAPTCHA no superado o campos de correo y/o
  contraseña ausentes, el sistema muestra **siempre el mismo mensaje genérico**,
  que no revela la existencia ni el estado de la cuenta (P-1; RB-3).
- El mensaje no permite distinguir entre los distintos motivos de fallo y no
  expone datos internos (trazas, detalles técnicos ni el motivo real).

### Sesión

1. Tras una autenticación satisfactoria, el sistema genera la sesión del usuario
   conforme a RT-6: identificador de sesión seguro y cookie protegida con
   `Secure`, `HttpOnly` y `SameSite`.
2. El identificador de sesión se regenera tras autenticar; el identificador
   previo a la autenticación no sirve como sesión autenticada (P-8; REQ-021).
3. La sesión **no caduca por tiempo**: ni expiración absoluta ni por
   inactividad. No existe opción «recordarme». Permanece válida hasta que el
   usuario cierra sesión (P-2; D-3).
4. La cookie de sesión es **persistente** en el equipo del usuario, no de sesión
   de navegador: la sesión sigue siendo válida hasta el logout aunque se cierre
   el navegador (decisión OQ-2, dcs, 2026-12-18). Los atributos concretos
   (`Secure`, `HttpOnly`, `SameSite`, expiración máxima admitida por el
   navegador) los concretará el arquitecto en Fase 3.
5. La posesión de una sesión válida de una cuenta activa es la condición para
   acceder a los módulos privados (RT-7; REQ-012).
6. El login y las operaciones autenticadas que cambian estado se protegen frente
   a CSRF mediante cookie `SameSite` y token CSRF; una operación protegida sin
   token válido se rechaza (P-8; REQ-021).

### Protección frente a intentos de acceso

- Se admite un máximo de **5 intentos fallidos cada 15 minutos por IP y por
  correo** (RT-5; P-4).
- Solo cuentan los intentos fallidos. Las dimensiones **IP** y **correo** se
  computan de forma independiente y se rechaza en cuanto cualquiera de las dos
  supera el límite (decisión OQ-1, dcs, 2026-12-18).
- La ventana de 15 minutos caduca por sí sola; un acceso correcto **no reinicia**
  el contador anticipadamente (decisión OQ-1, dcs, 2026-12-18).
- Al superarse el límite, la respuesta es controlada y genérica, no revela si la
  cuenta existe y no existe bloqueo permanente de la cuenta (RB-7; REQ-009).
- Pasada la ventana de 15 minutos, un intento correcto vuelve a ser posible.
- El CAPTCHA se exige con independencia de que el límite esté cerca de agotarse.

### Cierre de sesión (logout)

- Un usuario autenticado puede cerrar su sesión: el servidor invalida la sesión
  actual y limpia la cookie de sesión (REQ-019; P-3).
- La sesión invalidada no vuelve a conceder acceso aunque se reutilice la
  cookie anterior.
- En v1 no existe la opción «cerrar sesión en todos los dispositivos»: cerrar
  sesión en un dispositivo no invalida otras sesiones del mismo usuario.

### Registro de eventos

- El sistema registra de forma estructurada los eventos de autenticación:
  intentos exitosos y fallidos, con el motivo del fallo sin datos sensibles (sin
  contraseña ni hash), el `requestId` de correlación, la IP y el usuario cuando
  exista (REQ-020; P-7).
- También registra los disparos de la limitación de intentos (rate limit).
- Las alertas en tiempo real quedan fuera de v1 (D-2).
- Los registros no incluyen contraseñas, hashes ni el detalle que permita
  distinguir interna o externamente la causa sensible de un fallo.

### Enlace a recuperación de contraseña

- La página de Login muestra siempre un enlace a la ruta reservada al Módulo de
  Recuperar contraseña (MOD-003) (REQ-010; P-6).
- MOD-002 no implementa lógica ni pantalla de recuperación; la ruta exacta se
  concreta en Fase 3.

### Idiomas

- La interfaz del módulo está disponible en español e inglés; los mensajes del
  formulario de acceso y de error se muestran en el idioma del usuario (REQ-011;
  RT-8).

### Seguridad transversal

- Comunicaciones por HTTPS con TLS 1.2 o superior; redirección automática de HTTP
  a HTTPS y cabecera HSTS; sin transmisión de credenciales ni datos sensibles
  por HTTP sin cifrar (RT-2).
- Verificación de contraseña contra el hash almacenado con algoritmo específico
  de contraseñas, sal única y parámetros de coste seguros (RT-1).
- Cumplimiento y verificación mediante pruebas de seguridad de las ediciones
  vigentes de OWASP Top 10 y OWASP API Security Top 10, antes de producción y
  periódicamente (RT-3).

## Contratos afectados

Necesidades contractuales a nivel funcional (el contrato OpenAPI, la obtención
del token CSRF, la forma exacta de la cookie y el plan técnico se definen en
Fase 3):

- **Inicio de sesión**: operación que recibe correo electrónico, contraseña y
  token de CAPTCHA; devuelve éxito con sesión iniciada (cookie de sesión
  regenerada) o error con el mensaje genérico. Debe contemplar los motivos de
  fallo sin distinguirlos externamente: credenciales incorrectas, cuenta no
  activa, CAPTCHA inválido, límite de intentos excedido. El formato de error
  sigue el formato unificado de la constitución (§11).
- **CAPTCHA**: interfaz con el proveedor Google reCAPTCHA; el servidor verifica
  el token antes de conceder el acceso. La versión/variante se concreta en
  Fase 3.
- **Sesión**: cookie de sesión persistente en el equipo del usuario (no de sesión
  de navegador), con los atributos `Secure`, `HttpOnly` y `SameSite`; el
  arquitecto concretará en Fase 3 los atributos y la expiración máxima admitida
  por el navegador. Identificador regenerado tras autenticar; sesión sin
  expiración absoluta ni por inactividad (D-3); invalidación en servidor al hacer
  logout.
- **Protección CSRF**: token CSRF exigido en el login y en las operaciones
  autenticadas que cambian estado.
- **Cierre de sesión**: operación que invalida la sesión actual y limpia la
  cookie; no existe operación de cierre de sesiones en todos los dispositivos en
  v1.
- **Datos persistidos**: sesiones (identificador, usuario, validez) capaces de
  invalidarse en servidor; eventos de autenticación y disparos de rate limit
  registrados de forma estructurada. El detalle del esquema se define en Fase 3;
  este módulo no introduce cambios en los datos de cuentas de usuario.
- **Ruta reservada a MOD-003**: ruta de la página de Login que enlaza a
  Recuperar contraseña; su valor exacto se concreta en Fase 3.
- **Cumplimiento OWASP**: evidencia de pruebas de seguridad con fecha de
  consulta de las ediciones vigentes.

## Criterios de aceptación

- [ ] CA-1: Dado un usuario con cuenta en estado `activo` que introduce su
  correo y su contraseña correctos y supera el CAPTCHA dentro del límite de
  intentos, cuando envía el formulario de acceso, entonces el sistema concede el
  acceso, crea la sesión con un identificador renovado y cookie `Secure`,
  `HttpOnly` y `SameSite`, sin caducidad por tiempo, y le habilita el acceso a
  los módulos privados. (REQ-001, REQ-002, REQ-003, REQ-005, REQ-007, REQ-008,
  REQ-012, REQ-013, REQ-014, REQ-016, REQ-021; RB-1, RB-2, RB-4; RT-1, RT-4,
  RT-6, RT-7)
- [ ] CA-2: Dado un usuario con cuenta `activo` que introduce su correo correcto
  y una contraseña incorrecta, cuando envía el formulario de acceso, entonces el
  sistema muestra el mensaje genérico de error, no concede acceso y no crea
  sesión ni cookie de sesión. (REQ-003, REQ-006, REQ-007; RB-3)
- [ ] CA-3: Dado un correo que no corresponde a ninguna cuenta, cuando alguien
  envía el formulario de acceso con ese correo y una contraseña cualquiera,
  entonces el sistema muestra exactamente el mismo mensaje genérico que en
  CA-2, sin revelar que el correo no existe, y no concede acceso. (REQ-003,
  REQ-006; RB-3)
- [ ] CA-4: Dado un usuario con cuenta en estado `pendiente` que introduce su
  correo y contraseña correctos y supera el CAPTCHA, cuando envía el formulario
  de acceso, entonces el sistema muestra el mismo mensaje genérico que en CA-2
  y CA-3, no revela que la cuenta existe ni su estado, y no concede acceso.
  (REQ-004, REQ-006; RB-1, RB-3)
- [ ] CA-5: Dada una cuenta registrada con el correo «usuario@example.com»,
  cuando alguien intenta acceder como «Usuario@example.com» o con espacios
  añadidos, entonces se considera un correo distinto (comparación literal, sin
  normalización), se rechaza con el mensaje genérico y no se concede acceso; y
  cuando introduce exactamente «usuario@example.com» con la contraseña correcta,
  entonces el acceso puede concederse. (REQ-003; RT-9)
- [ ] CA-6: Dado un usuario con credenciales válidas y cuenta `activo`, cuando
  envía el formulario de acceso sin token de CAPTCHA o con un token inválido,
  expirado o ya utilizado, entonces el servidor lo rechaza tras verificarlo
  contra Google reCAPTCHA, muestra el mensaje genérico y no concede acceso,
  aunque el cliente hubiera marcado el CAPTCHA como superado. (REQ-005, REQ-006,
  REQ-014; RB-2, RB-3; RT-4)
- [ ] CA-7: Dados 5 intentos fallidos dentro de una ventana de 15 minutos para el
  mismo correo o desde la misma IP, cuando se intenta un nuevo acceso dentro de
  esa ventana, entonces el sistema lo rechaza de forma controlada y genérica, sin
  revelar si la cuenta existe, aun con credenciales y CAPTCHA válidos; las
  dimensiones IP y correo se computan de forma independiente y se rechaza en
  cuanto cualquiera supera el límite, solo cuentan los intentos fallidos, un
  acceso correcto no reinicia el contador anticipadamente y no hay bloqueo
  permanente: pasada la ventana de 15 minutos, un acceso con credenciales válidas
  vuelve a ser posible. (REQ-009, REQ-015; RB-7; RT-5)
- [ ] CA-8: Dado un usuario con sesión iniciada, cuando transcurre un tiempo
  prolongado sin actividad, mucho tiempo desde la autenticación o se cierra el
  navegador y se abre de nuevo en el mismo equipo, entonces la sesión sigue siendo
  válida (la cookie de sesión es persistente, no de sesión de navegador) y le
  permite acceder a los módulos privados; y el formulario y la página de Login no
  ofrecen ninguna opción «recordarme». (REQ-008, REQ-016; RB-6; RT-6; D-3)
- [ ] CA-9: Dado un usuario autenticado, cuando cierra su sesión, entonces el
  servidor invalida la sesión actual y limpia la cookie persistente; la
  reutilización de la cookie anterior no concede acceso; no existe en v1 una
  opción de «cerrar sesión en todos los dispositivos» y otras sesiones del
  usuario no se invalidan. (REQ-019, REQ-008; RB-6)
- [ ] CA-10: Dado un usuario que inicia sesión, cuando se compara el
  identificador de sesión anterior a la autenticación con el resultante tras
  autenticarse, entonces son distintos (el identificador se regenera tras
  autenticar) y el identificador previo no se acepta como sesión autenticada.
  (REQ-021, REQ-008)
- [ ] CA-11: Dado un formulario de login o una operación autenticada que cambia
  estado, cuando la petición se envía sin token CSRF válido, entonces el sistema
  la rechaza; además la cookie de sesión incluye `SameSite`. (REQ-021, REQ-016;
  RT-6)
- [ ] CA-12: Dado un intento de acceso (exitoso o fallido) o un disparo de la
  limitación de intentos, cuando el sistema lo atiende, entonces queda un
  registro estructurado con el resultado, el motivo del fallo sin datos
  sensibles (sin contraseña ni hash), el `requestId`, la IP y el usuario cuando
  exista; no se emiten alertas en tiempo real en v1. (REQ-020; D-2)
- [ ] CA-13: Dada la página de Login, cuando se consulta su contenido, entonces
  muestra siempre un enlace a la ruta reservada al Módulo de Recuperar
  contraseña (MOD-003), y el módulo no implementa lógica ni pantalla de
  recuperación de contraseña. (REQ-010)
- [ ] CA-14: Dado un usuario que usa la plataforma, cuando selecciona español o
  inglés, entonces la interfaz del módulo de Login y sus mensajes se muestran en
  ese idioma. (REQ-011; RB-5; RT-8)
- [ ] CA-15: Dado el almacenamiento de las cuentas y la verificación del acceso,
  cuando se inspecciona la contraseña, entonces no aparece en texto plano ni con
  cifrado reversible sino como hash específico de contraseña con sal única y
  parámetros de coste seguros; dos cuentas con la misma contraseña producen
  hashes distintos; y el acceso solo se concede con la contraseña correcta
  verificada contra su hash. (REQ-013, REQ-003; RT-1)
- [ ] CA-16: Dado el servicio de Login, cuando se accede por HTTP o por TLS
  inferior a 1.2, entonces se redirige a HTTPS o se rechaza la conexión, y las
  respuestas por HTTPS incluyen la cabecera HSTS. (REQ-017; RT-2)
- [ ] CA-17: Dado el proceso de puesta en producción y su ciclo de vida, cuando
  se ejecutan las pruebas de seguridad, entonces existe evidencia de verificación
  frente a las ediciones vigentes de OWASP Top 10 y OWASP API Security Top 10,
  con fecha de consulta. (REQ-018; RT-3)
- [ ] CA-18: Dado un visitante sin sesión o con una sesión cerrada por logout,
  cuando intenta acceder a un módulo privado, entonces no se le concede acceso;
  y dado un usuario con sesión válida de cuenta `activo`, cuando accede a un
  módulo privado, entonces se le permite. (REQ-012; RB-4; RT-7)
- [ ] CA-19: Dado un visitante, cuando envía el formulario de acceso sin correo
  electrónico o sin contraseña, entonces el sistema muestra el mismo mensaje
  genérico de error y no concede acceso. (REQ-002, REQ-006; RB-3)

## Casos límite y errores

- Correo no registrado: mensaje genérico idéntico al de contraseña incorrecta.
- Contraseña incorrecta para correo existente: mismo mensaje genérico.
- Cuenta existente en estado `pendiente` con contraseña correcta: mismo mensaje
  genérico; no se concede acceso ni se informa del estado.
- Correo con diferencias de mayúsculas/minúsculas o con espacios añadidos
  respecto al registrado: se trata como correo distinto (sin normalización).
- Campos de correo y/o contraseña vacíos: rechazo con el mensaje genérico.
- CAPTCHA ausente, inválido, expirado o ya utilizado: rechazo en servidor con el
  mensaje genérico; no se concede acceso.
- Límite de intentos excedido (5 intentos fallidos en 15 minutos para el mismo
  correo o desde la misma IP, dimensiones independientes): rechazo controlado y
  genérico; un acceso correcto no reinicia el contador anticipadamente; no hay
  bloqueo permanente de la cuenta; pasada la ventana se permite un nuevo intento.
- Sesión usada mucho tiempo después de autenticarse, tras un largo periodo de
  inactividad o tras cerrar y reabrir el navegador en el mismo equipo: sigue
  siendo válida (sin caducidad; cookie persistente, decisión OQ-2).
- Cookie de sesión reutilizada tras cerrar sesión: rechazada.
- Operación de login o autenticada que cambia estado sin token CSRF válido:
  rechazada.
- Enlace a recuperación de contraseña: siempre presente; conduce a la ruta
  reservada a MOD-003.
- Error de autenticación: el mensaje no expone el motivo real ni datos internos;
  no se crea sesión ni cookie de sesión.
- Los registros de eventos no contienen contraseñas, hashes ni secretos.

## Preguntas abiertas

- [x] OQ-1: Para el límite de 5 intentos fallidos cada 15 minutos por IP y por
  correo (P-4; CA-7), ¿el cómputo de cada dimensión es independiente (se rechaza
  en cuanto cualquiera supera el límite) y un acceso correcto reinicia el contador
  de la cuenta? — Bloquea: CA-7 — Responde: propietario (dcs) + architect. —
  **Decisión (dcs, 2026-12-18):** las dimensiones IP y correo se computan de
  forma independiente y se rechaza en cuanto cualquiera supera el límite; solo
  cuentan intentos fallidos; la ventana de 15 minutos caduca por sí sola y un
  acceso correcto no reinicia el contador anticipadamente.
- [x] OQ-2: Con la sesión sin caducidad y sin opción «recordarme» (P-2), ¿la
  cookie de sesión es de sesión de navegador (se descarta al cerrar el navegador)
  o persistente en el equipo del usuario? — Bloquea: CA-8, CA-9 — Responde:
  propietario (dcs) + architect. — **Decisión (dcs, 2026-12-18):** la cookie de
  sesión es persistente en el equipo del usuario, no de sesión de navegador, para
  que la sesión siga siendo válida hasta el logout aunque se cierre el navegador;
  los atributos concretos (`Secure`, `HttpOnly`, `SameSite`, expiración máxima
  admitida por el navegador) los concretará el architect en Fase 3.

> No quedan preguntas abiertas pendientes de decisión.

## Desviaciones declaradas

Heredadas de `docs/requirements/MOD-002-login.md` (aprobadas por dcs,
2026-12-18):

- D-1: OWASP Top 10:2025 **A07 Authentication Failures** (recomienda
  autenticación multifactor) — Motivo: la entrada solo exige correo, contraseña y
  CAPTCHA; no contempla un segundo factor — Riesgo residual: el robo o
  reutilización de la contraseña basta para acceder.
- D-2: OWASP Top 10:2025 **A09 Security Logging and Alerting Failures**
  (recomienda registrar y alertar sobre fallos de autenticación) — Motivo: las
  alertas en tiempo real quedan fuera de v1 — Riesgo residual: los intentos de
  fuerza bruta o credential stuffing quedan registrados, pero no generan alertas
  en tiempo real.
- D-3: §3.1 «Gestión de sesiones» (tiempos de expiración adecuados) y OWASP Top
  10:2025 **A07 Authentication Failures** — Motivo: decisión P-2 de que la sesión
  no caduque (ni expiración absoluta ni por inactividad) — Riesgo residual: una
  sesión secuestrada permanece válida indefinidamente; se mitiga con cookies
  `Secure`/`HttpOnly`/`SameSite`, HTTPS y el cierre de sesión.

## Trazabilidad

- Requisitos: REQ-001, REQ-002, REQ-003, REQ-004, REQ-005, REQ-006, REQ-007,
  REQ-008, REQ-009, REQ-010, REQ-011, REQ-012, REQ-013, REQ-014, REQ-015,
  REQ-016, REQ-017, REQ-018, REQ-019, REQ-020, REQ-021
- Reglas de negocio: RB-1, RB-2, RB-3, RB-4, RB-5, RB-6, RB-7
- Reglas transversales: RT-1, RT-2, RT-3, RT-4, RT-5, RT-6, RT-7, RT-8, RT-9
- Historias: US-001, US-002, US-003, US-004, US-005, US-006, US-007
- Taiga: `ref` de historias · tareas en el estado de la integración (pendiente)
- Pruebas: pendiente (se definen en Fase 6)

### Cobertura REQ → CA

| REQ | Criterios |
|---|---|
| REQ-001 | CA-1 |
| REQ-002 | CA-1, CA-19 |
| REQ-003 | CA-1, CA-2, CA-3, CA-5, CA-15 |
| REQ-004 | CA-4 |
| REQ-005 | CA-1, CA-6 |
| REQ-006 | CA-2, CA-3, CA-4, CA-6, CA-19 |
| REQ-007 | CA-1, CA-2, CA-3, CA-4, CA-6, CA-7 |
| REQ-008 | CA-1, CA-8, CA-9, CA-10 |
| REQ-009 | CA-7 |
| REQ-010 | CA-13 |
| REQ-011 | CA-14 |
| REQ-012 | CA-1, CA-18 |
| REQ-013 | CA-1, CA-15 |
| REQ-014 | CA-1, CA-6 |
| REQ-015 | CA-7 |
| REQ-016 | CA-1, CA-8, CA-11 |
| REQ-017 | CA-16 |
| REQ-018 | CA-17 |
| REQ-019 | CA-9 |
| REQ-020 | CA-12 |
| REQ-021 | CA-1, CA-10, CA-11 |

### Cobertura RB → CA

| RB | Criterios |
|---|---|
| RB-1 | CA-4 |
| RB-2 | CA-1, CA-6 |
| RB-3 | CA-2, CA-3, CA-4, CA-6, CA-19 |
| RB-4 | CA-1, CA-18 |
| RB-5 | CA-14 |
| RB-6 | CA-8, CA-9 |
| RB-7 | CA-7 |

### Cobertura RT → CA

| RT | Criterios |
|---|---|
| RT-1 | CA-15 |
| RT-2 | CA-16 |
| RT-3 | CA-17 |
| RT-4 | CA-6 |
| RT-5 | CA-7 |
| RT-6 | CA-1, CA-8, CA-11 |
| RT-7 | CA-18 |
| RT-8 | CA-14 |
| RT-9 | CA-5 |

### Cobertura US → CA

| US | Criterios |
|---|---|
| US-001 | CA-1 |
| US-002 | CA-6 |
| US-003 | CA-2, CA-3, CA-4, CA-6, CA-19 |
| US-004 | CA-7 |
| US-005 | CA-13 |
| US-006 | CA-14 |
| US-007 | CA-9 |

### Categorías OWASP referenciadas (consulta 2026-12-18)

- OWASP Top 10:2025: **A01 Broken Access Control**, **A02 Security
  Misconfiguration**, **A04 Cryptographic Failures**, **A07 Authentication
  Failures**, **A09 Security Logging and Alerting Failures**, y todas las
  categorías vigentes para REQ-018/RT-3.
- OWASP API Security Top 10:2023: **API2 Broken Authentication**, **API4
  Unrestricted Resource Consumption**, **API6 Unrestricted Access to Sensitive
  Business Flows**.
