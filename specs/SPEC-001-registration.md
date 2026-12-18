# SPEC-001 — Registro de usuario

- **Módulo:** MOD-001
- **Estado:** Aprobada
- **Aprobada por:** dcs · **Fecha:** 2026-12-17
- **Tipo:** Funcionalidad

> Ediciones OWASP vigentes consultadas el **2026-12-17**: OWASP Top 10:**2025**
> (web) y OWASP API Security Top 10:**2023** (API). La edición no se congela
> (R-12). Fuente funcional: `docs/requirements/MOD-001-registration.md`
> (MOD-001, aprobada en Puerta 1 por dcs, 2026-12-17).

## Contexto

DCSTrader es una herramienta web de registro, seguimiento y análisis de trading;
no es una plataforma de ejecución de órdenes. Los módulos públicos son Registro,
Login y Recuperar contraseña; los privados solo son accesibles por usuarios
logueados con cuenta activa.

El Módulo de Registro es la puerta de entrada: permite a un visitante crear una
cuenta de acceso con correo electrónico y contraseña; la cuenta nace en estado
`pendiente` y se activa al confirmar el enlace enviado por correo. Sin registro
no existen usuarios para Login ni para los módulos privados.

## Alcance

**Incluye:**

- Formulario de registro con correo electrónico, contraseña y confirmación.
- Validación de formato y unicidad del correo (comparación literal, sin
  normalización).
- Validación de la política de contraseña (8–15 caracteres y complejidad) y de
  la confirmación.
- Opción de mostrar contraseña y confirmación.
- CAPTCHA con proveedor Google reCAPTCHA, validado obligatoriamente en servidor.
- Información de errores al usuario, con mensaje genérico para el caso de cuenta
  ya existente.
- Limitación de intentos (5 intentos cada 15 minutos por IP y por correo).
- Creación de la cuenta en estado `pendiente`, con tipo `trader` y credenciales
  almacenadas de forma segura.
- Envío del correo de confirmación; enlace sin caducidad, de un solo uso y sin
  reenvío.
- Activación de la cuenta a `activo` al confirmar el enlace; tras confirmar, el
  usuario pasa por Login sin inicio de sesión automático.
- Requisitos de seguridad transversales aplicables (RT-1 a RT-8), con las
  categorías OWASP vigentes.

**No incluye:**

- Login, autenticación y gestión de sesión (MOD-002).
- Recuperación de contraseña (MOD-003).
- Funcionalidades de administrador: en v1 no existen.
- Módulos privados (MOD-004 a MOD-008).
- Gestión de cuentas de trading u operaciones; en v1 el registro de operaciones
  es manual y la importación desde brókeres (IBKR, XTB) es futura (v2, RB-6).
- Versión/variante concreta de reCAPTCHA (se concreta en Fase 3).

## Comportamiento esperado

### Alta de usuario

1. El visitante introduce en el formulario de registro: correo electrónico,
   contraseña, confirmación de contraseña, el idioma (`es` o `en`, parámetro
   obligatorio) y resuelve el CAPTCHA.
2. El usuario puede alternar la visibilidad de la contraseña y de su
   confirmación (mostrar/ocultar).
3. El sistema valida, sin normalizar el correo:
   - formato válido de correo electrónico mediante validación pragmática (no
     RFC 5322 completa): sin espacios, una sola `@`, parte local y dominio con
     formato razonable y longitud máxima acotada (p. ej. 254 caracteres); la
     regla exacta se concreta en el contrato OpenAPI de Fase 3a y se aplica
     igual en frontend y backend;
   - que el correo, comparado literalmente, no esté ya registrado (ni en estado
     `activo` ni en estado `pendiente`);
   - que la contraseña tenga entre 8 y 15 caracteres (longitud en caracteres) e
     incluya al menos una mayúscula, una minúscula, un número y un carácter
     especial (símbolo ASCII imprimible no alfanumérico);
   - que la contraseña y su confirmación coincidan;
   - que el idioma esté presente y sea `es` o `en`;
   - que el CAPTCHA se haya resuelto correctamente.
