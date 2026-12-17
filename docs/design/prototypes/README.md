# Prototipos UX/UI — dcs723

- **Estado:** revisión de conformidad v1.2 **conforme** · aprobado
- **Versión:** 1.2
- **Dirección:** Split editorial (elegida por el propietario para MOD-001 · P-01)
- **Aprobado por:** dcs · **Fecha:** 2026-12-17 (Puerta 3b)

## Origen

Paquete producido y depositado por el propietario (`dcs`) el 2026-12-17 para
MOD-001 (SPEC-001). El material fuente del propietario está fuera de la ruta de
prototipos, en `design/`. El designer auditó la versión 1.0 (`F-1` a `F-16`),
re-revisó la 1.1 (`F-9`, `F-12`, `F-17` y `F-18` abiertas) y re-revisó la
versión 1.2: todas las observaciones quedan corregidas y la revisión de
conformidad resulta **conforme**. `system.md` v1.2 es el sistema visual
normativo; `system.html` es vista previa opcional no normativa.

## Alcance

| Archivo | Pantalla / artefacto | Módulo / SPEC | Estado |
|---|---|---|---|
| `registration.html` | P-01 Registro de usuario (`/register`), estados y es/en | MOD-001 / SPEC-001 | Revisado v1.2: conforme; F-9, F-12 y F-17 corregidas |
| `confirm-email.html` | P-02 Confirmación de correo (`/confirm-email?token=<token>`) con todos sus estados y es/en | MOD-001 / SPEC-001 | Revisado v1.2: conforme; F-17 corregida |
| `confirm-email.html` (estado éxito / ya utilizado / no válido) | P-03 Transición a Login: «Ir a iniciar sesión» → `/login` | MOD-001 / SPEC-001 | Representado en P-02 (F-3 corregida) |
| `confirmation-email.html` | C-01 Correo de confirmación (plantilla saliente es/en) | MOD-001 / SPEC-001 | Revisado v1.2: conforme; F-18 corregida |
| `system.html` | Vista previa del sistema visual | Transversal / MOD-001 | Vista previa opcional, no normativa; no auditada como fuente de verdad |
| `system.md` | Sistema visual normativo (tokens, tipografía, componentes, contraste) | Transversal / MOD-001 | Normativo v1.2; actualizado por el designer; aprobado en la Puerta 3b (dcs, 2026-12-17) |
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

## Desviaciones declaradas

| Id | Norma | Motivo | Riesgo residual | Aceptada por |
|---|---|---|---|---|
| — | — | — | — | — |
