# Diseño funcional: MOD-002 — Módulo de Login

- **Módulo:** MOD-002
- **Especificación:** `SPEC-002` (aprobada, Puerta 2, 2026-12-18)
- **Arquitectura:** `docs/architecture/MOD-002-login.md`
- **Contrato:** `packages/contracts/openapi.yaml` (0.4.0)
- **Plan:** `docs/plan/SPEC-002.md`
- **Estado:** Propuesto — pendiente de Puerta 3a
- **Aprobado por:** pendiente · **Fecha:** pendiente (Puerta 3a)
- **Puerta 3b (UX/UI):** pendiente; los prototipos de Login se revisarán y
  aprobarán tras este documento. Este documento no fija apariencia; referencia
  `docs/design/prototypes/system.md` v1.2 solo como catálogo de componentes y
  tokens existentes.

> Fuentes: `specs/SPEC-002-login.md`, `docs/requirements/MOD-002-login.md`,
> `docs/requirements/reglas-transversales.md` (RT-1 a RT-9),
> `docs/requirements/glosario.md`, `docs/architecture/MOD-002-login.md`,
> `packages/contracts/openapi.yaml` (0.4.0), `docs/plan/SPEC-002.md`,
> `docs/design/MOD-001-registration.md` y `docs/design/prototypes/system.md`.
> Objetivo de accesibilidad: **WCAG 2.1 AA** (`docs/constitution.md` §13).
>
> Decisiones del propietario incorporadas (dcs, 2026-12-18): **P-1** mensaje
> genérico único (RB-3); **P-2** sesión sin caducidad (D-3), sin «recordarme»;
> **P-3** logout de la sesión actual, sin cierre global; **P-4/OQ-1** máximo 5
> intentos fallidos cada 15 minutos por IP y por correo, dimensiones
> independientes, solo fallos, sin reinicio anticipado ni bloqueo permanente, con
> error genérico; **P-5/RT-9** correo literal; **P-6** enlace siempre visible a
> `/forgot-password`; **P-7/D-2** registro estructurado sin alertas en tiempo
> real (sin interfaz); **P-8** CSRF y regeneración del identificador de sesión;
> **OQ-2** cookie persistente (no de sesión de navegador); **RT-8** idiomas
> español e inglés. Rutas frontend fijadas en la arquitectura §2.3: `/login` y
> `/forgot-password` (reservada a MOD-003). Decisión del propietario (dcs,
> 2026-12-18) sobre **H-1**: el destino tras el login y de «Continuar a la
> plataforma» es la raíz del proyecto (`/`), una página en blanco con un botón de
> logout como contenido provisional hasta los módulos privados (P-04).

## Pantallas

| Pantalla | Actor | Criterios que sirve | Datos que necesita |
|---|---|---|---|
| **P-01 · Inicio de sesión** (formulario, ruta `/login`) | Visitante; usuario con cuenta `activo`; usuario con cuenta `pendiente` (recibe el mismo error genérico) | CA-1, CA-2, CA-3, CA-4, CA-5, CA-6, CA-7, CA-8 (ausencia de «recordarme»), CA-13, CA-14, CA-19 (REQ-001 a REQ-011, REQ-014, REQ-015; RB-1 a RB-3, RB-5, RB-7; US-001 a US-006) | Campos `email` (texto, sin normalizar), `password`, `captchaToken`; token CSRF de `GET /api/v1/auth/session`; clave pública del widget reCAPTCHA (`VITE_RECAPTCHA_SITE_KEY`); resultado de `POST /api/v1/auth/login` (`200 {status, csrfToken}` o error del contrato); ruta `/forgot-password` (constante compartida) |
| **P-01b · Estado autenticado de la página de Login** (mismo `/login` cuando ya hay sesión) | Usuario con sesión válida de cuenta `activo` | CA-1, CA-8, CA-18 (parte observable: sesión válida); CA-19 no aplica | Resultado de `GET /api/v1/auth/session` (`authenticated: true`); datos de sesión no sensibles (`authenticated`, `csrfToken`); destino `/` (raíz, constante compartida de la aplicación) |
| **P-02 · Cierre de sesión** (acción y control «Cerrar sesión»; se ofrece en P-04 y en P-01b; su alojamiento en la zona privada definitiva pertenece a MOD-004 a MOD-008) | Usuario autenticado con sesión activa | CA-9, CA-11 (CSRF), CA-18; REQ-019; US-007 | Token CSRF vigente de la sesión (`X-CSRF-Token`); resultado de `POST /api/v1/auth/logout` (`204` o `403 CSRF_INVALID` / error) |
| **P-03 · Enlace a recuperación de contraseña** (destino `/forgot-password`, no es pantalla de MOD-002) | Visitante | CA-13 (REQ-010; P-6; US-005) | Enlace visible siempre en P-01 y P-01b con destino `/forgot-password`; no se carga ni se implementa lógica ni pantalla en MOD-002 |
| **P-04 · Página raíz autenticada** (ruta `/`, provisional hasta los módulos privados; contenido en blanco con solo el botón «Cerrar sesión») | Usuario autenticado con sesión activa de cuenta `activo` | CA-1 (destino tras login), CA-9, CA-11 (CSRF), CA-14, CA-18 (parte observable: requiere sesión válida); US-007 | Estado de sesión y token CSRF de `GET /api/v1/auth/session` (`authenticated: true`, `csrfToken`); resultado de `POST /api/v1/auth/logout`; rutas `/login` y `/` (constantes compartidas); textos `logout-*` y `login-logged-out` en es/en |

Notas de inventario:

