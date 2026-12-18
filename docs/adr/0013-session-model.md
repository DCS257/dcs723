# ADR 0013: Sesión persistente en servidor sin caducidad y cookie persistente

- **Estado:** Propuesto — pendiente de Puerta 3a (2026-12-18)
- **Fecha:** 2026-12-18
- **Contexto:** `SPEC-002` (REQ-008, REQ-016, REQ-019; CA-1, CA-8, CA-9, CA-10;
  OQ-2 resuelta por el propietario), `MOD-002`; RT-6; decisiones P-2 (sesión sin
  caducidad, sin «recordarme») y P-3 (logout que invalida la sesión actual) y
  desviación aceptada D-3 de `docs/requirements/MOD-002-login.md`. La constitución
  §4.2 prohíbe estado en memoria compartida y exige escalabilidad horizontal;
  §8 exige no exponer secretos.

## Decisión

La sesión es **opaca, aleatoria y persistida en servidor** en la tabla `sessions`
(ADR 0014), sin caducidad por tiempo (ni absoluta ni por inactividad):

- Identificador de sesión: 32 bytes aleatorios de `node:crypto`
  (`randomBytes(32).toString("base64url")`, 43 caracteres). Se envía al navegador
  en la cookie `dcs_session` y se persiste únicamente su hash SHA-256
  (`token_hash`); nunca se guarda ni se registra el valor en claro.
- Cookie persistente (no de sesión de navegador, decisión OQ-2):
  `dcs_session=<id>; Path=/; Max-Age=34560000; Expires=<ahora + 400 días>;
  Secure; HttpOnly; SameSite=Lax`. `Max-Age=34560000` (400 días) es el máximo
  que admiten los navegadores según RFC 6265bis; se fija como constante del
  módulo, no como configuración de negocio. `Secure` es obligatorio fuera de
  `test` (en `local` puede desactivarse solo para desarrollo y las pruebas
  comprueban que fuera de `local`/`test` el arranque rechaza `COOKIE_SECURE=false`).
- La cookie no se refresca en cada petición: se emite en la creación de sesión
  (pre-autenticación) y en el login satisfactorio (regeneración).
- La sesión no tiene `expires_at` ni contador de inactividad. Permanece válida
  hasta que el usuario hace logout, que **borra la fila** en servidor y limpia
  la cookie con `Max-Age=0`. Logout invalida solo esa sesión; las demás sesiones
  del mismo usuario (otros dispositivos) no se tocan (P-3, CA-9).
- Las sesiones pueden ser **anónimas** (pre-autenticación, `user_id NULL`) o
  **autenticadas** (`user_id NOT NULL` y `authenticated_at NOT NULL`). Solo las
  autenticadas conceden acceso. Tras un login satisfactorio se borra la fila
  anónima y se crea una fila autenticada con identificador nuevo (regeneración,
  P-8, CA-10): el identificador previo no existe ya y nunca es aceptado como
  sesión autenticada.
- Cada petición autenticada verifica, en servidor: que `token_hash` corresponde
  a una fila autenticada y que la cuenta referenciada sigue en estado `activo`
  (RT-7). Si la comprobación falla, no se concede acceso y no se renueva la
  cookie.
- Las sesiones anónimas (sin usuario) no son sesiones de usuario: se purgan de
  forma oportunista si tienen más de 24 h, para que la tabla no crezca sin
  acotar. Las sesiones autenticadas no se purgan por tiempo (D-3).

## Alternativas consideradas

| Opción | Por qué no |
|---|---|
| Token JWT o cookie firmada sin estado en servidor | No permite invalidar la sesión en servidor al hacer logout (REQ-019, CA-9) ni la regeneración con sesión previa inválida sin lista de revocación; la lista de revocación termina siendo estado en servidor con más complejidad |
| Sesión en memoria del proceso | Viola la constitución §4.2 (sin estado en memoria compartida; escalabilidad horizontal) y se pierde al reiniciar |
| Guardar el identificador de sesión en claro en la tabla | Un volcado de la base de datos permitiría reutilizar sesiones activas; el hash SHA-256 de un secreto de 256 bits basta para verificarlo y reduce el impacto (mismo criterio que el token de confirmación de MOD-001) |
| Asignar a la cookie una expiración corta y renovarla | Contradice P-2 y D-3 (sesión sin caducidad por tiempo) |
| One-time session id sin fila en servidor (cookie cifrada) | No se puede invalidar de forma inmediata y fiable en logout; el logout podría ser ignorado por el cliente |

## Consecuencias

- Positivas: logout y regeneración son atómicos y verificables en servidor;
  funciona con varias réplicas; el identificador no se almacena en claro; la
  semántica de D-3 (sin caducidad) es explícita en el esquema (no hay
  `expires_at`).
- Negativas asumidas: cada petición autenticada hace una consulta a PostgreSQL
  para resolver la sesión y el estado de la cuenta; la tabla `sessions` crece con
  cada login (una fila activa por sesión hasta el logout) y las sesiones
  anónimas requieren limpieza.
- Riesgo residual:
  - **D-3 aceptada por dcs (2026-12-18):** una sesión secuestrada (p. ej. por
    robo de la cookie en el equipo del usuario) permanece válida
    indefinidamente hasta el logout; se mitiga con `Secure`/`HttpOnly`/
    `SameSite=Lax`, HTTPS con HSTS (RT-2), revalidación del estado `activo` de la
    cuenta y el logout en servidor.
  - Los navegadores pueden descartar la cookie persistente a los 400 días
    (límite del navegador): la sesión seguiría válida en servidor pero el
    usuario tendría que iniciar sesión de nuevo. No es una caducidad de sesión
    impuesta por el servidor.
  - Una sesión de una cuenta que dejara de estar `activo` en el futuro se
    rechaza al revalidar el estado; en v1 MOD-001 solo permite `pending→active`.
- Cuándo se revisa: si se introduce caducidad de sesión, «cerrar sesión en todos
  los dispositivos», un almacén de sesiones distinto o una revisión de la
  constitución §4.2.
