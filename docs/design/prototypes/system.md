# Sistema visual — DCSTrader

- **Versión:** 1.3
- **Aprobado por:** dcs · **Fecha:** 2026-12-17 (Puerta 3b, MOD-001, v1.2) ·
  2026-12-18 (Puerta 3b, MOD-002, v1.3; añade solo componentes del depósito
  MOD-002 sin cambio de tokens)
- **Dirección:** Split editorial (elegida por el propietario para MOD-001 · P-01)
- **Prototipos:** `docs/design/prototypes/` (misma versión)
- **Origen de tokens:** `design/registro/01-split-editorial.html` (material fuente del propietario, fuera de la ruta de prototipos)
- **Vista previa no normativa:** `docs/design/prototypes/system.html`

Precedencia ante conflicto: diseño funcional (textos, estados y `CA`) > este
sistema (apariencia) > prototipos (nunca mandan). Este documento es la fuente
normativa de la apariencia; `system.html`, si existe, es solo una vista previa.

> Nota de mantenimiento: el propietario depositó una primera versión de este
> documento con los valores de la dirección «Split editorial». El designer la ha
> completado y normalizado según `docs/templates/sistema-visual.md` sin cambiar
> la dirección visual ni los valores del propietario: añade los campos de
> versión/aprobación, nombres de token para valores que el prototipo usaba
> sueltos y los pares de contraste empleados que faltaban declarar. Las
> desviaciones del prototipo respecto a este sistema se registran como `F-n` en
> `README.md` y siguen abiertas hasta la respuesta del propietario.

## Tokens

| Token | Valor | Uso |
|---|---|---|
| `--ink` | `#221c35` | Texto principal, etiquetas, valores de campo y títulos sobre superficies claras |
| `--muted` | `#5b5470` | Textos de ayuda, introducción, pie de formulario y texto secundario sobre claro |
| `--paper` | `#f1eef9` | Fondo de página y de la zona de formulario |
| `--surface` | `#ffffff` | Fondo de campos de texto, selector y tarjetas |
| `--border` | `#837c97` | Borde de campos y selector |
| `--border-soft` | `#ddd6ea` | Separadores y bordes suaves del pie del formulario |
| `--brand-panel` | `#241a4d` | Fondo del panel de marca lateral |
| `--brand-text` | `#f2eeff` | Texto principal sobre el panel de marca |
| `--brand-muted` | `#c3b9e6` | Texto secundario y pasos sobre el panel de marca |
| `--accent` | `#f2a65a` | Acento decorativo: marca, gráfico y número de paso sobre panel oscuro |
| `--primary` | `#3b2e8c` | Botón primario, enlaces, control de contraseña y acento de casilla |
| `--primary-hover` | `#2e2470` | Estado hover del botón primario |
| `--on-primary` | `#ffffff` | Texto sobre `--primary` y `--primary-hover` |
| `--focus` | `#0b5fff` | Contorno de foco visible |
| `--error` | `#b42318` | Texto de error y marca de campo obligatorio |
| `--error-bg` | `#fdecea` | Fondo de alertas y mensajes de error |
| `--placeholder` | `#6f6885` | Texto de placeholder en campos |
| `--captcha-surface` | `#fbfbfb` | Fondo de la caja del widget CAPTCHA |
| `--captcha-border` | `#c9c9c9` | Borde de la caja del widget CAPTCHA |
| `--captcha-text` | `#5b6670` | Texto de marca del widget CAPTCHA |
| `--captcha-text-strong` | `#3d4852` | Nombre reCAPTCHA en el widget |
| `--step-ring` | `rgba(230,241,245,.35)` | Borde del círculo de número de paso |
| `--brand-glow` | `radial-gradient(circle, rgba(242,166,90,.22), transparent 68%)` | Resplandor decorativo del panel de marca |
| `--chart-grid` | `rgba(230,241,245,.12)` | Líneas de la ilustración de rendimiento |
| `--radius` | `10px` | Radio de campos, selector y botón primario |
| `--radius-captcha` | `6px` | Radio de la caja del widget CAPTCHA |
| `--font-display` | `"Trebuchet MS", "Segoe UI", Tahoma, sans-serif` | Familia de títulos y marca |
| `--font-ui` | `"Palatino Linotype", "Book Antiqua", Palatino, Georgia, serif` | Familia de interfaz y cuerpo |