- **Fuera del alcance de MOD-002:** la pantalla de recuperación de contraseña
  de MOD-003 en `/forgot-password` (solo se enlaza); registro y confirmación de
  correo (MOD-001); los módulos privados (MOD-004 a MOD-008) y su layout; la
  administración; el segundo factor (D-1 de la ficha, MFA); las alertas en
  tiempo real (D-2, sin interfaz); el cierre de sesión en todos los dispositivos
  (P-3: no se crea control); la opción «recordarme» (P-2: no existe control ni
  texto equivalente); la caducidad por tiempo (D-3: no hay cuenta atrás ni aviso
  de expiración); el contenido funcional de los módulos privados (MOD-004 a
  MOD-008), que sustituirá provisionalmente al contenido en blanco de P-04.
- **Sin listados ni estado vacío de pantalla:** el módulo no muestra listados. El
  «vacío» aplica a los campos sin rellenar y a la falta de token CAPTCHA, que
  producen el mismo mensaje genérico (CA-19, CA-6).
- **Idioma de la interfaz:** el patrón y control de idioma global de la
  aplicación (reutilizado de MOD-001, no propiedad de este módulo) selecciona
  `es` o `en`; todos los literales, mensajes y el atributo `lang` del documento
  cambian con él (CA-14, RT-8). MOD-002 no añade una opción de idioma dentro del
  formulario.
- **POST-login (H-1, resuelto):** el destino de navegación tras el éxito del
  login y de «Continuar a la plataforma» es la raíz del proyecto (`/`), que
  muestra la página provisional P-04 (contenido en blanco y solo el botón
  «Cerrar sesión»). MOD-002 no dibuja ninguna pantalla privada; el contenido de
  los módulos privados pertenece a MOD-004 a MOD-008.
- **Página raíz autenticada (P-04):** es deliberadamente **en blanco**, sin
  encabezado, navegación ni textos de producto: solo el botón «Cerrar sesión» y,
  cuando exista un error de cierre de sesión, su alerta asociada. Es provisional
  hasta que los módulos privados sustituyan su contenido. Si alguien sin sesión
  válida abre `/`, se le redirige a `/login` (el acceso privado exige sesión
  activa, CA-18; RT-7).
- **Página de Login autenticada (P-01b):** el estado autenticado existe para que
  quien visita `/login` con sesión válida no vea un formulario de acceso; se
  cubre en el presupuesto de accesibilidad de la arquitectura §10 («sesión
  activa»).

## Estados por pantalla

### P-01 · Inicio de sesión (`/login`)

| Estado | Descripción |
|---|---|
| **Carga inicial (bootstrap de sesión/CSRF)** | Al abrir `/login` se consulta `GET /api/v1/auth/session` para obtener el token CSRF y el estado de sesión. El formulario se muestra con los campos vacíos, el CAPTCHA sin resolver y el botón «Iniciar sesión» deshabilitado; región viva `aria-live="polite"`/`role="status"` anuncia «Comprobando la sesión…». Al responder `authenticated: false` se guarda el `csrfToken` y se habilita el botón (estado inicial). |
| **Inicial** | Formulario vacío: correo electrónico, contraseña (oculta, con control único de mostrar/ocultar), bloque CAPTCHA v2 «No soy un robot» sin resolver, botón «Iniciar sesión» habilitado y enlace «¿Has olvidado tu contraseña?» → `/forgot-password` visible. Sin mensajes de error. No existe casilla ni texto «recordarme» (CA-8, P-2) ni aviso de caducidad de sesión (D-3). |
| **Validación en cliente** | No hay validación de formato ni mensajes por campo distintos. El formulario no aplica `trim`, `toLowerCase` ni normalización al correo (CA-5, RT-9) y conserva el valor tal cual se escribió. Pulsar «Iniciar sesión» con correo y/o contraseña vacíos o con el CAPTCHA sin resolver envía la petición (o la formula sin `captchaToken`) y el resultado es el mismo mensaje genérico de error (CA-19, CA-6; la API responde `401 LOGIN_FAILED`). No se muestran errores de campo ni resumen de errores de validación. |
| **Carga (envío)** | Tras enviar: botón deshabilitado con texto «Iniciando sesión…»; campos y CAPTCHA no editables o en solo lectura; estado anunciado en región viva `aria-live="polite"`/`role="status"`; se espera la respuesta del servidor (incluye verificación del CAPTCHA, límite de intentos y credenciales). |
| **Error genérico — credenciales incorrectas, correo inexistente, cuenta `pendiente`, CAPTCHA no superado, campos ausentes o inválidos** | Respuesta `401 LOGIN_FAILED` (`details: []`): alerta general con el **mismo mensaje único** `login-error-generic` (P-1, RB-3; CA-2, CA-3, CA-4, CA-6, CA-19), sin distinguir motivo, sin señalar campos concretos y sin asociarse al campo correo ni al de contraseña. El foco va a la alerta (`role="alert"`). Se conserva el correo tal cual; se vacía la contraseña; el widget CAPTCHA se reinicia para obtener un token nuevo. No se crea sesión ni cookie de sesión; el usuario no avanza. |
| **Error general — límite de intentos** | Respuesta `429 RATE_LIMIT_EXCEEDED` (cabecera `Retry-After`): alerta general con `login-error-rate-limit`, genérica, sin revelar existencia ni estado de la cuenta; no hay bloqueo permanente ni indicación de que la cuenta exista; pasada la ventana se puede reintentar (CA-7). Foco en la alerta; se vacía la contraseña; CAPTCHA reiniciado. |
| **CAPTCHA — sin resolver** | Widget visible sin marcar; el envío sigue permitido y, si no hay token, el servidor devuelve `401 LOGIN_FAILED` con el mensaje genérico (CA-6). |
| **CAPTCHA — superado en cliente** | El widget muestra la verificación superada; el envío sigue sometido a verificación obligatoria en servidor (CA-6). |
| **CAPTCHA — expirado / rechazado por servidor** | Tras un `401 LOGIN_FAILED` (o expiración local del widget) el widget se reinicia para obtener un token nuevo; el usuario ve el mensaje genérico, sin mensaje de CAPTCHA diferenciado (RB-3). |
| **CAPTCHA — no disponible en servidor** | Respuesta `503 CAPTCHA_UNAVAILABLE` (fail-closed): alerta general `login-error-captcha-unavailable`; no se consume intento; el correo se conserva, la contraseña se vacía y el widget se reinicia para reintentar. |
| **CAPTCHA — no carga en cliente** | Si el script/widget de reCAPTCHA no carga o falla: mensaje visible en la zona del CAPTCHA `login-captcha-load-error` con instrucción de recargar o reintentar más tarde; el envío no se bloquea pero sin token el resultado es el mensaje genérico. Estado de UI cubierto (sin código de API propio, igual que D-4 de MOD-001). |
| **CAPTCHA — alternativa accesible** | El widget v2 ofrece su alternativa de verificación (desafío de audio) y estado anunciado; el acceso es completable solo con teclado. |
| **Error general — CSRF / sesión de pre-autenticación inválida** | Respuesta `403 CSRF_INVALID`: el servicio de API reobtiene el token con `GET /api/v1/auth/session` y reintenta una vez; si vuelve a fallar, alerta general `login-error-session` («No se pudo completar el inicio de sesión. Recarga la página e inténtalo de nuevo.»), no revela detalles internos. El formulario conserva el correo; contraseña vacía; CAPTCHA reiniciado. |
| **Error general — red / 400 / 413 / 500** | Fallo de conexión: alerta general `login-error-network`. `400 BAD_REQUEST`, `413 PAYLOAD_TOO_LARGE` o `500 INTERNAL_ERROR`: alerta general `login-error-unexpected`; nunca se muestran trazas ni detalles internos. Foco en la alerta; el correo se conserva y la contraseña se vacía. |
| **Éxito** | Respuesta `200 {status:"authenticated", csrfToken}` con `Set-Cookie` regenerada: se actualiza el token CSRF en memoria y se navega a la raíz `/` (P-04, H-1). El formulario deja de mostrarse; no hay paso intermedio ni opción «recordarme». No se anuncia la contraseña ni el token. |
| **Sesión ya iniciada (P-01b)** | Si el bootstrap inicial devuelve `authenticated: true`, la pantalla muestra el panel `login-authenticated-title` / `login-authenticated-body` con el botón/enlace «Continuar a la plataforma» (destino `/`) y el control «Cerrar sesión» (P-02). Sin formulario de acceso. El enlace a `/forgot-password` sigue visible (CA-13 «siempre»). |
| **Vacío** | No aplica como estado de pantalla. Campos vacíos y CAPTCHA sin token → mensaje genérico único (CA-19). |

