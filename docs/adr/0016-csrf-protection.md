# ADR 0016: Protección CSRF con token de sincronización ligado a la sesión

- **Estado:** Propuesto — pendiente de Puerta 3a (2026-12-18)
- **Fecha:** 2026-12-18
- **Contexto:** `SPEC-002` (REQ-016, REQ-021; CA-1, CA-10, CA-11), `MOD-002`;
  decisión P-8 del propietario (dcs, 2026-12-18): cookie `SameSite` y token CSRF
  en el login y en las operaciones autenticadas que cambien estado. ADR 0013
  (sesión) y ADR 0014 (persistencia).

## Decisión

Se usa **token de sincronización (synchronizer token) ligado a la sesión en
servidor**, complementado con `SameSite=Lax` en la cookie de sesión:

- Cada fila de `sessions` tiene un `csrf_token` aleatorio de 32 bytes
  (`base64url`), generado con `node:crypto`. La cookie de sesión
  (`HttpOnly`, `SameSite=Lax`, `Secure`) y el token CSRF son dos barreras
  independientes: el navegador no envía la cookie en peticiones de otro sitio
  (SameSite) y una petición del mismo sitio sin el header `X-CSRF-Token`
  correcto se rechaza en servidor.
- `GET /api/v1/auth/session` devuelve `{ authenticated, csrfToken }` y crea, si
  no existe una sesión válida, una **sesión anónima** (pre-autenticación) con su
  cookie `dcs_session` y su `csrf_token`. Es el único punto que expone el token
  CSRF actual; el frontend lo guarda en memoria y lo envía en la cabecera
  `X-CSRF-Token` en `POST /api/v1/auth/login`, `POST /api/v1/auth/logout` y en
  toda operación autenticada que cambie estado (middleware reutilizable para
  MOD-004 a MOD-008).
- **Login:** el caso de uso exige que el par cookie de sesión anónima +
  `X-CSRF-Token` coincida con una fila `sessions` de la base de datos. Tras
  autenticar, la fila anónima se borra y se crea una fila autenticada nueva con
  **identificador de sesión y token CSRF regenerados**; la respuesta `200`
  devuelve el nuevo `csrfToken`. El identificador previo no se acepta como sesión
  autenticada (CA-10).
- **Operaciones autenticadas que cambian estado** (métodos no seguros: `POST`,
  `PUT`, `PATCH`, `DELETE`): el middleware de sesión valida la sesión y el de
  CSRF compara el header `X-CSRF-Token` con el `csrf_token` de la sesión con
  comparación en tiempo constante (`crypto.timingSafeEqual`); si falta o no
  coincide, responde `403 CSRF_INVALID` sin ejecutar la operación.
- **Logout:** si hay una sesión autenticada válida, exige token CSRF válido
  antes de borrar la sesión y limpiar la cookie; si no hay sesión válida,
  responde `204` de forma idempotente y limpia la cookie (no hay estado que
  proteger).
- Un rechazo CSRF (`403`) no cuenta como intento fallido de login a efectos de
  rate limit (ADR 0015).
- El token CSRF **no** se persiste hasheado: se guarda en claro en la fila de la
  sesión (ADR 0014) porque no autentica por sí solo (requiere la cookie de sesión
  `HttpOnly`) y así `GET /api/v1/auth/session` puede devolver el mismo token sin
  rotarlo en cada lectura; rotarlo en cada `GET` rompería pestañas concurrentes y
  recargas.
- `SameSite=Lax`: mitiga CSRF en `POST` entre sitios y mantiene la navegación
  normal por enlace (p. ej. llegar desde el correo de confirmación de MOD-001 o
  desde un marcador). No se usa `Strict` porque una navegación entrante perdería
  la cookie en la primera petición.

## Alternativas consideradas

| Opción | Por qué no |
|---|---|
| Doble cookie (token en cookie no `HttpOnly` + header o campo) | No queda ligada a la sesión en servidor; cualquier script del mismo origen que pueda fijar cookies (subdominio) podría inyectar un par válido; exige validación adicional de origen |
| Comprobar solo `Origin`/`Referer` | Depende de cabeceras que proxies o clientes pueden omitir; no cumple «token CSRF» pedido por P-8 |
| `SameSite=Strict` solo, sin token | Un enlace externo o desde el correo dejaría de enviar la cookie en la primera navegación; y P-8 exige token además de SameSite |
| Token CSRF almacenado en hash y rotado en cada lectura | Rompe pestañas concurrentes y la recarga del formulario; no aporta protección adicional frente a la cookie de sesión `HttpOnly` |
| Token CSRF por formulario/firma HMAC con la sesión | Más complejo sin beneficio en v1; el sincronizador por sesión es estándar y directo |
| Rotar el token CSRF en cada petición autenticada | Obliga a coordinar respuestas concurrentes y a reescribir la sesión en cada petición; fuera de alcance de P-8 |

## Consecuencias

- Positivas: protección CSRF explícita en login y en operaciones autenticadas;
  el token no es utilizable sin la cookie `HttpOnly`; la regeneración de login
  cubre también el CSRF; una única interpretación en servidor fácil de probar.
- Negativas asumidas: las operaciones que cambian estado requieren una
  petición previa (`GET /api/v1/auth/session`) para obtener cookie anónima y
  token; el frontend debe renovar el token tras el login y ante un `403
  CSRF_INVALID`; `X-CSRF-Token` viaja en cada mutación (siempre por HTTPS).
- Riesgo residual: `SameSite=Lax` no protege en navegadores muy antiguos o
  frente a subdominios comprometidos; la defensa principal es el token de
  sincronización. Un XSS en el propio origen puede leer el token y hacer
  peticiones: se mitiga con CSP y las prácticas de la cuenta (fuera del alcance
  de CSRF).
- Cuándo se revisa: si se adopta un patrón double-submit o tokens por
  operación, si se añaden subdominios que compartan sesión o si un módulo
  privado necesita un esquema CSRF distinto.