Los nombres de token que use la app coinciden con esta tabla y se declaran como
variables CSS en `apps/web`. Los prototipos `registration.html`, `confirm-email.html`
y `confirmation-email.html` declaran y usan estos tokens también en los SVG
embebidos; no contienen literales de color fuera de las definiciones de token.

## Tipografía

| Rol | Familia | Tamaño | Peso | Interlineado |
|---|---|---|---|---|
| Título de pantalla (`form-head h1`) | `--font-display` | 32 px | 700 | 1.18 (`letter-spacing: -0.02em`) |
| Título de resultado (`panel h1`) | `--font-display` | 30 px | 700 | 1.18 (`letter-spacing: -0.02em`) |
| Introducción (`form-head p`) | `--font-ui` | 15.5 px | 400 | 1.5 |
| Cuerpo base | `--font-ui` | 16.5 px | 400 | 1.5 |
| Wordmark | `--font-ui` | 18 px | 700 | 1.5 (`letter-spacing: .02em`) |
| Etiqueta / `.group-label` | `--font-ui` | 14 px | 600 | 1.5 |
| Ayuda (`.hint`) | `--font-ui` | 13 px | 400 | 1.45 |
| Campo (`input` / `select`) | `--font-ui` | 15.5 px | 400 | 1.5 |
| Botón primario (`.submit`) | `--font-ui` | 16 px | 600 | 1.5 |
| Control «Mostrar contraseñas» (`.show-all`) | `--font-ui` | 14 px | 600 | 1.5 |
| Pie de formulario (`.form-foot`) | `--font-ui` | 14.5 px | 400 | 1.5 |
| Etiqueta CAPTCHA (`.captcha-check`) | `--font-ui` | 14.5 px | 400 | 1.5 |
| Marca CAPTCHA (`.captcha-brand`) | `--font-ui` | 10 px (nombre 11.5 px) | 400 (nombre 600) | 1.25 |

## Espaciado, radios y sombras

| Token / medida | Valor | Uso |
|---|---|---|
| `--radius` | `10px` | Campos, selector y botón primario |
| `--radius-captcha` | `6px` | Caja del widget CAPTCHA |
| `brand padding` | `48px 56px` | Panel de marca en escritorio |
| `form-side padding` | `44px 40px 56px` | Contenedor de la zona de formulario |
| `brand gap` | `40px` | Separación vertical entre bloques del panel |
| `form gap` | `17px` | Separación entre campos del formulario |
| `field gap` | `6px` | Separación entre etiqueta, control y ayuda |
| `form-wrap max-width` | `480px` | Ancho máximo de la columna del formulario |
| `field min-height` | `48px` | Altura mínima de inputs y selector |
| `field padding` | `11px 13px` | Relleno interior de inputs y selector |
| `submit min-height` | `50px` | Altura mínima del botón primario |
| `touch target` | `44px × 44px` | Objetivo mínimo de controles interactivos |
| `captcha box` | `max-width: 320px; min-height: 78px; padding: 14px 16px` | Widget CAPTCHA |
| `captcha checkbox` | `24px × 24px` | Casilla del CAPTCHA dentro de una etiqueta con área interactiva ≥44×44 px |
| `grid layout` | `minmax(380px, 44%) 1fr` | Reparto panel de marca / formulario en escritorio |
| `breakpoint tablet` | `980px` | Pasa a una columna; oculta la ilustración de marca |
| `breakpoint móvil` | `420px` | Reduce paddings y tamaño del título |
| `shadow` | ninguno | El sistema es plano: no usa `box-shadow` |

## Componentes