### P-01b · Estado autenticado en `/login`

| Estado | Descripción |
|---|---|
| **Inicial** | Panel con encabezado `login-authenticated-title`, texto `login-authenticated-body`, enlace/botón «Continuar a la plataforma» (destino `/`), control «Cerrar sesión» (P-02) y enlace a `/forgot-password`. Foco en el encabezado (`role="status"`/región anunciada). |
| **Carga (cierre de sesión)** | Al pulsar «Cerrar sesión», botón deshabilitado con `logout-loading`; estado anunciado en región viva. |
| **Éxito** | Respuesta `204`: navegación a `/login` con el mensaje de estado `login-logged-out` («Sesión cerrada. Puedes iniciar sesión de nuevo.») y foco en el encabezado o en la alerta informativa `role="status"`. La cookie ya fue limpiada por el servidor; no se conserva estado de sesión en cliente. |
| **Error** | `403 CSRF_INVALID` o error de red/servidor: alerta general con `logout-error` («No se pudo cerrar la sesión. Inténtalo de nuevo.») y el control sigue disponible para reintentar; no se informa de la sesión como cerrada. |
| **Vacío** | No aplica. |

### P-02 · Cierre de sesión (acción y control; se ofrece en P-04 y P-01b)

| Estado | Descripción |
|---|---|
| **Inicial** | Control «Cerrar sesión» visible y accesible por teclado en P-04 (página raíz provisional) y en P-01b; en los módulos privados futuros se ubicará en su cabecera. No existe «cerrar sesión en todos los dispositivos» (P-3) ni se muestra información de otros dispositivos. |
| **Carga** | Tras pulsarlo: control deshabilitado con texto «Cerrando sesión…»; región viva `aria-live="polite"`/`role="status"`. Se envía `POST /api/v1/auth/logout` con la cookie de sesión y `X-CSRF-Token`. |
| **Error** | Fallo de red o `500`: alerta general `logout-error` con opción de reintentar; la sesión no se da por cerrada. `403 CSRF_INVALID`: el servicio reobtiene el CSRF con `GET /api/v1/auth/session` y reintenta una vez; si persiste, `logout-error`. |
| **Éxito** | `204`: el servidor invalidó la sesión actual y envió `Set-Cookie` con `Max-Age=0`. Se descarta el token CSRF en memoria y se navega a `/login` mostrando `login-logged-out`. |
| **Vacío** | No aplica. |

### P-03 · Enlace a recuperación de contraseña

| Estado | Descripción |
|---|---|
| **Único** | Enlace `login-forgot-link` visible siempre en P-01 (inicial, carga y error) y en P-01b, con destino `/forgot-password`, operable por teclado y con objetivo ≥ 44×44 px. Es una navegación simple; MOD-002 no implementa la ruta ni su lógica (CA-13, P-6). |

### P-04 · Página raíz autenticada (`/`)

