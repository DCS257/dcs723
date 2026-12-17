# ADR 0011: Rate limiting del registro en PostgreSQL

- **Estado:** Aceptado — Puerta 3a, 2026-12-17
- **Fecha:** 2026-12-17
- **Contexto:** `SPEC-001` (REQ-018, CA-10), `MOD-001`; decisión P-6 del
  propietario: máximo 5 intentos cada 15 minutos por IP y por correo. La
  constitución §4.2 exige escalabilidad horizontal y prohíbe estado en memoria
  compartida entre peticiones; el proyecto ya obliga a PostgreSQL.

## Decisión

La limitación de intentos se implementa con el puerto
`RegistrationRateLimiter` y un adaptador PostgreSQL sobre la tabla
`registration_attempts` (ADR 0010).

- Ventana deslizante de 15 minutos; límite de 5 intentos **por IP** y **por
  correo** (se comprueban ambos; si cualquiera alcanza 5 se rechaza).
- Cada solicitud que supera la validación de forma del cuerpo HTTP y entra al
  caso de uso consume un intento. Se guarda la IP y el correo literal recibido
  (sin normalizar, coherente con REQ-002/REQ-003); si el cuerpo no trae correo
  válido como cadena, solo se registra la IP.
- La comprobación y la inserción del intento se hacen en una misma transacción
  con bloqueos de asesoramiento (`pg_advisory_xact_lock`) sobre la IP y el
  correo para que dos peticiones concurrentes no superen el límite.
- Si el límite se ha alcanzado, no se inserta un nuevo intento y se devuelve
  `429 Too Many Requests` con `Retry-After` calculado desde el intento más
  antiguo de la ventana; el código de error es `RATE_LIMIT_EXCEEDED`.
- La retención de filas antiguas se hace con una limpieza periódica/oportunista
  que elimina intentos fuera de la ventana (o con más de 24 h); no crece sin
  acotar.
- El límite se aplica **antes** de la verificación de CAPTCHA y de la
  comprobación de unicidad, para evitar consumo de servicios externos y sondas
  de enumeración.

## Alternativas consideradas

| Opción | Por qué no |
|---|---|
| Contador en memoria por proceso | No es compartido entre réplicas, se pierde al reiniciar y viola la escalabilidad horizontal de la constitución |
| Redis u otro almacén externo con TTL | Resolvería el problema, pero introduce un servicio y cliente nuevos para v1 sin necesidad; más infraestructura que operar |
| Middleware de rate limiting de una librería (p. ej. `express-rate-limit`) | Por defecto usa memoria local; requeriría un store externo y una dependencia nueva; además la clave por IP+cuerpo de correo y la ventana exacta quedan mejor definidas en nuestro caso de uso |
| Limitar solo por IP o solo por correo | El propietario exige ambos; un atacante distribuido variaría el que no se limita |

## Consecuencias

- Positivas: funciona igual con varias réplicas; no añade servicios ni
  dependencias; el límite es auditable y consultable; se puede probar con la
  misma suite contra PostgreSQL real.
- Negativas asumidas: cada alta válida hace lecturas/escrituras adicionales en
  PostgreSQL; las tablas requieren limpieza y sus índices mantenimiento; el uso
  de `inet` exige normalizar/validar la IP obtenida del proxy.
- Riesgo residual: una avalancha desde muchas IPs distintas sigue consumiendo
  base de datos; el límite por IP depende de que `trust proxy` esté bien
  configurado (no confiar en `X-Forwarded-For` arbitrario). El bloqueo por
  correo literal puede evitarse variando mayúsculas, pero entonces actúa el
  límite por IP.
- Cuándo se revisa: si se añade Redis o un gateway con rate limiting, si el
  volumen de intentos hace costosa la tabla o si MOD-002/MOD-003 necesitan
  compartir el mecanismo.
