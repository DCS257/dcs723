# ADR 0017: Registro estructurado de eventos de autenticación en los logs

- **Estado:** Propuesto — pendiente de Puerta 3a (2026-12-18)
- **Fecha:** 2026-12-18
- **Contexto:** `SPEC-002` (REQ-020; CA-12), `MOD-002`; decisión P-7 del
  propietario (dcs, 2026-12-18): registro estructurado de intentos de
  autenticación (exitosos y fallidos, motivo del fallo sin datos sensibles,
  `requestId`, IP y usuario cuando exista) y de disparos del rate limit; las
  alertas en tiempo real quedan fuera de v1 (desviación D-2). OWASP Top
  10:2025 **A09 Security Logging and Alerting Failures**; constitución §11 y
  ADR 0002; `docs/observability.md`.

## Decisión

Los eventos de autenticación se emiten como **logs estructurados a través del
puerto `Logger` existente** (ADR 0002), sin tabla de auditoría nueva ni alertas
en tiempo real:

- Eventos y nivel:
  - `auth_login_succeeded` — `info`; campos `userId`, `ipAddress`, `requestId`.
  - `auth_login_failed` — `warn`; campos `reason`, `ipAddress`, `requestId` y
    `userId` si la cuenta existe (también si está `pending`).
  - `auth_rate_limit_exceeded` — `warn`; campos `dimension` (`ip` | `email` |
    `both`), `retryAfterSeconds`, `ipAddress`, `requestId`. No se registra el
    correo completo.
  - `auth_logout_succeeded` — `info`; `userId`, `requestId`.
  - `auth_csrf_rejected` — `warn`; `requestId`, `userId` si existe sesión,
    `ipAddress`.
- `reason` de fallo es un código interno y estable:
  `INVALID_CREDENTIALS`, `ACCOUNT_NOT_ACTIVE`, `CAPTCHA_INVALID`,
  `MISSING_FIELDS`. El motivo nunca se expone en la respuesta HTTP (todos
  producen el mismo `401 LOGIN_FAILED`, ADR 0018).
- **Nunca** se registran contraseña, hash de contraseña, identificador de
  sesión, token CSRF, token de CAPTCHA, cuerpo completo de la petición ni la
  cookie. No se registra la dirección de correo completa en los eventos (se
  minimiza el dato personal): se usa `userId` cuando existe y, si no existe, la
  IP. El correo literal solo vive en `login_attempts` para el rate limit
  (ADR 0015).
- El registro es best-effort a través del logger de la aplicación: un fallo del
  transporte (Graylog) no interrumpe la autenticación (ADR 0002, fail-open). La
  emisión se hace en la capa de aplicación a través del puerto, no en los
  adaptadores de Express.
- `docs/observability.md` se amplía con los campos y eventos de autenticación
  de MOD-002.

## Alternativas consideradas

| Opción | Por qué no |
|---|---|
| Tabla de auditoría de autenticación en PostgreSQL | Requiere retención, permisos y posible base legal de PII; P-7 pide registro estructurado (logs) y D-2 deja las alertas fuera de v1; el proyecto ya centraliza logs en Graylog/archivo |
| Alertas en tiempo real (p. ej. aviso por umbral) | Desviación D-2 aceptada por dcs (2026-12-18): fuera de v1 |
| Registrar eventos solo con el logger de acceso HTTP | No incluye `userId`, motivo de fallo ni el disparo del límite; las líneas de acceso no permiten auditar la autenticación |
| Incluir el correo completo en los logs | Aumenta la exposición de PII sin necesidad; `userId` y la IP cubren la trazabilidad pedida |
| No registrar eventos | Incumple REQ-020 y OWASP A09 |

## Consecuencias

- Positivas: trazabilidad de intentos exitosos, fallidos y disparos del límite
  con `requestId` correlacionable; sin dependencia nueva ni esquema nuevo;
  redacción centralizada ya existente (ADR 0002) como segunda barrera.
- Negativas asumidas: los logs no son una fuente de auditoría transaccional
  (pueden perderse si el transporte falla o rotarse); la retención depende de la
  configuración de logs; no hay alertas automáticas.
- Riesgo residual:
  - **D-2 aceptada por dcs (2026-12-18):** fuerza bruta o credential stuffing
    quedan registrados, pero no generan alertas en tiempo real; la detección es
    a posteriori.
  - Un fallo de transporte o una purga de logs puede dejar eventos sin
    conservar; se mitiga con los transportes existentes (archivo/Graylog) y su
    retención operativa.
  - El motivo interno del fallo (`reason`) queda en los logs con acceso
    restringido; si el acceso a logs se ve comprometido, revela si una cuenta
    estaba `pending`, no credenciales.
- Cuándo se revisa: si se añaden alertas en tiempo real, si se exige auditoría
  legal con retención propia (tabla dedicada) o si se amplían los datos
  registrados.