Página provisional hasta los módulos privados (decisión del propietario, dcs,
2026-12-18; H-1). Contenido **en blanco**: sin encabezado, navegación, textos de
producto ni datos; solo el botón «Cerrar sesión». Conserva el control global de
idioma de la aplicación si el contenedor de aplicación lo aporta, sin añadir
textos propios.

| Estado | Descripción |
|---|---|
| **Carga inicial (comprobación de sesión)** | Al abrir `/` se consulta `GET /api/v1/auth/session`. Mientras responde, la página está en blanco y no se añade copy nuevo ni controles; el botón «Cerrar sesión» aún no se muestra para evitar un control inoperante. Si `authenticated: true`, se muestra el botón (estado inicial). Si `authenticated: false`, se navega a `/login`. Si la comprobación falla por red o `500`, se navega a `/login` sin mostrar contenido adicional. |
| **Inicial** | Página en blanco con un único control interactivo: el botón `logout-button` («Cerrar sesión»), visible, enfocado al cargar la página si no hay otro elemento previo y accesible por teclado. Sin más contenido, enlaces ni listados (CA-9, P-3). No existe «cerrar sesión en todos los dispositivos». |
| **Carga (cierre de sesión)** | Al pulsar «Cerrar sesión»: botón deshabilitado con texto `logout-loading` («Cerrando sesión…»); región viva `aria-live="polite"`/`role="status"` anuncia el estado. Se envía `POST /api/v1/auth/logout` con la cookie de sesión y `X-CSRF-Token` (P-8). |
| **Error (cierre de sesión)** | Fallo de red, `500` u otro error no controlado: alerta general con `logout-error` («No se pudo cerrar la sesión. Inténtalo de nuevo.») en `role="alert"`, foco en la alerta; el botón vuelve a estar habilitado para reintentar. No se informa de la sesión como cerrada y no se añade otro contenido a la página. `403 CSRF_INVALID`: el servicio reobtiene el CSRF con `GET /api/v1/auth/session` y reintenta una vez; si persiste, `logout-error`. |
| **Éxito (cierre de sesión)** | `204`: el servidor invalidó la sesión actual y envió `Set-Cookie` con `Max-Age=0`. Se descarta el token CSRF en memoria y se navega a `/login`, que muestra el estado informativo `login-logged-out` («Sesión cerrada. Puedes iniciar sesión de nuevo.») en `role="status"` con foco en el encabezado o en el mensaje. |
| **Vacío** | Sí: el vacío es el contenido deliberado de la página (en blanco); el único elemento es el botón «Cerrar sesión» (y, si ocurre, la alerta `logout-error`). |

## Textos literales

Los textos se definen en español (`es`) e inglés (`en`) porque la interfaz del
módulo debe estar disponible en ambos idiomas (CA-14, REQ-011, RT-8). Los textos
que verifican un `CA` son literales y no copy provisional.

**Regla de traducción de errores:** la interfaz **no** muestra el texto libre
`error.message` del servidor. Traduce por `error.code` usando esta tabla; un
código no mapeado usa `login-error-unexpected`. El texto `login-error-generic` es
**idéntico** para todos los fallos de autenticación (P-1, RB-3): credenciales
incorrectas, correo inexistente, cuenta `pendiente`, CAPTCHA ausente/inválido/
expirado/usado y campos ausentes o inválidos.

| Clave | Español (es) | English (en) | Dónde aparece | Criterio que verifica |
|---|---|---|---|---|
| `login-title` | Iniciar sesión | Log in | P-01, encabezado; `document.title` | CA-1, CA-14 |
| `login-intro` | Accede con tu correo electrónico y tu contraseña. | Log in with your email address and password. | P-01, bajo el encabezado | CA-1, CA-14 |
| `login-email-label` | Correo electrónico | Email address | P-01, etiqueta del campo | CA-1, CA-5 |
| `login-email-hint` | Se usa tal cual lo escribes: sin espacios y distinguiendo mayúsculas y minúsculas. | Used exactly as typed: no spaces and case-sensitive. | P-01, ayuda del campo correo | CA-5 |
| `login-password-label` | Contraseña | Password | P-01, etiqueta del campo | CA-1 |
| `login-show-password` | Mostrar contraseña | Show password | P-01, control de mostrar/ocultar (estado no pulsado) | CA-1 (accesibilidad) |
| `login-hide-password` | Ocultar contraseña | Hide password | P-01, control de mostrar/ocultar (estado pulsado) | CA-1 (accesibilidad) |
| `login-captcha-label` | Verificación de seguridad | Security check | P-01, zona del CAPTCHA | CA-6 |
| `login-captcha-load-error` | No se pudo cargar el CAPTCHA. Recarga la página o inténtalo de nuevo más tarde. | The CAPTCHA could not be loaded. Reload the page or try again later. | P-01, zona del CAPTCHA si el widget no carga | CA-6 |
| `login-submit` | Iniciar sesión | Log in | P-01, botón de envío | CA-1 |
| `login-submit-loading` | Iniciando sesión… | Logging in… | P-01, botón durante la carga | CA-1 |
| `login-bootstrap-loading` | Comprobando la sesión… | Checking your session… | P-01, carga inicial | CA-1 |
| `login-forgot-link` | ¿Has olvidado tu contraseña? | Forgot your password? | P-01 y P-01b, enlace a `/forgot-password` (siempre visible) | CA-13, CA-14 |
| `login-error-generic` | No se pudo iniciar sesión. Comprueba tus datos e inténtalo de nuevo. | Could not log in. Check your details and try again. | P-01, alerta general única en `401 LOGIN_FAILED` (todos los motivos) | CA-2, CA-3, CA-4, CA-6, CA-19; P-1/RB-3 |
| `login-error-rate-limit` | Demasiados intentos. Inténtalo de nuevo más tarde. | Too many attempts. Please try again later. | P-01, alerta general en `429 RATE_LIMIT_EXCEEDED` | CA-7 |
| `login-error-captcha-unavailable` | No se pudo verificar el CAPTCHA. Inténtalo de nuevo. | The CAPTCHA could not be verified. Please try again. | P-01, alerta general en `503 CAPTCHA_UNAVAILABLE` | CA-6 |
| `login-error-session` | No se pudo completar el inicio de sesión. Recarga la página e inténtalo de nuevo. | Could not complete log in. Reload the page and try again. | P-01, alerta general tras reintento fallido de `403 CSRF_INVALID` | CA-1, CA-11 |
| `login-error-network` | No se pudo conectar con el servidor. Comprueba tu conexión e inténtalo de nuevo. | Could not connect to the server. Check your connection and try again. | P-01, alerta general ante fallo de red | CA-1 |
| `login-error-unexpected` | Ha ocurrido un error inesperado. Inténtalo de nuevo más tarde. | An unexpected error occurred. Please try again later. | P-01, alerta general en 400/413/500 y código no mapeado | CA-1 |
| `login-authenticated-title` | Ya has iniciado sesión | You are already logged in | P-01b, encabezado | CA-1, CA-8 |
| `login-authenticated-body` | Tu sesión está activa. Puedes continuar a la plataforma o cerrar la sesión. | Your session is active. You can continue to the platform or log out. | P-01b, texto | CA-1, CA-8 |
| `login-continue` | Continuar a la plataforma | Continue to the platform | P-01b, botón/enlace a la raíz `/` (P-04) | CA-1 |
| `login-logged-out` | Sesión cerrada. Puedes iniciar sesión de nuevo. | You have logged out. You can log in again. | P-01 tras éxito de logout desde P-04 o P-01b (estado informativo `role="status"`) | CA-9 |
| `logout-button` | Cerrar sesión | Log out | P-04 (único contenido) y P-01b, control | CA-9 |
| `logout-loading` | Cerrando sesión… | Logging out… | P-04 y P-01b, control durante la carga | CA-9 |
| `logout-error` | No se pudo cerrar la sesión. Inténtalo de nuevo. | Could not log out. Please try again. | P-04 y P-01b, alerta general | CA-9 |