| Componente | Tokens que usa | Estados | Notas de accesibilidad |
|---|---|---|---|
| Campo de texto / contraseña | `--surface`, `--border`, `--ink`, `--muted`, `--placeholder`, `--radius`, `--focus`, `--error` | Normal, focus-visible, `:invalid`, placeholder, `aria-invalid="true"`, readonly/disabled | `<label>` asociado con `for`/`id`; ayuda y error con `aria-describedby`; borde de 1 px y altura ≥ 48 px; error con icono textual «!», texto, `aria-invalid` y borde de 2 px (no solo color) |
| Selector de idioma | Mismos tokens que campo; indicador nativo del navegador | Normal, focus-visible, opción vacía atenuada con `:invalid`, `aria-invalid="true"` | `<label>` explícito; opción inicial «Selecciona un idioma»; valor `es` o `en`; error de campo asociado |
| Control «Mostrar contraseñas» | `--primary`, `--focus` | No pulsado (`aria-pressed="false"`), pulsado (`aria-pressed="true"`), hover (subrayado), disabled | Un solo control alterna contraseña y confirmación; nombre accesible cambia entre «Mostrar contraseñas» y «Ocultar contraseñas»; altura ≥ 44 px; en el DOM va entre contraseña y confirmación |
| Botón primario «Registrarme» / «Confirmar mi correo» | `--primary`, `--primary-hover`, `--on-primary`, `--muted` (disabled), `--radius`, `--focus` | Normal, hover, focus-visible, ocupado/deshabilitado | Ancho completo o mínimo 220 px, texto `--on-primary`, altura ≥ 50 px; en carga muestra «Creando cuenta…» / «Confirmando tu correo…» |
| Bloque CAPTCHA | `--captcha-surface`, `--captcha-border`, `--captcha-text`, `--captcha-text-strong`, `--primary`, `--radius-captcha`, `--focus`, `--error` | Sin marcar, superado en cliente, expirado/rechazado, no disponible, no carga, reinicio, focus-visible | Etiqueta de grupo «Verificación de seguridad»; casilla dentro de etiqueta ≥44×44 px; alternativa «Verificación por audio»; estado anunciado en región viva; error con texto e icono |
| Error de campo y resumen | `--error`, `--error-bg`, `--error`, `--radius`, `--on-primary` | Error por campo, resumen con más de un error | Icono textual «!» + texto; `aria-invalid` y `aria-describedby`; resumen `role="alert"` con enlaces a campos de objetivo ≥44×44 px; foco al primer campo inválido |
| Alerta general | `--error-bg`, `--error`, `--radius`, `--on-primary` | 409 genérico, 429, 503 correo, 503 CAPTCHA, red, 400/500 | Texto de error sobre `--error-bg` (5,75:1) con borde `--error`; `role="alert"`; el error no se comunica solo por color |
| Panel de éxito | `--surface`, `--border-soft`, `--primary`, `--ink`, `--muted` | Éxito de P-01 | Reemplaza al formulario; borde superior `--primary`; encabezado enfocado; `reg-success-*` |
| Panel de resultado P-02 | `--surface`, `--border-soft`, `--primary`, `--ink`, `--muted`, `--on-primary` | Inicial, carga, éxito, enlace ya utilizado, enlace no válido, error con reintento | Encabezado enfocado; enlaces a `/login` con altura ≥ 44 px; nota sin reenvío en ya utilizado/no válido |
| Panel de marca | `--brand-panel`, `--brand-text`, `--accent`, `--brand-glow`, `--chart-grid`, `--brand-muted` | Único | `aside` con `aria-label`; wordmark e ilustración SVG decorativa con `role="img"` y texto alternativo; sin textos nuevos de marca |
| Wordmark | `--brand-text`/`--ink`, `--accent`, `--font-ui` | Único | Enlace a `/` con `aria-label`; icono SVG `aria-hidden="true"`; objetivo táctil ≥44 px |
| Pie del formulario | `--muted`, `--primary`, `--border-soft` | Enlace normal y hover | Enlace a `/login` con texto visible «Inicia sesión» y altura ≥ 44 px |
| Barra de revisión (solo prototipo) | `--brand-panel`, `--brand-text`, `--brand-muted`, `--accent`, `--surface`, `--step-ring` | Selector de estado e idioma de interfaz | Fuera de la pantalla del producto; permite revisar todos los estados y versiones es/en |
| Correo C-01 | `--surface`, `--brand-panel`, `--brand-text`, `--accent`, `--primary`, `--on-primary`, `--border-soft`, `--muted` | Plantillas es y en | Plantilla saliente bilingüe; sin contraseña ni reenvío |
| Layout responsivo | Media queries `980px`, `860px` y `420px` | Reposo | Columna única; sin scroll horizontal a 320 px; la ilustración se oculta en móvil |
| Panel autenticado (`login.html`, P-01b) | `--surface`, `--border-soft`, `--primary`, `--ink`, `--on-primary`, `--muted`, `--radius`, `--focus` | Sesión activa, cierre de sesión en carga y error | Borde superior `--primary`; encabezado enfocado o alerta enfocada; acciones ≥50 px; enlace a `/forgot-password` siempre visible; `role="alert"` y `role="status"` para error y carga |
| Panel de estado informativo (`login.html`, `login-logged-out`) | `--surface`, `--primary`, `--ink`, `--radius`, `--focus` | Mensaje de sesión cerrada tras logout | `role="status"` y foco al mostrarse; icono «i» decorativo `aria-hidden`; texto `--ink` sobre `--surface` |
| Indicador de carga de bootstrap (`login.html`) | `--surface`, `--border-soft`, `--primary`, `--muted`, `--radius` | Carga inicial de `/login` | `role="status"` `aria-live="polite"`; spinner decorativo `aria-hidden`; respeta `prefers-reduced-motion` |
| Botón primario, botón secundario y botón de cierre de sesión (`login.html`, `root.html`) | `--primary`, `--on-primary`, `--primary-hover`, `--muted`, `--paper`, `--border-soft`, `--radius`, `--focus` | Normal, hover, focus-visible, deshabilitado | Texto `--on-primary` sobre `--primary` (10,74:1) o botón con borde `--primary` y fondo transparente sobre `--surface`/`--paper` (10,74:1 / 9,38:1); altura ≥50 px; «Cerrar sesión» y «Continuar a la plataforma» |
| Página raíz en blanco (`root.html`, P-04) | `--paper`, `--primary`, `--on-primary`, `--radius`, `--focus`, `--error`, `--error-bg` | Comprobación de sesión, solo «Cerrar sesión», carga y error de logout | Contenido deliberadamente en blanco; único control «Cerrar sesión» en la esquina superior derecha; foco en el botón, en el estado de carga o en la alerta; alerta `role="alert"` sobre `--error-bg` |