4. El CAPTCHA se valida en el servidor contra Google reCAPTCHA antes de ejecutar
   el alta; el servidor rechaza peticiones sin token, con token expirado o ya
   utilizado cuando el proveedor lo permita. La validación exclusiva en el
   navegador no es suficiente.
5. Se aplica la limitación de intentos: máximo 5 intentos cada 15 minutos por IP
   y por correo.
6. Superadas todas las validaciones, el sistema crea la cuenta de usuario con
   tipo `trader` y estado `pendiente`, almacena la contraseña mediante hash
   específico para contraseñas con sal única y parámetros de coste seguros, y
   envía un correo de confirmación con enlace en el idioma indicado por el
   usuario (`es` o `en`).
7. Si el envío del correo de confirmación falla tras intentar crear la cuenta, se
   revierte/compensa el alta: no se consolida ninguna cuenta `pendiente` y se
   devuelve un error para que el usuario reintente.
8. El alta no crea sesión ni cookie de sesión.

Si alguna validación falla, no se crea la cuenta y se informa al usuario del
error correspondiente. Cuando el correo ya está registrado (activo o pendiente),
el mensaje es genérico y no revela si el correo existe en el sistema.

### Confirmación de correo

1. El enlace del correo de confirmación no caduca (sin límite de vigencia) y es
   de un solo uso: queda invalidado tras usarse.
2. No existe funcionalidad de reenvío del correo de confirmación.
3. Al acceder al enlace y confirmar, la cuenta pasa de `pendiente` a `activo`.
4. Un enlace ya utilizado, o un enlace no válido, se rechaza sin cambiar el
   estado de la cuenta.
5. Tras confirmar, el usuario pasa por Login; no se inicia sesión automáticamente
   ni se crea sesión en el registro.

### Seguridad transversal

- Comunicaciones por HTTPS con TLS 1.2 o superior; redirección automática de
  HTTP a HTTPS y cabecera HSTS; sin transmisión de credenciales ni datos
  sensibles por HTTP sin cifrar.
- Identificadores de sesión seguros y cookies Secure, HttpOnly y SameSite cuando
  exista sesión (en este módulo no se crea sesión; el requisito aplica a los
  módulos que la gestionen).
- Verificación del cumplimiento de las ediciones vigentes de OWASP Top 10 y
  OWASP API Security Top 10 mediante pruebas de seguridad antes de producción y
  periódicamente.

## Contratos afectados

Necesidades contractuales a nivel funcional (el contrato OpenAPI y el plan
técnico se definen en Fase 3):

- **Alta de cuenta**: operación que recibe correo electrónico, contraseña,
  confirmación de contraseña, idioma requerido (`es` o `en`) y token de CAPTCHA;
  devuelve resultado de éxito (sin sesión) o error de validación. Debe contemplar
  errores de formato de correo (validación pragmática no RFC 5322: sin espacios,
  una sola `@`, parte local y dominio con formato razonable y longitud máxima
  acotada; regla exacta en el contrato OpenAPI de Fase 3a, igual en frontend y
  backend), correo ya existente (mensaje genérico), contraseña no válida,
  confirmación no coincidente, idioma ausente o con valor distinto de `es`/`en`,
  CAPTCHA inválido, límite de intentos excedido y fallo del envío del correo de
  confirmación (que revierte/compensa el alta y devuelve error para reintentar).
  El formato de error sigue el formato unificado de la constitución (§11).
- **Confirmación de correo**: operación que recibe el enlace/token de
  confirmación y activa la cuenta; debe distinguir enlace válido, enlace ya
  utilizado y enlace no válido, sin crear sesión.
- **Datos persistidos**: cuenta de usuario con correo electrónico, hash de
  contraseña con sal y parámetros de coste, tipo de usuario, estado
  (`pendiente`/`activo`) y token de confirmación de un solo uso sin caducidad.
- **Correo saliente**: envío del correo de confirmación con el enlace en el
  idioma indicado por el usuario (`es` o `en`). Si el envío falla, el alta se
  revierte/compensa y no se consolida ninguna cuenta `pendiente`.
- **Sin cambios contractuales** en otros módulos; MOD-002 y los módulos privados
  dependen de cuentas en estado `activo`.

## Criterios de aceptación