### Mapeo de errores del contrato a textos

La UI elige el texto por `error.code`; nunca usa `message` como clave ni lo
muestra tal cual. Todos los motivos de `LOGIN_FAILED` comparten exactamente la
misma clave y el mismo literal.

| Nivel | Código | Condición | Clave de texto / comportamiento |
|---|---|---|---|
| General (`error.code`) | `LOGIN_FAILED` | `401`, `details: []`: credenciales incorrectas, correo inexistente, cuenta `pending`, CAPTCHA ausente/inválido/expirado/usado, campos ausentes/inválidos | `login-error-generic` en alerta general `role="alert"`, idéntico en todos los casos; no asociado a campo; foco en la alerta; contraseña vaciada; CAPTCHA reiniciado |
| General | `RATE_LIMIT_EXCEEDED` | `429` con `Retry-After` | `login-error-rate-limit` en alerta general; no se muestra si el correo existe; foco en la alerta; contraseña vaciada; CAPTCHA reiniciado |
| General | `CSRF_INVALID` | `403` en login | El servicio reintenta una vez tras reobtener CSRF (`GET /api/v1/auth/session`); si persiste, `login-error-session` en alerta general |
| General | `CAPTCHA_UNAVAILABLE` | `503` | `login-error-captcha-unavailable` en alerta general; no consume intento; correo conservado; contraseña vaciada; CAPTCHA reiniciado |
| General | `PAYLOAD_TOO_LARGE` | `413` | `login-error-unexpected` en alerta general (no se muestra detalle técnico) |
| General | `BAD_REQUEST` / `INTERNAL_ERROR` | `400` / `500` | `login-error-unexpected` en alerta general |
| Red | Fallo de conexión | Sin respuesta HTTP | `login-error-network` en alerta general |
| General | `CSRF_INVALID` | `403` en logout | El servicio reintenta una vez tras reobtener CSRF; si persiste, `logout-error` |
| General | `INTERNAL_ERROR` / red | Logout | `logout-error` |

## Accesibilidad

Objetivo: **WCAG 2.1 AA** (`docs/constitution.md` §13). Los pares concretos de
color y tokens se declaran en `docs/design/prototypes/system.md` (v1.2, aprobado
en Puerta 3b de MOD-001); este diseño no crea tokens ni elige dirección visual.

- **Foco:**
  - P-01: al cargar, el foco se sitúa en el encabezado de la pantalla o en el
    campo «Correo electrónico». Al recibir la alerta general (error genérico,
    429, 503, CSRF, red, 400/500), el foco se mueve al contenedor de la alerta;
    al volver a la carga, el foco va al botón «Iniciar sesión» deshabilitado o al
    primer campo editable. Tras el éxito, el foco no se pierde antes de navegar
    a la raíz `/` (P-04).
  - P-01b: al cargar, foco en el encabezado «Ya has iniciado sesión»; en error
    de logout, foco en la alerta.
  - P-04: al cargar con sesión válida, foco en el botón «Cerrar sesión» (único
    control de la página); en error de logout, foco en la alerta `logout-error`;
    tras el éxito, navegación a `/login` con foco en el encabezado o en el
    mensaje de estado `login-logged-out`.
  - P-02: tras el éxito, navegación a `/login` con foco en el encabezado o en el
    mensaje de estado `login-logged-out`.
  - Foco visible en todos los controles interactivos con contorno de foco del
    sistema (`--focus`), sin `outline: none` arbitrario; sin trampas de foco.
