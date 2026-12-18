# Prototipos UX/UI — dcs723

- **Estado:** MOD-001: revisión de conformidad v1.2 **conforme** · aprobado. MOD-002: depósito 2026-12-18 revisado **conforme** por el designer · aprobado en la Puerta 3b
- **Versión:** 1.2 (aprobada para MOD-001); depósito MOD-002 y sistema v1.3 (sin cambio de tokens) aprobados en la Puerta 3b
- **Dirección:** Split editorial (elegida por el propietario para MOD-001 · P-01)
- **Aprobado por:** dcs · **Fecha:** 2026-12-17 (Puerta 3b, MOD-001) · 2026-12-18 (Puerta 3b, MOD-002 y `system.md` v1.3)

## Origen

Paquete producido y depositado por el propietario (`dcs`) el 2026-12-17 para
MOD-001 (SPEC-001). El material fuente del propietario está fuera de la ruta de
prototipos, en `design/`. El designer auditó la versión 1.0 (`F-1` a `F-16`),
re-revisó la 1.1 (`F-9`, `F-12`, `F-17` y `F-18` abiertas) y re-revisó la
versión 1.2: todas las observaciones quedan corregidas y la revisión de
conformidad resulta **conforme**. `system.md` v1.2 es el sistema visual
normativo; `system.html` es vista previa opcional no normativa.

Depósito posterior de MOD-002 (Login): el 2026-12-18 se añadieron
`login.html` y `root.html` con los estados y textos es/en de SPEC-002 y
`docs/design/MOD-002-login.md`. Se mantienen los tokens y pares de `system.md` v1.2
sin cambios; el designer documentó en v1.3 los componentes nuevos usados por
estos prototipos (sin cambio de tokens). Revisión de conformidad del 2026-12-18:
**conforme**, sin `F-n` abiertas; depósito MOD-002 y `system.md` v1.3 aprobados
en la Puerta 3b por el propietario (`dcs`, 2026-12-18). El depósito no modifica
la aprobación v1.2 de MOD-001.

## Alcance

| Archivo | Pantalla / artefacto | Módulo / SPEC | Estado |
|---|---|---|---|
| `registration.html` | P-01 Registro de usuario (`/register`), estados y es/en | MOD-001 / SPEC-001 | Revisado v1.2: conforme; F-9, F-12 y F-17 corregidas |
| `confirm-email.html` | P-02 Confirmación de correo (`/confirm-email?token=<token>`) con todos sus estados y es/en | MOD-001 / SPEC-001 | Revisado v1.2: conforme; F-17 corregida |
| `confirm-email.html` (estado éxito / ya utilizado / no válido) | P-03 Transición a Login: «Ir a iniciar sesión» → `/login` | MOD-001 / SPEC-001 | Representado en P-02 (F-3 corregida) |
| `confirmation-email.html` | C-01 Correo de confirmación (plantilla saliente es/en) | MOD-001 / SPEC-001 | Revisado v1.2: conforme; F-18 corregida |
| `login.html` | P-01 Inicio de sesión (`/login`), P-01b estado autenticado, P-02 cierre de sesión en P-01b y P-03 enlace a `/forgot-password`; estados y es/en | MOD-002 / SPEC-002 | Revisado 2026-12-18: conforme; sin `F-n` abiertas; aprobado en la Puerta 3b (dcs, 2026-12-18) |
| `root.html` | P-04 Página raíz autenticada (`/`) y P-02 cierre de sesión (inicial, carga y error; el éxito navega a `login.html#logged-out`) | MOD-002 / SPEC-002 | Revisado 2026-12-18: conforme; sin `F-n` abiertas; aprobado en la Puerta 3b (dcs, 2026-12-18) |
| `system.html` | Vista previa del sistema visual | Transversal / MOD-001 | Vista previa opcional, no normativa; no auditada como fuente de verdad |
| `system.md` | Sistema visual normativo (tokens, tipografía, componentes, contraste) | Transversal / MOD-001 y MOD-002 | Normativo v1.3; v1.2 aprobada en la Puerta 3b (dcs, 2026-12-17); v1.3 añade componentes del depósito MOD-002 sin cambio de tokens, aprobada en la Puerta 3b (dcs, 2026-12-18) |
| Fuera de alcance | Administración, importación desde brókeres, reenvío de correo | — | Excluidos por SPEC-001 (CA-14, CA-18, CA-20) |