- [ ] CA-1: Dado un visitante con un correo válido no registrado, una contraseña
  válida, confirmación coincidente, idioma `es` o `en` y CAPTCHA superado, cuando
  envía el registro, entonces se crea la cuenta en estado `pendiente`, de tipo
  `trader`, con la contraseña almacenada como hash seguro y se envía el correo de
  confirmación en el idioma indicado, sin iniciar sesión. (REQ-001, REQ-007,
  REQ-009, REQ-010, REQ-012, REQ-013, REQ-015, REQ-017, REQ-021; RB-5, RB-7)
- [ ] CA-2: Dado un visitante, cuando intenta registrarse con un correo con
  formato inválido según la validación pragmática (con espacios, sin exactamente
  una `@`, con parte local o dominio de formato no razonable o que excede la
  longitud máxima acotada), entonces el sistema muestra un error de correo no
  válido y no crea la cuenta, con la misma regla en frontend y backend.
  (REQ-002, REQ-008)
- [ ] CA-3: Dado un correo ya registrado y activo, cuando un visitante intenta
  registrarse con ese correo, entonces el sistema rechaza el registro con un
  mensaje genérico que no revela que el correo existe y no crea una cuenta nueva.
  (REQ-003, REQ-008; RB-2)
- [ ] CA-4: Dado un correo ya registrado en estado `pendiente`, cuando un
  visitante intenta registrarse con ese correo, entonces el sistema lo rechaza
  igual que una cuenta ya existente, con el mismo mensaje genérico, y no crea
  otra cuenta ni reenvía confirmación. (REQ-003, REQ-008; RB-2)
- [ ] CA-5: Dado un correo registrado «usuario@example.com», cuando un visitante
  intenta registrarse con «Usuario@example.com», entonces se considera un correo
  distinto y el registro puede completarse; y cuando introduce un correo con
  espacios, entonces la validación de formato se evalúa sin recortar espacios.
  (REQ-002, REQ-003; RB-2)
- [ ] CA-6: Dado un visitante, cuando introduce una contraseña de menos de 8 o
  más de 15 caracteres, o sin mayúscula, sin minúscula, sin número o sin símbolo
  ASCII imprimible no alfanumérico, entonces el sistema informa del
  incumplimiento y no crea la cuenta. (REQ-004, REQ-008; RB-1)
- [ ] CA-7: Dado un visitante, cuando la contraseña y su confirmación no
  coinciden, entonces el sistema informa del error y no crea la cuenta.
  (REQ-005, REQ-008; RB-3)
- [ ] CA-8: Dado un visitante en el formulario de registro, cuando activa la
  opción de mostrar contraseña, entonces se muestran visibles tanto la contraseña
  como su confirmación, y puede ocultarlas de nuevo. (REQ-006)
- [ ] CA-9: Dado un visitante, cuando envía el registro sin token de CAPTCHA o
  con un token inválido, expirado o ya utilizado, entonces el servidor lo rechaza
  tras verificarlo contra Google reCAPTCHA, muestra un error de CAPTCHA y no crea
  la cuenta, aunque el cliente hubiera marcado el CAPTCHA como superado.
  (REQ-007, REQ-008, REQ-017)
- [ ] CA-10: Dadas más de 5 solicitudes de registro en 15 minutos desde la misma
  IP o para el mismo correo, cuando se intenta el sexto registro, entonces el
  sistema rechaza la solicitud por límite de intentos, aun con datos y CAPTCHA
  válidos. (REQ-018)
- [ ] CA-11: Dado un usuario con cuenta `pendiente` que abre el enlace de
  confirmación recibido, cuando confirma su registro, entonces la cuenta pasa a
  estado `activo`, no se inicia sesión automáticamente ni se crea sesión, y el
  usuario debe pasar por Login para acceder. (REQ-011, REQ-019; RB-4)
- [ ] CA-12: Dado un enlace de confirmación ya utilizado, cuando alguien lo abre
  de nuevo, entonces se rechaza y la cuenta no cambia de estado. (REQ-011;
  RB-4)
- [ ] CA-13: Dado un enlace de confirmación emitido hace tiempo (sin límite de
  vigencia), cuando el usuario lo usa por primera vez, entonces la cuenta pasa a
  estado `activo`. (REQ-010, REQ-011; RB-4)