## Contraste

Pares verificados con su ratio calculado. Texto normal ≥4,5:1; texto grande e
indicadores de interfaz ≥3:1. El error y el éxito no se comunican solo por color.

| Par | Colores | Ratio | Uso |
|---|---|---|---|
| Texto del botón primario | `#ffffff` sobre `#3b2e8c` | 10.74:1 | Texto «Registrarme» |
| Texto del botón primario (hover) | `#ffffff` sobre `#2e2470` | 13.10:1 | Texto «Registrarme» en hover |
| Texto del botón primario (disabled) | `#ffffff` sobre `#5b5470` | 7.13:1 | Botón durante la carga |
| Texto principal en panel de marca | `#f2eeff` sobre `#241a4d` | 13.87:1 | Título y pasos |
| Texto secundario en panel de marca | `#c3b9e6` sobre `#241a4d` | 8.57:1 | Descripción y pasos |
| Acento en panel de marca | `#f2a65a` sobre `#241a4d` | 7.80:1 | Gráfico y acentos |
| Texto principal en campo | `#221c35` sobre `#ffffff` | 16.34:1 | Valor introducido |
| Texto principal sobre fondo | `#221c35` sobre `#f1eef9` | 14.26:1 | Etiquetas y títulos sobre `--paper` |
| Ayuda en campo | `#5b5470` sobre `#ffffff` | 7.13:1 | Textos de ayuda sobre `--surface` |
| Texto secundario sobre fondo | `#5b5470` sobre `#f1eef9` | 6.22:1 | Introducción y pie sobre `--paper` |
| Enlace sobre superficie | `#3b2e8c` sobre `#ffffff` | 10.74:1 | Enlaces sobre `--surface` |
| Enlace / control sobre fondo | `#3b2e8c` sobre `#f1eef9` | 9.38:1 | Enlaces del pie y control de contraseña sobre `--paper` |
| Error sobre superficie | `#b42318` sobre `#ffffff` | 6.57:1 | Mensajes de error sobre `--surface` |
| Error / obligatorio sobre fondo | `#b42318` sobre `#f1eef9` | 5.74:1 | Marca de obligatorio y error sobre `--paper` |
| Error sobre fondo de error | `#b42318` sobre `#fdecea` | 5.75:1 | Texto de alerta de error |
| Placeholder | `#6f6885` sobre `#ffffff` | 5.26:1 | Texto de placeholder en campos |
| Texto principal CAPTCHA | `#221c35` sobre `#fbfbfb` | 15.79:1 | Etiqueta «No soy un robot» sobre `--captcha-surface` |
| Enlace / control CAPTCHA | `#3b2e8c` sobre `#fbfbfb` | 10.38:1 | «Verificación por audio» y marca de superado sobre `--captcha-surface` |
| Texto CAPTCHA | `#5b6670` sobre `#fbfbfb` | 5.67:1 | Marca del widget CAPTCHA |
| Nombre reCAPTCHA | `#3d4852` sobre `#fbfbfb` | 9.03:1 | Nombre en el widget CAPTCHA |
| Foco sobre fondo | `#0b5fff` sobre `#f1eef9` | 4.48:1 | Contorno de foco en `--paper` (indicador no textual ≥3:1) |
| Foco sobre superficie | `#0b5fff` sobre `#ffffff` | 5.13:1 | Contorno de foco en `--surface` (≥3:1) |
| Foco sobre panel de marca | `#0b5fff` sobre `#241a4d` | 3.08:1 | Contorno de foco en `--brand-panel` (≥3:1) |
| Borde de campo sobre superficie | `#837c97` sobre `#ffffff` | 3.97:1 | Borde de inputs y selector (≥3:1) |
| Borde de campo sobre fondo | `#837c97` sobre `#f1eef9` | 3.46:1 | Borde de inputs y selector sobre `--paper` (≥3:1) |