- **Etiquetas:**
  - Cada campo tiene `<label>` asociado explícitamente (`for`/`id`): correo,
    contraseña y control de mostrar/ocultar; el bloque CAPTCHA lleva
    etiqueta/leyenda (`login-captcha-label`).
  - La ayuda del correo (`login-email-hint`) se asocia con `aria-describedby`.
  - No hay mensajes de error por campo en el login (divergencia consciente con
    MOD-001, ADR 0018); la alerta general no sustituye la etiqueta de ningún
    campo y **no** se asocia al campo correo ni al campo contraseña (no debe
    sugerir qué dato falló).
  - El control de mostrar/ocultar la contraseña tiene nombre accesible que
    cambia entre «Mostrar contraseña» y «Ocultar contraseña», con
    `aria-pressed` para anunciar el estado; objetivo ≥ 44×44 px.
  - El error no se comunica solo por color: icono/indicador textual «!» + texto
    en la alerta.
- **Contraste (ratios objetivo WCAG AA; pares concretos en `system.md`):**
  - Texto normal: ≥ 4,5:1 sobre su fondo.
  - Texto grande (≥ 18,66 px negrita o ≥ 24 px normal): ≥ 3:1.
  - Componentes de interfaz, bordes de campos, controles, estados de foco e
    iconos informativos: ≥ 3:1.
  - Las alertas de error general usan texto y borde de error sobre fondo de
    error (par `--error` sobre `--error-bg` declarado en `system.md`, 5,75:1) y
    no dependen del color.
  - Los textos de ayuda, los enlaces y el botón deshabilitado usan los pares ya
    declarados en `system.md` v1.2 (ayuda 7,13:1; enlace sobre fondo 9,38:1;
    botón deshabilitado 7,13:1; foco 4,48:1/5,13:1). Si el prototipo de Login
    introduce un par no declarado, se levanta `F-n` en la Puerta 3b.
  - Tema oscuro, si el propietario lo definiera en 3b, no hereda pares del
    tema claro; debe declarar los suyos en `system.md`.
- **Teclado:**
  - Recorrido completo con `Tab`/`Shift+Tab` en P-01: correo → contraseña →
    mostrar/ocultar contraseña → CAPTCHA (casilla, desafío y alternativa de
    audio) → botón «Iniciar sesión» → enlace «¿Has olvidado tu contraseña?»;
    más el control global de idioma de la aplicación. Orden de tabulación
    coherente con el orden visual (sin `tabindex` positivo).
  - Activación con `Enter`/`Espacio` en botones, control de mostrar/ocultar,
    casilla del CAPTCHA y enlaces. El envío del formulario se activa con `Enter`
    en un campo o con el botón.
  - En P-01b y P-02: «Continuar a la plataforma», «Cerrar sesión» y el enlace a
    recuperación son alcanzables y activables por teclado. En P-04 el recorrido
    de tabulación se limita al botón «Cerrar sesión» (y al control global de
    idioma si lo aporta el contenedor de aplicación); no hay trampas de foco ni
    controles ocultos.
  - El widget de reCAPTCHA v2 permite completar el desafío sin ratón y ofrece su
    alternativa accesible (desafío de audio); si el widget es externo, el módulo
    no lo sustituye por un control no accesible.
  - Sin scroll horizontal a 320 px; objetivos interactivos ≥ 44×44 px; se
    respeta `prefers-reduced-motion`.
- **Anuncios (lectores de pantalla):**
  - Alerta general de error (`LOGIN_FAILED`, `RATE_LIMIT_EXCEEDED`,
    `CAPTCHA_UNAVAILABLE`, `CSRF_INVALID`, red, 400/413/500) en región viva con
    `role="alert"`; foco movido a ella.
  - Estado de carga del envío (P-01), del bootstrap y del cierre de sesión
    (P-01b/P-04/P-02) en región viva `aria-live="polite"`/`role="status"`.
  - Estado autenticado (P-01b) y mensaje `login-logged-out` tras logout
    anunciados con `role="status"` al enfocarse el encabezado.
  - En P-04, la carga del cierre de sesión se anuncia con `logout-loading` en
    región viva y el error con `logout-error` en `role="alert"`; la página no
    añade texto informativo adicional.
  - Estado del CAPTCHA (cargado, superado, expirado, no disponible, no cargado),
    del control de mostrar/ocultar contraseña y del idioma activo anunciados al
    cambiar.
  - El atributo `lang` del documento y de los textos cambia entre `es` y `en`
    según el idioma activo (CA-14).
- **Formulario:**
  - Todos los campos obligatorios se identifican como tales; no hay validación
    que dependa solo del color.
  - No se recorta ni normaliza el valor del correo introducido: se envía tal
    cual (CA-5, RT-9); no se aplica `trim` automático ni autocorrección.
  - El campo de contraseña es de tipo oculto por defecto y no muestra el valor;
    se limpia tras cualquier fallo de envío (no permanece en pantalla ni en
    memoria más de lo necesario).
  - El widget CAPTCHA se reinicia tras cada fallo y tras `CAPTCHA_UNAVAILABLE`,
    de modo que el siguiente envío usa un token nuevo.
  - El formulario y la página de Login **no** ofrecen ninguna opción, casilla ni
    texto equivalente a «recordarme» (CA-8, P-2) ni información de caducidad de
    sesión (D-3).
  - No se muestra la contraseña, el token CSRF ni el token de CAPTCHA en ningún
    mensaje de error.

## Componentes

La lista es funcional; el sistema visual y los componentes concretos de React se
definen en la Puerta 3b y se implementan en Fase 5. No se decide tecnología ni
librería.

