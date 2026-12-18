# ADR 0018: Fallo de login genérico, antienumeración y respuesta HTTP

- **Estado:** Propuesto — pendiente de Puerta 3a (2026-12-18)
- **Fecha:** 2026-12-18
- **Contexto:** `SPEC-002` (REQ-003, REQ-004, REQ-006, REQ-007, REQ-014;
  CA-2, CA-3, CA-4, CA-5, CA-6, CA-19), `MOD-002`; decisiones P-1 (mensaje
  genérico siempre, sin revelar existencia ni estado), P-5/RT-9 (comparación
  literal del correo) y P-8; OWASP Top 10:2025 **A07 Authentication Failures** y
  OWASP API Security Top 10:2023 **API2 Broken Authentication** y **API6
  Unrestricted Access to Sensitive Business Flows** (consulta 2026-12-18).

## Decisión

Toda autenticación fallida produce **una única respuesta externa idéntica**:

- HTTP `401`, cuerpo del formato unificado §11 con `error.code: "LOGIN_FAILED"`,
  `message` genérico («No se pudo iniciar sesión») y `details: []`, sin
  `Set-Cookie` de sesión autenticada. Es la misma respuesta para contraseña
  incorrecta, correo inexistente, cuenta `pendiente`, CAPTCHA ausente/inválido/
  expirado/usado y campos de correo/contraseña ausentes o inválidos (P-1, RB-3,
  CA-19). No se devuelven detalles de validación por campo en el login.
- El servidor valida el CAPTCHA contra Google reCAPTCHA (mismo puerto
  `CaptchaVerifier` y ADR 0007 de MOD-001) antes de conceder acceso; un CAPTCHA
  fallido se traduce al mismo `401 LOGIN_FAILED` (no a un `422` con detalle
  `CAPTCHA_INVALID` como en el alta, porque aquí el mensaje debe ser genérico).
  Si el proveedor no está disponible o expira el timeout, fail-closed con
  `503 CAPTCHA_UNAVAILABLE` (fallo de infraestructura, no de credenciales).
- El correo se busca **literalmente** con el `UserRepository.findByEmail`
  existente (RT-9), sin `trim` ni `toLowerCase`; la contraseña se verifica con el
  `PasswordHasher` de ADR 0006 (reutilizado de MOD-001) contra el hash
  almacenado, y solo se concede acceso si la cuenta está `activo`.
- **Igualación de tiempos:** cuando el correo no existe, está `pending` o falta,
  el caso de uso ejecuta una verificación scrypt contra un hash ficticio con los
  mismos parámetros de ADR 0006, para que el tiempo de respuesta no delate la
  existencia/estado de la cuenta. La comparación es de coste similar, no
  garantiza tiempos idénticos.
- Respuestas HTTP diferenciadas solo por causas no relacionadas con la cuenta:
  - `400 BAD_REQUEST`: JSON mal formado.
  - `403 CSRF_INVALID`: token CSRF ausente o no válido (ADR 0016).
  - `413 PAYLOAD_TOO_LARGE`: cuerpo por encima del límite.
  - `429 RATE_LIMIT_EXCEEDED` + `Retry-After`: límite de intentos superado
    (ADR 0015); mensaje genérico y la comprobación por IP/correo es idéntica para
    correos existentes e inexistentes, por lo que no revela si la cuenta existe.
  - `503 CAPTCHA_UNAVAILABLE`: proveedor de CAPTCHA no disponible (fail-closed).
  - `500 INTERNAL_ERROR`: error no controlado, sin trazas.
- El orden de ejecución evita sondas: validación de forma mínima → CSRF →
  rate limit (IP y correo literal) → CAPTCHA en servidor → búsqueda literal del
  usuario → estado `activo` → verificación de contraseña → creación de sesión.
  Antes de superar CAPTCHA no se consulta la base de datos de usuarios.

## Alternativas consideradas

| Opción | Por qué no |
|---|---|
| Códigos/mensajes distintos por motivo (correo inexistente, contraseña incorrecta, cuenta pendiente, CAPTCHA) | Contradice P-1, RB-3 y CA-2/CA-3/CA-4/CA-6: permite enumerar cuentas |
| `422 VALIDATION_ERROR` con `details` por campo (como en el alta) | CA-19 exige el mismo mensaje genérico cuando faltan correo o contraseña; además facilita sondear la forma del flujo |
| `200` con cuerpo de error | Semántica HTTP incorrecta y rompe el formato unificado §11 |
| CAPTCHA devuelve `422 CAPTCHA_INVALID` como en el registro | Aunque no revela la cuenta, rompe «siempre el mismo mensaje» de RB-3; un atacante podría distinguir que su CAPTCHA falló sin consumir credenciales |
| No hacer verificación ficticia de scrypt | El tiempo de respuesta (muy distinto entre correo inexistente y contraseña incorrecta por el coste de scrypt) permitiría enumerar cuentas |
| `429` solo por IP o solo por correo | El propietario exige ambas dimensiones independientes (OQ-1, ADR 0015) |

## Consecuencias

- Positivas: una sola respuesta de fallo verificable por pruebas («mismo cuerpo
  y mismo código para todos los motivos»); reduce enumeración por contenido y
  por tiempo; respeta el formato unificado §11 y la semántica HTTP.
- Negativas asumidas: el usuario no recibe detalle de por qué falló (p. ej.
  CAPTCHA caducado o cuenta pendiente); la UI debe mostrar el mensaje genérico y
  ofrecer reintento; el coste por intento con correo inexistente es el de scrypt
  (mitigado por el rate limit).
- Riesgo residual:
  - **D-1 aceptada por dcs (2026-12-18):** no hay segundo factor; el robo o
    reutilización de la contraseña basta para acceder.
  - La igualación de tiempos es aproximada (diferencias de red, consultas y
    estado del sistema pueden persistir); se complementa con el rate limit por
    IP y por correo y con el CAPTCHA obligatorio.
  - Un ataque de fuerza bruta distribuido con muchas IPs y correos sigue siendo
    posible dentro de los límites de CAPTCHA/rate limit; las alertas quedan
    fuera de v1 (D-2).
- Cuándo se revisa: si se introduce un mensaje diferenciado (contradice P-1), si
  cambia el proveedor de CAPTCHA o si se añade MFA.