## Foco y movimiento

- Foco de teclado: contorno `3px solid var(--focus)` (`#0b5fff`) con
  `outline-offset: 2px` en inputs, selector, botones y enlaces; nunca se elimina
  sin sustituto.
- Movimiento: solo transición de `background-color` de `.15s ease` en el botón
  primario; se respeta `prefers-reduced-motion: reduce` (desactiva transiciones
  y animaciones).
- Sin sombras: las superficies se separan por color y borde.

## Cambios de versión

| Versión | Fecha | Cambio |
|---|---|---|
| 1.0 | 2026-12-17 | Versión inicial derivada de la dirección «Split editorial» (`design/registro/01-split-editorial.html`). Completada y normalizada por el designer según la plantilla; pendiente de aprobación en la Puerta 3b. |
| 1.1 | 2026-12-17 | Correcciones del propietario tras la revisión F-1 a F-16: se retiran los tokens/componentes no usados (botón de ojo), se documentan los estados de P-01/P-02/C-01 y el botón deshabilitado, y se alinean los prototipos con los nombres de token. |
| 1.2 | 2026-12-17 | Correcciones del propietario tras la revisión v1.1 (F-9, F-12, F-17, F-18): enlaces del resumen de errores ≥44 px, SVG/data URI con tokens, `title`/`aria-label` traducidos en es/en y retirada del literal de reenvío en C-01. El designer actualiza la descripción del selector y del resumen; sin cambio de tokens. Revisión conforme; aprobada en la Puerta 3b (dcs, 2026-12-17). |
| 1.3 | 2026-12-18 | Documentación de los componentes usados por el depósito MOD-002 (`login.html` y `root.html`): panel autenticado, panel de estado informativo, indicador de carga, botón secundario/cierre de sesión y página raíz en blanco. Sin cambio de tokens, pares de contraste ni tipografía; no afecta a las pantallas de MOD-001 aprobadas en v1.2. Revisión conforme; aprobada en la Puerta 3b de MOD-002 (dcs, 2026-12-18). |

Revisión de conformidad del designer (2026-12-17, versión 1.1): se añaden los
pares de contraste sobre `--captcha-surface` usados por el widget CAPTCHA
(`#221c35`/`#fbfbfb` y `#3b2e8c`/`#fbfbfb`); no cambian tokens ni dirección.
Revisión de conformidad (2026-12-17, versión 1.2): **conforme**, sin `F-n`
abiertas; Puerta 3b aprobada por el propietario (`dcs`, 2026-12-17).

Revisión de conformidad (2026-12-18, depósito MOD-002): **conforme**, sin `F-n`
abiertas. Los prototipos `login.html` y `root.html` usan únicamente los tokens de
este sistema; no introducen pares de contraste nuevos. La v1.3 solo documenta
los componentes nuevos en la tabla de componentes, sin alterar tokens ni
pantallas de MOD-001. Puerta 3b de MOD-002 aprobada por el propietario (`dcs`,
2026-12-18).