- **Reutilizados del sistema/ aplicación existentes (`system.md` v1.2, MOD-001):**
  - Contenedor de pantalla pública con encabezado, panel de marca y control
    global de idioma (es/en) a nivel de aplicación.
  - Campo de texto (correo) con `<label>`, ayuda (`aria-describedby`) y estado de
    foco/error del sistema.
  - Campo de contraseña oculta con control único de mostrar/ocultar.
  - Bloque CAPTCHA v2 con estados sin resolver, superado, expirado/reiniciado,
    no disponible, no carga y alternativa accesible; clave pública
    `VITE_RECAPTCHA_SITE_KEY`.
  - Alerta general (región viva `role="alert"`) sobre fondo y borde de error.
  - Botón primario con estado normal, hover, focus-visible y ocupado/
    deshabilitado.
  - Panel de resultado/superficie (para P-01b, P-04 y el mensaje de estado tras
    logout).
  - Enlace del pie del formulario con objetivo ≥ 44×44 px (para
    `login-forgot-link`).
- **Nuevos (funcionales):**
  - Formulario de inicio de sesión (correo, contraseña, CAPTCHA, botón, enlace de
    recuperación) sin validación por campo ni opción «recordarme».
  - Servicio de API de autenticación del módulo (sin `fetch` en componentes, con
    `AbortController`): `GET /api/v1/auth/session` (bootstrap y reobtención de
    CSRF), `POST /api/v1/auth/login` con `X-CSRF-Token` y
    `credentials: "include"`, `POST /api/v1/auth/logout`; traduce por
    `error.code`.
  - Estado autenticado de la página `/login` (P-01b) con «Continuar a la
    plataforma» y «Cerrar sesión».
  - Control de cierre de sesión (P-02) con estados normal, carga y error, para
    P-04 y la cabecera de la zona autenticada futura.
  - Página raíz autenticada provisional (P-04): contenedor en blanco sin textos
    de producto ni navegación, con la comprobación de sesión (`GET /auth/session`)
    y el botón «Cerrar sesión» como único contenido; redirección a `/login` sin
    sesión.
  - Región de estado informativo para `login-logged-out` tras logout.
  - Recursos i18n `es`/`en` de todas las claves de la tabla de textos literales.

## Datos que condicionan la API

| Pantalla / artefacto | Datos necesarios | Origen / contrato | Estado |
|---|---|---|---|
| P-01 (bootstrap) | Estado de sesión y token CSRF | `GET /api/v1/auth/session` → `200 SessionResponse { authenticated, csrfToken }`; cookie `dcs_session` (anónima si no había sesión) | Cubierto |
| P-01 / P-01b | Saber si ya hay sesión autenticada en `/login` | `SessionResponse.authenticated` (`true`/`false`) | Cubierto |
| P-01 | Campos a enviar: `email` literal (1–254), `password` (1–256), `captchaToken` | `LoginRequest` en `openapi.yaml` (0.4.0) | Cubierto |
| P-01 | Cabeceras y credenciales: `X-CSRF-Token`, cookie `dcs_session`, `credentials: "include"` | `securitySchemes.sessionCookie` / `csrfToken` (§5 contrato) | Cubierto |
| P-01 | Éxito del login: sesión autenticada y nuevo token CSRF | `200 LoginResponse { status: "authenticated", csrfToken }` + `Set-Cookie` regenerada (`Secure`, `HttpOnly`, `SameSite=Lax`, persistente) | Cubierto |
| P-01 | Mensaje único de error, idéntico para todos los motivos | `401 LOGIN_FAILED`, `details: []` (mismo cuerpo para credenciales, `pending`, CAPTCHA y campos) | Cubierto |
| P-01 | Límite de intentos y espera | `429 RATE_LIMIT_EXCEEDED` + cabecera `Retry-After` (segundos) | Cubierto |
| P-01 | CSRF/sesión de pre-autenticación inválida | `403 CSRF_INVALID`; reobtención de CSRF con `GET /auth/session` | Cubierto |
| P-01 | CAPTCHA no disponible | `503 CAPTCHA_UNAVAILABLE` | Cubierto |
| P-01 | Petición mal formada / demasiado grande / error interno | `400 BAD_REQUEST`, `413 PAYLOAD_TOO_LARGE`, `500 INTERNAL_ERROR` | Cubierto (la UI les aplica `login-error-unexpected`) |
| P-01 | Fallo de red | Sin respuesta HTTP (`login-error-network`) | Cubierto |
| P-01 | Clave pública de reCAPTCHA | `VITE_RECAPTCHA_SITE_KEY` (entorno de build, no API) | Cubierto en arquitectura §11 |
| P-01 / P-01b | Enlace a recuperación | Ruta frontend `/forgot-password` (constante compartida; arquitectura §2.3) | Cubierto |
| P-01 / P-01b | Destino tras login y «Continuar a la plataforma» | Ruta frontend `/` (raíz del proyecto; constante compartida de la aplicación); no requiere API nueva | Cubierto (H-1 resuelto, dcs 2026-12-18) |
| P-04 | Comprobar sesión al abrir `/` y redirigir a `/login` sin sesión | `GET /api/v1/auth/session` → `authenticated`; sin API nueva | Cubierto |
| P-04 | Cierre de la sesión actual | `POST /api/v1/auth/logout` con cookie + `X-CSRF-Token` → `204` + `Set-Cookie` con `Max-Age=0` | Cubierto (mismo contrato que P-02) |
| P-02 / P-04 | Error de cierre de sesión | `403 CSRF_INVALID`, `500 INTERNAL_ERROR`, fallo de red | Cubierto |
| P-01 / P-01b / P-02 / P-04 | Textos traducidos es/en | Recursos i18n del frontend; la UI traduce por `error.code`, no muestra `message` del servidor | Cubierto |

Decisiones aprobadas que condicionan la interfaz:

- **Sesión sin caducidad y sin «recordarme» (P-2, D-3, OQ-2):** la interfaz no
  muestra casilla ni texto «recordarme», ni aviso o cuenta atrás de expiración;
  la cookie persistente la gestiona el servidor (el frontend no la lee ni la
  escribe, es `HttpOnly`).