En `registration.html` y `confirm-email.html`, la barra superior es cromo de
revisión (selector de estado y de idioma de interfaz), fuera de la pantalla del
producto. El formulario de P-01 conserva el campo obligatorio `language`
(`es`/`en`), que elige el idioma del correo C-01 y no sustituye al idioma de la
interfaz.

### Higiene verificada (v1.2)

- **Nombres:** `registration.html`, `confirm-email.html`, `confirmation-email.html`,
  `system.html` y `system.md` son inglés `kebab-case` (F-14 corregida).
- **Enlaces internos:** wordmark → `/` en los prototipos y en `system.html`;
  enlaces de login → `/login` (rutas de aplicación fijadas por D-2); enlaces del
  resumen de errores → `#email`, `#password`, `#password-confirmation`,
  `#language` y `#captcha`, todos con destino existente. Sin `href="#"` (F-15
  corregida).
- **Recursos externos:** ninguno; CSS, SVG y scripts están embebidos. Prototipos
  autocontenidos. Ya no quedan data URIs de color en los prototipos normativos.
- **Secretos:** sin credenciales, tokens ni secretos (los tokens de los enlaces
  de correo son de ejemplo).

## Revisión de conformidad del designer

**Resultado v1.0: no conforme** (`F-1` a `F-16`). **Resultado v1.1: no
conforme** (`F-9`, `F-12`, `F-17` y `F-18` abiertas). **Resultado v1.2:
conforme** — no queda ninguna `F-n` abierta y todos los criterios de
accesibilidad, contenido, estados, contraste, sistema y alcance verificados
cumplen.

Contraste auditado (v1.2): todos los pares de texto/fondo y controles usados
cumplen WCAG AA (texto normal ≥4,5:1; interfaz/foco ≥3:1) según `system.md`
v1.2, con los pares sobre `--captcha-surface` ya declarados (15.79:1 y 10.38:1)
y el botón deshabilitado (7.13:1).

### Estado de las observaciones (todas corregidas)

- **F-1 · Alcance · bloqueante ·** P-02 ausente. · **corregida (v1.1):**
  `confirm-email.html` representa inicial con token, sin token/malformado, carga,
  éxito con enlace a `/login`, enlace ya utilizado, enlace no válido, error de red
  y error 400/500 con reintento, y nota de ausencia de reenvío.
- **F-2 · Alcance · mayor ·** C-01 ausente. · **corregida (v1.1):**
  `confirmation-email.html` muestra asunto, cuerpo, enlace y nota de contraseña
  en es y en; sin contraseña ni control de reenvío, con
  `confirmationUrl = <APP_PUBLIC_URL sin barra final>/confirm-email?token=<token URL-encoded>`.
- **F-3 · Alcance · mayor ·** P-03 ausente. · **corregida (v1.1):** los estados
  éxito y enlace ya utilizado de `confirm-email.html` muestran «Ir a iniciar
  sesión» con destino `/login`; el estado no válido ofrece «Inicia sesión».
- **F-4 · Estados · bloqueante ·** P-01 sin errores de campo ni resumen. ·
  **corregida (v1.1):** estados de errores de campo, resumen `role="alert"` con
  enlaces, `aria-invalid`, `aria-describedby`, icono textual «!» y foco en el
  primer campo inválido.
- **F-5 · Estados · bloqueante ·** P-01 sin alertas generales ni éxito. ·
  **corregida (v1.1):** estados para 409 genérico, 429, 503 correo, 503 CAPTCHA,
  red y 400/500 en `role="alert"` y panel de éxito `reg-success-*` con foco en el
  encabezado.
- **F-6 · Estados · mayor ·** CAPTCHA estático. · **corregida (v1.1):**
  estados sin resolver, superado en cliente, expirado/rechazado con reinicio, no
  disponible (503), no carga en cliente, alternativa «Verificación por audio»,
  `aria-invalid`/mensaje asociado y anuncio en región viva.
- **F-7 · Estados · mayor ·** Sin estado de carga. · **corregida (v1.1):**
  estado «Carga del envío» con botón deshabilitado «Creando cuenta…», controles
  en solo lectura/deshabilitados y anuncio en `aria-live="polite"`; P-02 incluye
  «Confirmando tu correo…».
