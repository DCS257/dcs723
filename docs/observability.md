# Observabilidad y logging

> Documento de arquitectura de la capa de observabilidad del proyecto
> **dcs723**. Describe el diseño, el contrato de los logs y las
> decisiones pendientes. La configuración operativa está en el `README`.

## 1. Propósito

La observabilidad permite diagnosticar qué ocurre en el sistema sin reproducir
los fallos. La capa de logging es un componente arquitectónico transversal:
define cómo se correlacionan las peticiones, qué información se registra, dónde
se envía y qué datos nunca deben salir.

## 2. Principios

1. **Estructurado primero:** cada entrada es un objeto con campos estables, no
   texto libre.
2. **Correlación por petición:** toda entrada de una petición comparte el mismo
   `requestId`.
3. **Seguridad por defecto:** los secretos se redactan antes de llegar a
   cualquier transporte.
4. **Fail-open:** un fallo del transporte externo nunca bloquea ni tumba la API.
5. **Separación de responsabilidades:** el logger no conoce reglas de negocio y
   las capas de negocio no conocen los transportes.
6. **Configuración, no código:** niveles, destinos y retención se controlan por
   variables de entorno validadas al arranque.

## 3. Arquitectura

```
Petición HTTP
  └─ requestLogger
       ├─ valida/hereda X-Request-Id o genera un UUID
       ├─ req.id = requestId
       ├─ req.log = logger.child({ requestId })
       └─ al terminar: log "request completed" (info o debug para /health)

Módulos (rutas, middlewares, servicios)
  └─ req.log / logger
       └─ formatos: timestamp + errors + redacción
            ├─ Console  (siempre)
            ├─ DailyRotateFile (si LOG_TO_FILE)
            └─ GraylogTransport GELF HTTP (si GRAYLOG_ENABLED)

errorHandler
  ├─ 4xx → warn
  ├─ 5xx → error
  └─ respuesta HTTP sin trazas internas

SIGTERM / SIGINT
  └─ server.close → logger.end → timeout de cierre forzado (10 s)
```

## 4. Componentes

| Componente | Ruta | Responsabilidad |
| --- | --- | --- |
| Puerto de logging | `apps/api/src/application/ports/logger.ts` | Interfaz que usan las capas internas, sin depender de Winston. |
| Logger | `apps/api/src/infrastructure/logging/logger.ts` | Crear Winston, formatos, transportes, redacción, rotación y adaptador al puerto. |
| Transporte Graylog | `apps/api/src/infrastructure/logging/transports/graylog.ts` | Convertir a GELF 1.1, comprimir y enviar por HTTP. |
| Correlación | `apps/api/src/interfaces/http/express/middlewares/request-logger.ts` | Generar/heredar `requestId`, exponer `X-Request-Id` y registrar la petición. |
| Errores | `apps/api/src/interfaces/http/express/middlewares/error-handler.ts` | Registrar según severidad y ocultar detalles internos. |
| Configuración | `apps/api/src/composition/env.ts` | Validar `LOG_*` y `GRAYLOG_*` al arranque. |
| Ensamblado | `apps/api/src/composition/container.ts` | Crear el logger y entregar las dependencias a la aplicación. |
| Ciclo de vida | `apps/api/src/index.ts` | Flush de logs durante el apagado ordenado. |

## 5. Contrato de campos

Campos estables que consumen los recolectores (Graylog, Loki, etc.):

| Campo | Tipo | Cuándo | Descripción |
| --- | --- | --- | --- |
| `level` | string | Siempre | Nivel de Winston. |
| `message` | string | Siempre | Mensaje corto y estable. |
| `timestamp` | ISO-8601 | Siempre | Marca temporal. |
| `service` | string | Siempre | `LOG_SERVICE_NAME`. |
| `requestId` | string | Peticiones HTTP | Correlación de la petición. |
| `method` | string | Fin de petición | Verbo HTTP. |
| `url` | string | Fin de petición | Ruta solicitada. |
| `status` | number | Fin de petición | Código de respuesta. |
| `durationMs` | number | Fin de petición | Duración en milisegundos. |
| `err` | object | Errores | `name`, `message`, `stack`, `code`, `details` según el caso. |

Reglas:

- Los mensajes son estables y en minúsculas; los datos variables van en campos.
- No se registran cuerpos completos de petición o respuesta salvo necesidad
  justificada y con redacción.
- `/api/v1/health` se registra en `debug` para no inundar los logs.

### 5.1 Eventos de autenticación (MOD-002)

Decisión ADR 0017 y `SPEC-002` (REQ-020, CA-12). Se emiten con el puerto
`Logger` existente, sin tabla de auditoría ni alertas en tiempo real (D-2).

