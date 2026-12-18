# ADR 0015: Rate limiting del login en PostgreSQL

- **Estado:** Propuesto — pendiente de Puerta 3a (2026-12-18)
- **Fecha:** 2026-12-18
- **Contexto:** `SPEC-002` (REQ-009, REQ-015; CA-7; OQ-1 resuelta por el
  propietario), `MOD-002`; RT-5; decisiones P-4 (máximo 5 intentos fallidos cada
  15 minutos por IP y por correo, sin bloqueo permanente) y OQ-1 (dimensiones
  independientes, solo cuentan fallidos, la ventana caduca sola y un acceso
  correcto no reinicia el contador). La constitución §4.2 prohíbe estado en
  memoria compartida; el proyecto ya opera PostgreSQL.

## Decisión

Se define el puerto `LoginRateLimiter` con un adaptador PostgreSQL sobre la
tabla `login_attempts`, **independiente** de `registration_attempts`
(ADR 0010/0011):

- Tabla `login_attempts` (migración `<timestamp>_create_login_attempts.js`,
  un cambio lógico):
  - `id uuid PRIMARY KEY DEFAULT gen_random_uuid()`
  - `ip_address inet NOT NULL`
  - `email text NULL`: correo literal tal cual se recibió, sin normalizar
    (RT-9); `NULL` si la petición no traía un correo como cadena no vacía.
  - `created_at timestamptz NOT NULL DEFAULT now()`
  - Índices justificados por las dos consultas de ventana:
    `idx_login_attempts_ip_address_created_at (ip_address, created_at)` y
    `idx_login_attempts_email_created_at_partial (email, created_at) WHERE
    email IS NOT NULL`.
- **Ventana deslizante de 15 minutos; máximo 5 intentos fallidos por IP y 5 por
  correo.** Las dimensiones se computan de forma independiente y se rechaza en
  cuanto cualquiera alcanza 5. Solo se registran los intentos fallidos.
- Comportamiento del puerto:
  - `check({ ipAddress, email })`: antes de CAPTCHA y de la validación de
    credenciales, cuenta fallos en la ventana por IP y por correo literal. Si
    alguna dimensión tiene ≥ 5, devuelve el `retryAfterSeconds` calculado desde
    el intento más antiguo de esa dimensión; el middleware responde `429
    RATE_LIMIT_EXCEEDED` con `Retry-After` y no llama al CAPTCHA ni consulta
    cuentas.
  - `recordFailure({ ipAddress, email })`: registra un fallo. La inserción se
    hace en una transacción corta con `pg_advisory_xact_lock` sobre la IP y el
    correo (mismo patrón que ADR 0011). No se inserta fila si la petición ya fue
    rechazada por límite.
- **Qué cuenta como fallo:** toda petición de login que llega al caso de uso y
  falla por credenciales incorrectas, correo inexistente, cuenta `pendiente`,
  CAPTCHA ausente/inválido/expirado/usado o campos de correo/contraseña ausentes
  o inválidos. Un fallo por CSRF (`403 CSRF_INVALID`) o por CAPTCHA no
  disponible (`503 CAPTCHA_UNAVAILABLE`, fail-closed de infraestructura) no
  consume intento. Si no hay correo utilizable, solo se registra/cuenta la IP.
- **Un acceso correcto no reinicia el contador:** no se borran ni descuentan
  filas al autenticar; la ventana caduca por sí sola a los 15 minutos.
- **Sin bloqueo permanente:** no se modifica la cuenta ni su estado; pasada la
  ventana, un nuevo intento válido es posible.
- La limpieza de filas con más de 24 h se hace de forma oportunista; la tabla
  no crece sin acotar.
- La IP se obtiene de `req.ip` con `trust proxy` explícito y limitado (mismo
  criterio que MOD-001); no se confía en `X-Forwarded-For` arbitrario.

## Alternativas consideradas

| Opción | Por qué no |
|---|---|
| Reutilizar `registration_attempts` y `RegistrationRateLimiter` | El registro cuenta todas las solicitudes y el login solo fallos, sin reinicio por éxito; compartir tabla/puerto acopla dos reglas distintas y complica el índice y la limpieza |
| Contador en memoria por proceso | No compartido entre réplicas, se pierde al reiniciar y viola la constitución §4.2 |
| Redis o almacén externo con TTL | Introduce servicio y cliente nuevos sin necesidad en v1; PostgreSQL ya es obligatorio |
| Librería de rate limiting (p. ej. `express-rate-limit`) con store en memoria | Dependencia nueva y store no compartido; la clave por IP y correo literal y la semántica «solo fallos, sin reinicio» se definen mejor en el caso de uso |
| Limitar solo por IP o solo por correo | El propietario exige ambos; un atacante distribuido variaría la dimensión no limitada |
| Reservar el intento antes de validar y borrarlo si tiene éxito | Cerraría la carrera de concurrencia, pero penalizaría caídas del proceso y añade escritura en el camino feliz; se acepta el riesgo residual de concurrencia (abajo) |

## Consecuencias

- Positivas: varias réplicas comparten el límite; sin servicios ni dependencias
  nuevos; respuesta 429 genérica con `Retry-After` sin revelar si la cuenta
  existe; el límite se aplica antes del CAPTCHA y de la consulta de cuenta.
- Negativas asumidas: cada intento de login hace lecturas adicionales en
  PostgreSQL y cada fallo una escritura; los índices y la limpieza tienen coste
  de mantenimiento.
- Riesgo residual:
  - **Carrera de concurrencia:** entre el `check` y el `recordFailure` de una
    petición fallida, una ráfaga concurrente podría evaluar alguna petición más
    allá del quinto fallo. La ventana de 15 minutos y el coste de scrypt/CAPTCHA
    reducen la ventaja; si se observa, se podrá endurecer con reserva de intento
    o límite adicional en el borde.
  - Una avalancha desde muchas IPs distintas sigue consumiendo base de datos;
    el límite por IP depende de que `trust proxy` esté bien configurado.
  - El límite por correo literal puede eludirse variando mayúsculas/espacios,
    pero entonces actúa el límite por IP (RT-9 es una decisión del propietario).
  - Al ser solo fallos, un atacante que acierte una contraseña no reinicia el
    contador (decisión OQ-1); la ventana de 15 minutos acota la penalización.
- Cuándo se revisa: si se añade Redis o un gateway con rate limiting, si el
  volumen de intentos hace costosa la tabla o si se observa abuso en la carrera
  de concurrencia.