- **F-8 · Idioma · mayor ·** Solo español. · **corregida (v1.1):** selector de
  idioma de interfaz (es/en) en P-01 y P-02 que traduce los literales de
  contenido, actualiza `lang` del documento y mantiene independiente el campo
  `language`; C-01 incluye ambas plantillas con `lang` propio.
- **F-9 · Accesibilidad · mayor ·** Objetivos <44×44 px. · **corregida (v1.2):**
  `.error-summary a` ahora es `inline-flex`, `align-items:center`,
  `min-height:44px` y `padding:2px 4px`; wordmark, pie, CAPTCHA y botones ya
  cumplían ≥44×44 px.
- **F-10 · Accesibilidad · menor ·** Orden de tabulación. · **corregida
  (v1.1):** en `registration.html` el DOM ordena correo → contraseña → «Mostrar
  contraseñas» → confirmación → idioma → CAPTCHA → «Registrarme» → «Inicia
  sesión».
- **F-11 · Contenido · menor ·** Textos no previstos. · **corregida (v1.1):**
  se retiraron el copy de marca, la lista de pasos, los placeholders y el mensaje
  de demo. Se conservan los textos del widget externo reCAPTCHA y las etiquetas
  de la barra de revisión como cromo fuera del producto.
- **F-12 · Sistema · menor ·** Valores sueltos sin token. · **corregida
  (v1.2):** los SVG embebidos usan `var(--accent)`, `var(--brand-panel)`,
  `var(--chart-grid)` y `fill-opacity`; se retiró el data URI de flecha del
  selector; `--chart-grid` queda en uso. No hay literales de color fuera de las
  definiciones de token en los prototipos normativos.
- **F-13 · Sistema · menor ·** `.eye`/`.pw-row` y «Botón de ojo» sin uso. ·
  **corregida (v1.1):** retirados del prototipo, de `system.md` y de
  `system.html`; se eliminan `--radius-icon` y `--toggle-hover-bg`.
- **F-14 · Higiene · menor ·** Nombre `001-registro.html`. · **corregida
  (v1.1):** renombrado a `registration.html`; los nuevos archivos siguen inglés
  `kebab-case`.
- **F-15 · Higiene · menor ·** `href="#"` y cita de `system.md`. · **corregida
  (v1.1):** wordmark → `/` en todos los prototipos y en `system.html`;
  `system.html` cita `docs/design/prototypes/system.md`.
- **F-16 · Contraste · menor ·** Pares no declarados. · **corregida (v1.1):**
  todos los pares usados quedan declarados en `system.md`; el designer añadió
  los dos pares sobre `--captcha-surface` (15.79:1 y 10.38:1).
- **F-17 · Contenido / Idioma · menor ·** `<title>`, `aria-label` del wordmark e
  `aria-label` de la ilustración sin traducir en inglés. · **corregida (v1.2):**
  `registration.html` y `confirm-email.html` traducen `document.title`,
  `.wordmark` `aria-label` e ilustración mediante `page-title`,
  `wordmark-aria` e `illustration-aria` en `es` y `en`.
- **F-18 · Contenido · menor ·** Literal de reenvío no previsto en el cuerpo de
  C-01. · **corregida (v1.2):** retirado `mail-no-resend` del cuerpo de las
  plantillas es/en; el cuerpo de `confirmation-email.html` coincide con los
  literales de C-01 del diseño funcional.

## Depósito MOD-002 · Login (2026-12-18)

- **`login.html`** cubre P-01 con los estados de carga inicial (bootstrap),
  inicial, CAPTCHA sin resolver/superado/audio, carga de envío, envío vacío sin
  validación por campo, error genérico 401, 429, CAPTCHA expirado/rechazado,
  CAPTCHA no carga, 503 CAPTCHA no disponible, 403 CSRF/sesión tras reintento,
  red, 400/413/500 y éxito con navegación a P-04. Incluye P-01b (sesión activa,
  carga y error de logout) y el estado `login-logged-out` tras el éxito del
  cierre de sesión.
- **`root.html`** cubre P-04 en blanco con el único control «Cerrar sesión» y
  sus estados de comprobación inicial, carga y error de logout; el éxito navega
  al estado `login-logged-out` de `login.html`.