- [ ] CA-14: Dado un correo de confirmación no recibido por el usuario, cuando
  busca una opción de reenvío, entonces el módulo no ofrece funcionalidad de
  reenvío del correo de confirmación. (REQ-010; RB-4)
- [ ] CA-15: Dado el servicio de registro, cuando se accede por HTTP o por TLS
  inferior a 1.2, entonces se redirige a HTTPS o se rechaza la conexión, y las
  respuestas por HTTPS incluyen la cabecera HSTS. (REQ-016)
- [ ] CA-16: Dado el almacenamiento de una cuenta recién registrada, cuando se
  inspeccionan las credenciales almacenadas, entonces la contraseña no aparece en
  texto plano ni con cifrado reversible, sino como hash específico de contraseña
  con sal única y parámetros de coste seguros; dos cuentas con la misma
  contraseña producen hashes distintos. (REQ-009, REQ-015)
- [ ] CA-17: Dado un usuario de la plataforma, cuando cambia el idioma a español
  o inglés, entonces la interfaz del módulo de registro está disponible en ambos
  idiomas. (REQ-014)
- [ ] CA-18: Dadas las cuentas creadas mediante el registro público, cuando se
  consulta su tipo, entonces todas son de tipo `trader` y no existe registro ni
  funcionalidad de administrador en v1. (REQ-012, REQ-013; RB-5)
- [ ] CA-19: Dado el proceso de puesta en producción y su ciclo de vida, cuando
  se ejecutan las pruebas de seguridad, entonces existe evidencia de verificación
  frente a las ediciones vigentes de OWASP Top 10 y OWASP API Security Top 10
  con fecha de consulta. (REQ-020)
- [ ] CA-20: Dado el módulo de registro en v1, cuando se consultan sus
  operaciones, entonces no ofrece importación desde brókeres ni gestión de
  operaciones (el registro de operaciones v1 es manual y la importación es futura
  v2). (RB-6)
- [ ] CA-21: Dado un visitante con datos válidos y CAPTCHA superado, cuando el
  envío del correo de confirmación falla después de intentar crear la cuenta,
  entonces el alta se revierte/compensa, no se consolida ninguna cuenta
  `pendiente` y el sistema devuelve un error para que el usuario reintente.
  (REQ-001, REQ-009, REQ-010)
- [ ] CA-22: Dado un visitante con el resto de datos válidos y CAPTCHA superado,
  cuando envía el registro sin indicar el idioma o con un idioma distinto de `es`
  o `en`, entonces el sistema muestra un error de validación de idioma y no crea
  la cuenta; y cuando lo envía con `es` o con `en`, entonces el correo de
  confirmación se envía en ese idioma. (REQ-021; RB-7)

## Casos límite y errores

- Correo con formato inválido según la validación pragmática (incluidos espacios
  al inicio o al final, que no se recortan; correo sin exactamente una `@`; parte
  local o dominio de formato no razonable; o longitud superior al máximo
  acotado): error de validación, sin creación de cuenta.
- Correo ya registrado en estado `activo` o `pendiente`: mismo rechazo con
  mensaje genérico que no revela existencia; no se crea cuenta ni se reenvía
  confirmación.
- Diferencias solo de mayúsculas/minúsculas en el correo: se consideran correos
  distintos (sin normalización).
- Contraseña de longitud 7 o 16, o con falta de cualquier clase de carácter
  exigida: error de validación de contraseña.
- Confirmación de contraseña distinta: error de validación.
- Idioma ausente o con valor distinto de `es` o `en`: error de validación de
  idioma, sin creación de cuenta.
- Idioma `es` o `en` en un registro válido: el correo de confirmación se envía en
  ese idioma.
- Token de CAPTCHA ausente, inválido, expirado o ya utilizado: rechazo en
  servidor; no se ejecuta el alta.
- Superación del límite de 5 intentos cada 15 minutos por IP o por correo:
  rechazo por límite de intentos.
- Enlace de confirmación ya utilizado o no válido: rechazo sin cambio de estado.
- Enlace de confirmación usado mucho tiempo después: válido si no se ha usado
  antes (sin caducidad).