- **Logout (P-3):** solo el control de cierre de la sesión actual; sin opción
  «cerrar sesión en todos los dispositivos».
- **Límite 5/15 min con error genérico (P-4, OQ-1):** la interfaz no informa del
  número de intentos restantes ni de la dimensión (IP o correo) que disparó el
  límite ni si la cuenta existe; muestra `login-error-rate-limit` y no hay
  bloqueo permanente.
- **Enlace siempre visible a `/forgot-password` (P-6):** presente en todos los
  estados de P-01 y en P-01b; sin lógica ni pantalla de recuperación.
- **Idiomas es/en (RT-8):** todos los literales del módulo en ambos idiomas y
  `lang` correcto.
- **CSRF y regeneración (P-8):** el cliente obtiene el CSRF por
  `GET /auth/session`, lo envía en `X-CSRF-Token`, lo actualiza tras el login y
  reobtiene/reintenta una vez ante `403 CSRF_INVALID`.

## Dudas y huecos

> Nota: el hueco se renombra de `D-1` a `H-1` para no colisionar con la
> desviación `D-1` de la ficha (MFA).

| Id | Tema | Estado | Resolución | Fecha |
|---|---|---|---|---|
| H-1 | Ruta de destino tras el login y de «Continuar a la plataforma» | Resuelta | Decisión del propietario (dcs): el destino es la raíz del proyecto (`/`), una página en blanco con un botón de logout (P-04), provisional hasta los módulos privados; sin API nueva (reutiliza `GET /api/v1/auth/session` y `POST /api/v1/auth/logout`). | 2026-12-18 |

No quedan dudas ni huecos abiertos que afecten a pantallas, estados, textos,
datos o accesibilidad de MOD-002.

## Trazabilidad a criterios de aceptación

| CA | Representación en pantalla | Observación |
|---|---|---|
| CA-1 | P-01 formulario (correo, contraseña, CAPTCHA, botón); éxito navega a `/` (P-04); P-01b estado autenticado | La creación/regeneración de sesión, cookie y acceso privado son backend/otros módulos; la pantalla recoge los datos, supera el CAPTCHA y muestra el resultado |
| CA-2 | P-01 alerta general `login-error-generic` en `401 LOGIN_FAILED` | Mismo literal que CA-3, CA-4, CA-6, CA-19 |
| CA-3 | P-01 alerta general `login-error-generic` | Idéntica a CA-2; sin asociarse al campo correo |
| CA-4 | P-01 alerta general `login-error-generic` | Idéntica a CA-2 y CA-3; no informa de `pendiente` ni de existencia |
| CA-5 | P-01 campo correo sin recorte ni normalización; ayuda `login-email-hint`; `login-error-generic` si difiere | La comparación literal es backend; la UI envía el valor tal cual |
| CA-6 | P-01 bloque CAPTCHA (estados sin resolver, superado, expirado, no disponible, no carga, alternativa accesible) y `login-error-generic` en `401`; `login-error-captcha-unavailable` en `503` | La verificación definitiva es del servidor; la UI no confía en el estado del widget |
| CA-7 | P-01 alerta general `login-error-rate-limit` en `429` | Sin revelar existencia/estado ni intentos restantes |
| CA-8 | Ausencia de opción «recordarme» en P-01; P-01b refleja sesión activa `authenticated: true` | La persistencia de la cookie y la ausencia de caducidad son backend; la UI no ofrece «recordarme» ni muestra caducidad |
| CA-9 | P-04 página raíz con botón «Cerrar sesión» y estados carga/error/éxito; P-02 control; `login-logged-out` en `/login`; P-01b | Invalidación en servidor, limpieza de cookie y no cierre de otras sesiones son backend; no existe control de «todos los dispositivos» |
| CA-10 | Sin representación directa en pantalla | La regeneración del identificador es backend (el cliente solo adopta el nuevo `csrfToken`) |
| CA-11 | P-01 y P-02 envían `X-CSRF-Token`; manejo de `403 CSRF_INVALID` con reintento | La exigencia y rechazo son backend; el atributo `SameSite` de la cookie es backend |
| CA-12 | Sin representación en pantalla | Registro estructurado de eventos; verificación backend (Fase 6) |
| CA-13 | P-01 y P-01b enlace `login-forgot-link` → `/forgot-password` siempre visible; P-03 | Sin lógica ni pantalla de recuperación en MOD-002 |
| CA-14 | Todos los textos de P-01, P-01b, P-02 y P-04 (`logout-*`, `login-logged-out`) en es/en; `lang` correcto; control global de idioma | |
| CA-15 | Sin representación en pantalla | Hash de contraseña; backend/verificación |
| CA-16 | Sin representación en pantalla | HTTPS/HSTS; backend/infraestructura |
| CA-17 | Sin representación en pantalla | Pruebas de seguridad OWASP; verificación Fase 6 |
| CA-18 | P-01b permite continuar cuando `authenticated: true`; P-04 exige sesión válida (sin sesión redirige a `/login`); P-02 cierra sesión y vuelve a `/login` | La restricción de módulos privados y el rechazo sin sesión son backend/middlewares y de los módulos privados |
| CA-19 | P-01 envía el formulario con campos vacíos y muestra `login-error-generic` (mismo literal) | Sin validación por campo distinta; el rechazo definitivo es del servidor |

Criterios sin representación directa en pantalla (backend, seguridad o
verificación): CA-10, CA-12, CA-15, CA-16, CA-17; y parcialmente CA-1, CA-5,
CA-7, CA-8, CA-9, CA-11, CA-18 (su parte observable en UI está cubierta según la
tabla; el resto es backend/verificación).