- P-03 está representado por el enlace visible a `/forgot-password` en P-01 y
  P-01b en todos sus estados. Todos los literales y el atributo `lang` se
  alternan entre `es` y `en` desde la barra de revisión.
- Los dos prototipos son autocontenidos, no usan recursos externos ni literales
  de color fuera de los tokens de `system.md`, y no introducen textos de
  producto distintos de los literales de `docs/design/MOD-002-login.md`.

### Revisión de conformidad del depósito MOD-002 (2026-12-18)

**Resultado: conforme.** No hay observaciones `F-n` abiertas ni desviaciones
declaradas. **Puerta 3b aprobada por dcs el 2026-12-18** (depósito MOD-002 y
`system.md` v1.3).

- **Cobertura:** `login.html` representa P-01 (bootstrap, inicial, CAPTCHA
  superado/audio/no carga/expirado/no disponible, carga, envío vacío, error
  genérico único, 429, 403 CSRF tras reintento, red, 400/413/500, éxito) y P-01b
  (inicial, carga y error de logout) más el estado `login-logged-out`; la
  navegación de P-01 y P-01b a `/` apunta a P-04. `root.html` representa P-04
  en blanco con el único botón «Cerrar sesión» (comprobación inicial, inicial,
  carga y error; el éxito navega a `login.html#logged-out`). P-03 (enlace a
  `/forgot-password`) está siempre visible en P-01 y P-01b, incluidos todos los
  estados y el idioma inglés.
- **Contenido e idioma:** los literales `es`/`en` coinciden con la tabla de
  `docs/design/MOD-002-login.md` (incluido `login-error-generic` idéntico para
  401 y la ausencia de textos de cuenta/estado); no hay textos de producto no
  previstos fuera del widget CAPTCHA y las etiquetas de accesibilidad ya
  reutilizadas de MOD-001 (`required-label`, `captcha-robot`, `captcha-terms`,
  `captcha-audio`). No existen controles ni textos de «recordarme», caducidad o
  intentos restantes. `document.documentElement.lang`, títulos y etiquetas ARIA
  se alternan entre `es` y `en`.
- **Accesibilidad:** recorrido de teclado coherente (correo → contraseña →
  mostrar/ocultar → CAPTCHA → audio → «Iniciar sesión» → enlace de recuperación;
  en P-04 solo «Cerrar sesión»), foco visible con `--focus` en todos los
  controles y destinos `tabindex="-1"`, foco movido a la alerta o al estado
  informativo al aparecer, regiones vivas `role="alert"` y
  `role="status"`/`aria-live="polite"` en cargas, alertas, CAPTCHA y
  `login-logged-out`, etiquetas asociadas con `for`/`id`, ayuda con
  `aria-describedby`, CAPTCHA agrupado con `aria-labelledby` y alternativa por
  audio, objetivos interactivos ≥44×44 px, sin scroll horizontal a 320 px
  (breakpoints 980/420 px) y `prefers-reduced-motion` respetado.
- **Contraste:** todos los pares usados están declarados en `system.md` con
  ratio AA (texto ≥4,5:1; interfaz/foco ≥3:1), incluidos `--error` sobre
  `--error-bg` (5,75:1), texto y ayuda sobre `--surface`/`--paper`, enlaces y
  botón deshabilitado, pares del CAPTCHA sobre `--captcha-surface` y foco sobre
  `--paper`/`--surface`/`--brand-panel`. No se introducen colores ni pares
  nuevos.
- **Sistema e higiene:** los prototipos usan solo tokens con los valores de
  `system.md` (sin literales de color fuera de las definiciones de token),
  reutilizan los componentes existentes y los nuevos patrones quedan
  documentados en `system.md` v1.3. Nombres en inglés `kebab-case` (`login.html`,
  `root.html`), enlaces internos resueltos (`/`, `/forgot-password`,
  `root.html`, `login.html#logged-out`), sin recursos externos, sin `href="#"` y
  sin secretos (las credenciales de ejemplo del prototipo son datos de demo).
- **Alcance:** el depósito no añade pantallas ni lógica de recuperación de
  contraseña, no toca los prototipos de MOD-001 y no altera su aprobación v1.2.
  El contenido de P-04 es deliberadamente en blanco, conforme a H-1.

## Desviaciones declaradas

| Id | Norma | Motivo | Riesgo residual | Aceptada por |
|---|---|---|---|---|
| — | — | — | — | — |