- Error en una validación: no se crea la cuenta; se informa el error al usuario.
- Fallo del envío del correo de confirmación tras intentar crear la cuenta: se
  revierte/compensa el alta, no se consolida ninguna cuenta `pendiente` y se
  devuelve un error para que el usuario reintente.

## Preguntas abiertas

- [x] OQ-1: Si el envío del correo de confirmación falla después de crear la
  cuenta, ¿se conserva la cuenta en estado `pendiente` (sin reenvío disponible) o
  se revierte el alta? — Bloquea: CA-1, REQ-010 — Responde: propietario (dcs).
  — **Decisión (dcs, 2026-12-17):** se revierte/compensa el alta: no se
  consolida ninguna cuenta `pendiente` y se devuelve un error para que el
  usuario reintente.
- [x] OQ-2: ¿Qué definición concreta de «formato válido» de correo electrónico se
  adopta (p. ej. RFC 5322 o una validación más simple)? — Bloquea: CA-2, CA-5,
  REQ-002 — Responde: propietario (dcs) / architect en Fase 3. — **Decisión (dcs,
  2026-12-17):** validación pragmática, no RFC 5322 completa: sin espacios (no
  se normaliza), una sola `@`, parte local y dominio con formato razonable y
  longitud máxima acotada (p. ej. 254 caracteres); la regla exacta la concreta el
  arquitecto en el contrato OpenAPI de Fase 3a y se aplica igual en frontend y
  backend.

## Trazabilidad

- Requisitos: REQ-001, REQ-002, REQ-003, REQ-004, REQ-005, REQ-006, REQ-007,
  REQ-008, REQ-009, REQ-010, REQ-011, REQ-012, REQ-013, REQ-014, REQ-015,
  REQ-016, REQ-017, REQ-018, REQ-019, REQ-020, REQ-021
- Reglas de negocio: RB-1, RB-2, RB-3, RB-4, RB-5, RB-6, RB-7
- Reglas transversales: RT-1, RT-2, RT-3, RT-4, RT-5, RT-6, RT-7, RT-8
- Historias: US-001, US-002, US-003, US-004, US-005
- Taiga: `ref` de historias · tareas en el estado de la integración (pendiente)
- Pruebas: pendiente (se definen en Fase 6)

### Cobertura REQ → CA

| REQ | Criterios |
|---|---|
| REQ-001 | CA-1, CA-21 |
| REQ-002 | CA-2, CA-5 |
| REQ-003 | CA-3, CA-4, CA-5 |
| REQ-004 | CA-6 |
| REQ-005 | CA-7 |
| REQ-006 | CA-8 |
| REQ-007 | CA-1, CA-9 |
| REQ-008 | CA-2, CA-3, CA-4, CA-6, CA-7, CA-9 |
| REQ-009 | CA-1, CA-16, CA-21 |
| REQ-010 | CA-1, CA-13, CA-14, CA-21 |
| REQ-011 | CA-11, CA-12, CA-13 |
| REQ-012 | CA-1, CA-18 |
| REQ-013 | CA-1, CA-18 |
| REQ-014 | CA-17 |
| REQ-015 | CA-1, CA-16 |
| REQ-016 | CA-15 |
| REQ-017 | CA-1, CA-9 |
| REQ-018 | CA-10 |
| REQ-019 | CA-11 |
| REQ-020 | CA-19 |
| REQ-021 | CA-1, CA-22 |

### Cobertura RB → CA

| RB | Criterios |
|---|---|
| RB-1 | CA-6 |
| RB-2 | CA-3, CA-4, CA-5 |
| RB-3 | CA-7 |
| RB-4 | CA-11, CA-12, CA-13, CA-14 |
| RB-5 | CA-1, CA-18 |
| RB-6 | CA-20 |
| RB-7 | CA-1, CA-22 |

### Categorías OWASP referenciadas (consulta 2026-12-17)

- OWASP Top 10:2025: **A02 Security Misconfiguration**, **A04 Cryptographic
  Failures**, **A07 Authentication Failures**, y todas las categorías vigentes
  para REQ-020/RT-3.
- OWASP API Security Top 10:2023: **API2 Broken Authentication**, **API4
  Unrestricted Resource Consumption**, **API6 Unrestricted Access to Sensitive
  Business Flows**.