| Evento (`message`) | Nivel | Campos adicionales |
| --- | --- | --- |
| `auth_login_succeeded` | `info` | `userId`, `ipAddress`, `requestId` |
| `auth_login_failed` | `warn` | `reason` (`INVALID_CREDENTIALS`, `ACCOUNT_NOT_ACTIVE`, `CAPTCHA_INVALID`, `MISSING_FIELDS`), `ipAddress`, `requestId`, `userId` si la cuenta existe |
| `auth_rate_limit_exceeded` | `warn` | `dimension` (`ip`, `email`, `both`), `retryAfterSeconds`, `ipAddress`, `requestId` |
| `auth_logout_succeeded` | `info` | `userId`, `requestId` |
| `auth_csrf_rejected` | `warn` | `ipAddress`, `requestId`, `userId` si existe sesión |

Reglas específicas:

- Nunca se registran contraseña, hash de contraseña, identificador de sesión,
  token CSRF, token de CAPTCHA, cookie ni el cuerpo completo de la petición.
- No se registra la dirección de correo completa: se usa `userId` cuando existe
  y, si no existe, la IP. El correo literal solo se persiste en
  `login_attempts` para el rate limit (ADR 0015).
- `reason` es un código interno acotado y nunca se devuelve al cliente; todos
  los fallos de autenticación responden el mismo `401 LOGIN_FAILED` (ADR 0018).
- Las alertas en tiempo real quedan fuera de v1 (D-2 aceptada por dcs,
  2026-12-18); los eventos quedan disponibles para consulta en Graylog/archivo.

## 6. Niveles por entorno

| Entorno | Nivel por defecto | Destinos |
| --- | --- | --- |
| Desarrollo | `debug` recomendado | Consola legible. |
| Test | `silent` | Ninguno; el logger queda silenciado. |
| Staging | `info` | Consola + Graylog. |
| Producción | `info` | stdout y/o Graylog; archivo solo si la infraestructura lo justifica. |

## 7. Redacción de secretos

Antes de escribir en cualquier transporte se redactan, de forma recursiva, las
claves sensibles:

`authorization`, `cookie`, `set-cookie`, `password`, `token`, `secret`, `jwt`.

- La comparación es insensible a mayúsculas.
- Las referencias circulares se sustituyen por `[Circular]`.
- La redacción se aplica también a los errores y a los objetos anidados.

No deben añadirse datos personales a los logs sin una base legal y una política
de retención definidas.

## 8. Transportes

| Transporte | Activación | Notas |
| --- | --- | --- |
| Consola | Siempre | JSON en producción; formato legible en desarrollo. |
| Archivo rotativo | `LOG_TO_FILE=true` | Diario, retención configurable y compresión opcional. |
| Graylog GELF HTTP | `GRAYLOG_ENABLED=true` | Gzip, timeout y límite de envíos pendientes. |

El transporte de Graylog es fail-open: los fallos se escriben en `stderr` y no
interrumpen la petición. En despliegues con varias réplicas se recomienda
stdout/Graylog frente a un archivo compartido.

## 9. Ciclo de vida

- El logger se crea al importar la configuración y falla rápido si el entorno es
  inválido.
- En `SIGTERM`/`SIGINT` se deja de aceptar tráfico, se cierra el servidor y se
  hace `logger.end()`.
- Si el flush no termina en 10 segundos, el proceso finaliza con código 1.

## 10. Pruebas

Cubiertas actualmente:

- Formato del nombre de archivo diario.
- Conversión de entradas Winston a GELF 1.1.
- Transporte Graylog: envío correcto, respuesta HTTP errónea y descarte por
  saturación.
- Configuración del logger con archivo y Graylog activos.
- Correlación de `requestId` y cabecera `X-Request-Id`.
- Registro de errores 4xx/5xx sin filtrar detalles internos.

## 11. Decisiones pendientes

1. **Contexto de correlación global:** usar `AsyncLocalStorage` para que
   servicios y repositorios accedan al `requestId` sin recibirlo por parámetro.
2. **Métricas:** endpoint `/metrics` con `prom-client` (latencia, errores por
   ruta, estado de la base de datos).
3. **Trazas:** OpenTelemetry para operaciones críticas.
4. **Contador de descartes:** exponer los logs descartados por Graylog en vez de
   solo incrementar una variable interna.
5. **Correlación desde el frontend:** enviar `X-Request-Id` en las llamadas a la
   API.
6. **Política de PII y retención:** revisar `url` y `details` con requisitos
   legales.
7. **Logs de auditoría:** definir eventos de negocio que deban conservarse
   separados de los logs técnicos. Los eventos de autenticación de MOD-002 ya
   están definidos como logs estructurados (§5.1, ADR 0017); una tabla de
   auditoría con retención propia sigue pendiente.

## 12. Referencias

- `docs/constitution.md` §11.
- `docs/adr/0002-logging-strategy.md`.
- `README.md` §Logging.
