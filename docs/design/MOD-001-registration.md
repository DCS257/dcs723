# Diseño funcional: MOD-001 — Módulo de Registro

- **Módulo:** MOD-001
- **Especificación:** `SPEC-001` (aprobada, Puerta 2, 2026-12-17; ampliada el 2026-12-17 con REQ-021, RB-7, US-005, CA-22 y CA-1 ajustado)
- **Arquitectura:** `docs/architecture/MOD-001-registration.md`
- **Contrato:** `packages/contracts/openapi.yaml` (0.3.0)
- **Aprobado por:** dcs · **Fecha:** 2026-12-17 (Puerta 3a)
- **Puerta 3b (UX/UI):** aprobada por **dcs** · **Fecha:** 2026-12-17; prototipos v1.2 en `docs/design/prototypes/` revisados **conforme** por el designer. Este documento no fija apariencia.

> Fuentes: `specs/SPEC-001-registration.md`, `docs/requirements/MOD-001-registration.md`,
> `docs/requirements/reglas-transversales.md`, `docs/requirements/glosario.md`,
> `docs/architecture/MOD-001-registration.md`, `packages/contracts/openapi.yaml`,
> `docs/plan/SPEC-001.md`. Objetivo de accesibilidad: WCAG 2.1 AA
> (`docs/constitution.md` §13).
>
> Incorpora las resoluciones del propietario (dcs, 2026-12-17) de la Fase 3a:
> **D-1** traducción de errores por `(error.code, detail.code)`; **D-2** rutas
> frontend `/register`, `/confirm-email?token=<token>` y `/login`; **D-3** idioma
> obligatorio `language` (`es`/`en`) con correo de confirmación en ese idioma
> (REQ-021, RB-7, US-005; CA-1, CA-22); **D-4** cerrada como estado de UI ya
> cubierto.

## Pantallas

| Pantalla | Actor | Criterios que sirve | Datos que necesita |
|---|---|---|---|
| **P-01 · Registro de usuario** (formulario de alta, ruta `/register`) | Visitante | CA-1, CA-2, CA-3, CA-4, CA-5, CA-6, CA-7, CA-8, CA-9, CA-10, CA-14 (ausencia de reenvío), CA-17, CA-21, CA-22 (REQ-021, RB-7, US-005) | Campos `email`, `password`, `passwordConfirmation`, `language` (`es`/`en`, obligatorio), `captchaToken`; clave pública del widget reCAPTCHA (`VITE_RECAPTCHA_SITE_KEY`); reglas compartidas de correo, contraseña e idioma; resultado del envío (`201 {status}` o error del contrato con `error.code` y `details[].field` + `details[].code`) |
| **P-02 · Confirmación de correo** (ruta `/confirm-email?token=<token>`; incluye sus estados de resultado) | Usuario con cuenta `pendiente` (o cualquier persona que abra el enlace) | CA-11, CA-12, CA-13, CA-14 (ausencia de reenvío), CA-17 | Token opaco leído de la query `token` de la URL; resultado de `POST /api/v1/registrations/confirmations` (`200 {status}` o error del contrato) |
| **P-03 · Transición a Login** (destino `/login`, no es pantalla propia del módulo) | Usuario con cuenta recién activada | CA-11 | Solo destino de navegación a `/login` (MOD-002); no crea sesión |
| **C-01 · Correo de confirmación** (plantilla de correo saliente, no es pantalla web) | Usuario con cuenta `pendiente` | CA-1, CA-13, CA-14, CA-17, CA-22 | `email` del usuario; `confirmationUrl = <APP_PUBLIC_URL sin barra final>/confirm-email?token=<token URL-encoded>`; idioma `language` indicado en el alta (`es` o `en`) que selecciona la plantilla es/en |

Notas de inventario:

- No existe pantalla de administración ni de importación desde brókeres (CA-18, CA-20: ausencia deliberada, no se crea pantalla).
- No existe pantalla ni control de reenvío del correo de confirmación (CA-14, REQ-010, RB-4).
- No hay pantalla de «lista vacía»: el módulo no muestra listados. Los estados vacíos aplican solo a campos vacíos del formulario y a la ausencia de token en la URL de confirmación.
- No se inicia sesión ni se crea sesión; la transición a Login es navegación normal a `/login`, no un estado autenticado (CA-1, CA-11, REQ-019, P-8).
- El idioma de la interfaz (español/inglés) aplica a P-01, P-02 y C-01 (CA-17, RT-8); el selector global de idioma de la plataforma queda fuera del alcance de este módulo. El campo `language` de P-01 es un campo del formulario de registro, obligatorio, y determina el idioma del correo C-01 (REQ-021, RB-7, US-005).

## Estados por pantalla

### P-01 · Registro de usuario (`/register`)

| Estado | Descripción |
|---|---|
| **Inicial** | Formulario vacío: correo, contraseña (oculta), confirmación (ocultas ambas con control único de mostrar), selector de idioma obligatorio sin opción seleccionada (opciones `es` y `en`), CAPTCHA v2 «No soy un robot» sin resolver y botón «Registrarme» habilitado. Sin mensajes de error. |
| **Validación en cliente (sin envío)** | Al salir de un campo o al intentar enviar con datos inválidos: errores de campo bajo cada campo afectado (correo, contraseña, confirmación, idioma, CAPTCHA ausente), resumen de errores si hay más de uno y foco en el primer campo inválido. No se llama a la API si falla la validación compartida de correo/contraseña/confirmación/idioma o si falta token de CAPTCHA. |
| **Carga (envío)** | Tras enviar con datos válidos: botón deshabilitado y con texto «Creando cuenta…»; controles no editables o en solo lectura; estado anunciado en región viva (`aria-live="polite"`); se espera la respuesta del servidor (incluye verificación del CAPTCHA en servidor). |
| **Error de campo — idioma** | Si el campo queda vacío o llega `422 VALIDATION_ERROR` con `field: body.language` (`code: LANGUAGE_INVALID`, o `REQUIRED_FIELD`/`INVALID_FIELD` para ese campo): error de campo asociado al selector de idioma (`err-language-invalid`); no se crea cuenta. |
| **CAPTCHA — sin resolver / pendiente** | Widget visible sin marcar. Si se intenta enviar sin token: error de CAPTCHA asociado al bloque del widget y foco en él. |
| **CAPTCHA — superado en cliente** | El widget muestra la verificación superada, pero el envío sigue sometido a validación en servidor (CA-9). |
| **CAPTCHA — expirado / rechazado por servidor** | Respuesta `422 VALIDATION_ERROR` con detalle `field: body.captchaToken`, `code: CAPTCHA_INVALID`: mensaje de CAPTCHA bajo el widget; el widget se reinicia para obtener un token nuevo; la cuenta no se crea. |
| **CAPTCHA — no disponible (servidor)** | Respuesta `503 CAPTCHA_UNAVAILABLE`: alerta general de error de verificación de CAPTCHA; los datos del formulario se conservan; el usuario puede reintentar. |
| **CAPTCHA — no carga en cliente** | Si el script/widget de reCAPTCHA no carga o falla: mensaje visible en la zona del CAPTCHA con instrucción de recargar o reintentar más tarde; el envío queda bloqueado mientras no haya widget. (D-4: estado de UI cubierto, sin código de API propio.) |
| **CAPTCHA — alternativa accesible** | El widget v2 ofrece su alternativa de verificación (desafío de audio/accesible) y estado anunciado; el registro es completable solo con teclado. |
| **Error de campo (servidor)** | Respuesta `422 VALIDATION_ERROR` con `details`: cada `field` se mapea al campo correspondiente (`body.email`, `body.password`, `body.passwordConfirmation`, `body.language`, `body.captchaToken`) y el mensaje se elige traduciendo por `(error.code, detail.code)`; se marca `aria-invalid` y `aria-describedby`; foco en el primer campo con error. |
| **Error general — registro rechazado (correo ya existente, `pending` o `active`)** | Respuesta `409 REGISTRATION_REJECTED` (`details: []`): alerta general con mensaje genérico idéntico para ambos estados, sin asociar al campo correo y sin detalles que revelen existencia; no se crea cuenta ni se reenvía confirmación. |
| **Error general — límite de intentos** | Respuesta `429 RATE_LIMIT_EXCEEDED` (cabecera `Retry-After`): alerta general de demasiados intentos; no se crea cuenta. |
| **Error general — fallo de envío del correo** | Respuesta `503 EMAIL_DELIVERY_FAILED`: alerta general que indica que no se creó ninguna cuenta y que puede reintentarse; el alta quedó compensada; los datos se conservan para reintentar. |
| **Error general — red / 400 / 500** | Fallo de conexión: alerta general de conexión. `400 BAD_REQUEST` o `500 INTERNAL_ERROR`: alerta general de error inesperado; nunca se muestran trazas ni detalles internos. |
| **Éxito** | Respuesta `201 {status:"pending"}`: se sustituye el formulario por el panel de éxito («Revisa tu correo» + instrucciones + nota de que no hay reenvío). No se crea sesión; no se redirige automáticamente. |
| **Vacío** | No aplica como estado de pantalla. Aplica a campos vacíos: al enviar, cada campo obligatorio vacío (correo, contraseña, confirmación, idioma) muestra su error de campo. |

### P-02 · Confirmación de correo (`/confirm-email?token=<token>`)

| Estado | Descripción |
|---|---|
| **Inicial (token presente en la URL)** | Pantalla de confirmación con explicación y botón «Confirmar mi correo». No se invoca la API hasta que el usuario pulsa el botón (evita que un prefetch o precarga consuma el token de un solo uso; el endpoint es `POST`). |
| **Inicial sin token / token inválido en URL (vacío o > 256 caracteres)** | Estado de enlace no válido directamente, sin llamar a la API. |
| **Carga** | Tras pulsar el botón: botón deshabilitado con texto «Confirmando tu correo…»; estado anunciado en región viva; se espera `POST /api/v1/registrations/confirmations`. |
| **Éxito** | Respuesta `200 {status:"active"}`: panel «Correo confirmado» con «Tu cuenta está activa. Inicia sesión para continuar.» y enlace/botón «Ir a iniciar sesión» (P-03, `/login`). No se inició sesión ni se creó cookie. |
| **Enlace ya utilizado** | Respuesta `409 CONFIRMATION_TOKEN_ALREADY_USED`: panel «Enlace ya utilizado» con indicación de iniciar sesión si ya confirmó y nota de que no se puede solicitar reenvío. La cuenta no cambia de estado. |
| **Enlace no válido** | Respuesta `404 CONFIRMATION_TOKEN_INVALID` (o token ausente/malformado en URL): panel «Enlace no válido» con nota de que no se puede solicitar reenvío. La cuenta, si existe, no cambia de estado. |
| **Error de red / 400 / 500** | Alerta general de error con botón «Reintentar» que repite la confirmación con el mismo token mientras siga en la URL. |
| **Vacío** | No aplica (pantalla de acción única). El token ausente se trata como «Enlace no válido». |

### P-03 · Transición a Login (`/login`)

| Estado | Descripción |
|---|---|
| **Inicial / único** | Enlace o botón «Ir a iniciar sesión» (destino `/login`) visible en el éxito y enlace ya utilizado de P-02, y enlace «Inicia sesión» (`/login`) en P-01. Navega a la pantalla de Login de MOD-002 sin pasar datos de sesión. |

### C-01 · Correo de confirmación

| Estado | Descripción |
|---|---|
| **Envío correcto (plantilla `es`)** | Si el alta se envió con `language: "es"`, el servidor envía el correo con los textos `mail-*` en español, el asunto en español y el enlace a `<APP_PUBLIC_URL>/confirm-email?token=<token>`. |
| **Envío correcto (plantilla `en`)** | Si el alta se envió con `language: "en"`, el servidor envía el correo con los textos `mail-*` en inglés, el asunto en inglés y el mismo formato de enlace. |
| **Envío fallido** | No llega al usuario; el servidor compensa el alta y P-01 muestra el error de fallo de envío (CA-21). En pantalla no hay estado de correo. |

## Textos literales

Los textos se definen en español (es) e inglés (en) porque la interfaz del módulo
debe estar disponible en ambos idiomas (CA-17, REQ-014, RT-8). Los textos que
verifican un `CA` son literales y no copy provisional.

**Regla de traducción de errores (D-1):** la interfaz **no** muestra el texto libre
`error.message` ni `detail.message` del servidor. Traduce por
`(error.code, detail.code)` usando las claves de esta tabla; si un detalle no
tiene clave específica, aplica el mapeo de respaldo de la tabla «Mapeo de errores
del contrato a textos» que sigue.

| Clave | Español (es) | English (en) | Dónde aparece | Criterio que verifica |
|---|---|---|---|---|
| `reg-title` | Crear una cuenta | Create an account | P-01, encabezado | CA-1 |
| `reg-intro` | Regístrate con tu correo electrónico y una contraseña. | Sign up with your email address and a password. | P-01, bajo el encabezado | CA-1 |
| `reg-email-label` | Correo electrónico | Email address | P-01, etiqueta del campo | CA-2 |
| `reg-email-hint` | Se usa tal cual lo escribes: sin espacios y distinguiendo mayúsculas y minúsculas. | Used exactly as typed: no spaces and case-sensitive. | P-01, ayuda del campo correo | CA-5 |
| `reg-password-label` | Contraseña | Password | P-01, etiqueta del campo | CA-6 |
| `reg-password-hint` | Entre 8 y 15 caracteres, con al menos una mayúscula, una minúscula, un número y un símbolo ASCII (por ejemplo, ! @ # $). | 8 to 15 characters, with at least one uppercase letter, one lowercase letter, one number and an ASCII symbol (for example, ! @ # $). | P-01, ayuda del campo contraseña | CA-6 |
| `reg-confirm-label` | Confirmar contraseña | Confirm password | P-01, etiqueta del campo | CA-7 |
| `reg-show-password` | Mostrar contraseñas | Show passwords | P-01, control de mostrar/ocultar (estado no pulsado) | CA-8 |
| `reg-hide-password` | Ocultar contraseñas | Hide passwords | P-01, control de mostrar/ocultar (estado pulsado) | CA-8 |
| `reg-language-label` | Idioma | Language | P-01, etiqueta del selector de idioma | CA-22, REQ-021, RB-7 |
| `reg-language-placeholder` | Selecciona un idioma | Select a language | P-01, opción vacía inicial del selector | CA-22 |
| `reg-language-option-es` | Español (es) | Español (es) | P-01, opción del selector con valor `es` | CA-22 |
| `reg-language-option-en` | English (en) | English (en) | P-01, opción del selector con valor `en` | CA-22 |
| `reg-language-hint` | El correo de confirmación se enviará en este idioma. | The confirmation email will be sent in this language. | P-01, ayuda del selector de idioma | CA-1, CA-22, REQ-021 |
| `reg-captcha-label` | Verificación de seguridad | Security check | P-01, zona del CAPTCHA | CA-9 |
| `reg-captcha-load-error` | No se pudo cargar el CAPTCHA. Recarga la página o inténtalo de nuevo más tarde. | The CAPTCHA could not be loaded. Reload the page or try again later. | P-01, zona del CAPTCHA si el widget no carga | CA-9 |
| `reg-captcha-missing` | Marca la casilla del CAPTCHA para continuar. | Complete the CAPTCHA to continue. | P-01, error de campo CAPTCHA al enviar sin token | CA-9 |
| `reg-submit` | Registrarme | Sign up | P-01, botón de envío | CA-1 |
| `reg-submit-loading` | Creando cuenta… | Creating account… | P-01, botón durante la carga | CA-1 |
| `reg-has-account` | ¿Ya tienes cuenta? | Already have an account? | P-01, pie del formulario | CA-3 |
| `reg-login-link` | Inicia sesión | Log in | P-01, pie del formulario (destino `/login`); P-02, estados de error | CA-3, CA-11 |
| `err-summary-title` | Revisa los datos del formulario: | Check the form data: | P-01, resumen de errores | CA-2, CA-6, CA-7, CA-9, CA-22 |
| `err-email-required` | Introduce tu correo electrónico | Enter your email address | P-01, error del campo correo vacío (`REQUIRED_FIELD`) | CA-2 |
| `err-email-invalid` | El formato del correo no es válido | The email address format is invalid | P-01, error del campo correo (`INVALID_EMAIL_FORMAT`) | CA-2 |
| `err-password-required` | Introduce una contraseña | Enter a password | P-01, error del campo contraseña vacío (`REQUIRED_FIELD`) | CA-6 |
| `err-password-policy` | La contraseña no cumple la política | The password does not meet the policy | P-01, error del campo contraseña (`PASSWORD_POLICY`) | CA-6 |
| `err-password-confirm-required` | Confirma tu contraseña | Confirm your password | P-01, error del campo confirmación vacío (`REQUIRED_FIELD`) | CA-7 |
| `err-password-mismatch` | La confirmación de contraseña no coincide | The password confirmation does not match | P-01, error del campo confirmación (`PASSWORD_CONFIRMATION_MISMATCH`) | CA-7 |
| `err-language-invalid` | Selecciona un idioma válido (español o inglés) | Select a valid language (Spanish or English) | P-01, error del selector de idioma (`LANGUAGE_INVALID`, o `REQUIRED_FIELD`/`INVALID_FIELD` en `body.language`) | CA-22, REQ-021, RB-7 |
| `err-captcha-invalid` | El CAPTCHA no es válido o ha caducado. Vuelve a intentarlo. | The CAPTCHA is invalid or has expired. Please try again. | P-01, error bajo el widget CAPTCHA (`CAPTCHA_INVALID` o `REQUIRED_FIELD` en `body.captchaToken`) | CA-9 |
| `err-field-invalid` | El valor introducido no es válido | The value entered is not valid | P-01, respaldo para `INVALID_FIELD` u otro detalle sin clave específica en campo identificado | CA-2, CA-6, CA-7, CA-9, CA-22 |
| `err-registration-rejected` | No se pudo completar el registro | Registration could not be completed | P-01, alerta general en 409 (`REGISTRATION_REJECTED`), idéntica para cuenta `active` y `pending`; **no** se asocia al campo correo | CA-3, CA-4 |
| `err-rate-limit` | Demasiados intentos. Inténtalo de nuevo más tarde | Too many attempts. Please try again later. | P-01, alerta general en 429 (`RATE_LIMIT_EXCEEDED`) | CA-10 |
| `err-email-delivery` | No se pudo completar el registro. No se ha creado ninguna cuenta; inténtalo de nuevo. | Registration could not be completed. No account has been created; please try again. | P-01, alerta general en 503 (`EMAIL_DELIVERY_FAILED`) | CA-21 |
| `err-captcha-unavailable` | No se pudo verificar el CAPTCHA. Inténtalo de nuevo | The CAPTCHA could not be verified. Please try again. | P-01, alerta general en 503 (`CAPTCHA_UNAVAILABLE`) | CA-9 |
| `err-network` | No se pudo conectar con el servidor. Comprueba tu conexión e inténtalo de nuevo. | Could not connect to the server. Check your connection and try again. | P-01 y P-02, alerta general ante fallo de red | CA-1, CA-11 |
| `err-generic` | Ha ocurrido un error inesperado. Inténtalo de nuevo más tarde. | An unexpected error occurred. Please try again later. | P-01 y P-02, alerta general en 400/500 (`BAD_REQUEST`/`INTERNAL_ERROR`) y respaldo de error no mapeado | CA-1, CA-11 |
| `reg-success-title` | Revisa tu correo | Check your email | P-01, panel de éxito | CA-1 |
| `reg-success-body` | Te hemos enviado un correo de confirmación en el idioma seleccionado. Abre el enlace para activar tu cuenta. El enlace no caduca y solo puede usarse una vez. | We have sent you a confirmation email in the selected language. Open the link to activate your account. The link does not expire and can only be used once. | P-01, panel de éxito | CA-1, CA-13, CA-22 |
| `reg-success-no-resend` | Si no lo recibes, revisa tu carpeta de spam. No es posible reenviar el correo de confirmación. | If you cannot find it, check your spam folder. The confirmation email cannot be resent. | P-01, panel de éxito | CA-14 |
| `conf-title` | Confirmación de correo | Email confirmation | P-02, encabezado | CA-11 |
| `conf-intro` | Pulsa el botón para confirmar tu correo y activar tu cuenta. | Select the button to confirm your email and activate your account. | P-02, estado inicial con token | CA-11 |
| `conf-submit` | Confirmar mi correo | Confirm my email | P-02, botón | CA-11 |
| `conf-loading` | Confirmando tu correo… | Confirming your email… | P-02, estado de carga | CA-11 |
| `conf-success-title` | Correo confirmado | Email confirmed | P-02, resultado 200 | CA-11 |
| `conf-success-body` | Tu cuenta está activa. Inicia sesión para continuar. | Your account is active. Log in to continue. | P-02, resultado 200 | CA-11 |
| `conf-success-login` | Ir a iniciar sesión | Go to log in | P-02, resultado 200 (destino `/login`, P-03) | CA-11 |
| `conf-already-used-title` | Enlace ya utilizado | Link already used | P-02, resultado 409 | CA-12 |
| `conf-already-used-body` | El enlace de confirmación ya fue utilizado. Si ya confirmaste tu cuenta, inicia sesión. | The confirmation link has already been used. If you already confirmed your account, log in. | P-02, resultado 409 | CA-12 |
| `conf-invalid-title` | Enlace no válido | Invalid link | P-02, resultado 404 o token ausente/malformado | CA-12 |
| `conf-invalid-body` | El enlace de confirmación no es válido. | The confirmation link is not valid. | P-02, resultado 404 o token ausente/malformado | CA-12 |
| `conf-no-resend` | No es posible solicitar un nuevo correo de confirmación. | A new confirmation email cannot be requested. | P-02, estados de enlace ya utilizado y no válido | CA-14 |
| `conf-retry` | Reintentar | Try again | P-02, error de red/400/500 | CA-11 |
| `mail-subject-es` | Confirma tu correo en DCSTrader | — | C-01, asunto cuando `language = "es"` | CA-1, CA-22 |
| `mail-subject-en` | — | Confirm your email on DCSTrader | C-01, asunto cuando `language = "en"` | CA-1, CA-22 |
| `mail-greeting-es` | Hola: | — | C-01, saludo del cuerpo en español | CA-1 |
| `mail-greeting-en` | — | Hello, | C-01, saludo del cuerpo en inglés | CA-1 |
| `mail-body-es` | Has creado una cuenta en DCSTrader con este correo. Para activarla, abre este enlace: {{confirmationUrl}} El enlace no caduca y solo puede usarse una vez. Si no has solicitado esta cuenta, ignora este correo. | — | C-01, cuerpo cuando `language = "es"` | CA-1, CA-13, CA-22 |
| `mail-body-en` | — | You have created a DCSTrader account with this email address. To activate it, open this link: {{confirmationUrl}} The link does not expire and can only be used once. If you did not request this account, ignore this email. | C-01, cuerpo cuando `language = "en"` | CA-1, CA-13, CA-22 |
| `mail-link-text-es` | Confirmar mi correo | — | C-01, texto visible del enlace en español | CA-1 |
| `mail-link-text-en` | — | Confirm my email | C-01, texto visible del enlace en inglés | CA-1 |
| `mail-no-password-es` | Por seguridad, este correo nunca incluye tu contraseña. | — | C-01, nota final del cuerpo en español | REQ-010, REQ-015 (no incluir secretos) |
| `mail-no-password-en` | — | For your security, this email never includes your password. | C-01, nota final del cuerpo en inglés | REQ-010, REQ-015 (no incluir secretos) |

### Mapeo de errores del contrato a textos

La UI elige el texto por `(error.code, detail.code)`. Nunca usa `message` como
clave ni lo muestra tal cual.

| Nivel | Código | Campo/condición | Clave de texto / comportamiento |
|---|---|---|---|
| Detalle (`details[].code`) | `INVALID_EMAIL_FORMAT` | `body.email` | `err-email-invalid` en el campo correo |
| Detalle | `PASSWORD_POLICY` | `body.password` | `err-password-policy` en el campo contraseña |
| Detalle | `PASSWORD_CONFIRMATION_MISMATCH` | `body.passwordConfirmation` | `err-password-mismatch` en el campo confirmación |
| Detalle | `CAPTCHA_INVALID` | `body.captchaToken` | `err-captcha-invalid` bajo el widget CAPTCHA |
| Detalle | `LANGUAGE_INVALID` | `body.language` | `err-language-invalid` en el campo idioma |
| Detalle | `REQUIRED_FIELD` | `body.email` / `body.password` / `body.passwordConfirmation` / `body.language` / `body.captchaToken` | `err-email-required` / `err-password-required` / `err-password-confirm-required` / `err-language-invalid` / `err-captcha-missing` en el campo correspondiente |
| Detalle | `INVALID_FIELD` | Campo identificado en `field` | `err-field-invalid` en el campo correspondiente (o clave específica si existe para ese campo) |
| Detalle | `UNEXPECTED_FIELD` | Campo inesperado | No debe ocurrir desde la UI; si llega, `err-generic` en alerta general |
| General (`error.code`) | `VALIDATION_ERROR` | Cualquiera con `details` | Se procesan los `details` como ya indicado; si un detalle falta o es desconocido, se aplica el campo/`err-field-invalid`, y si no hay campo, `err-generic` en alerta general |
| General | `REGISTRATION_REJECTED` | `details: []` | `err-registration-rejected` en alerta general (sin revelar existencia) |
| General | `RATE_LIMIT_EXCEEDED` | `Retry-After` disponible | `err-rate-limit` en alerta general |
| General | `EMAIL_DELIVERY_FAILED` | `details: []` | `err-email-delivery` en alerta general |
| General | `CAPTCHA_UNAVAILABLE` | `details: []` | `err-captcha-unavailable` en alerta general |
| General | `CONFIRMATION_TOKEN_INVALID` | P-02 | `conf-invalid-title` + `conf-invalid-body` |
| General | `CONFIRMATION_TOKEN_ALREADY_USED` | P-02 | `conf-already-used-title` + `conf-already-used-body` |
| General | `BAD_REQUEST` / `INTERNAL_ERROR` | Cualquiera | `err-generic` en alerta general |
| Red | Fallo de conexión | Sin respuesta HTTP | `err-network` en alerta general |

## Accesibilidad

Objetivo: **WCAG 2.1 AA** (`docs/constitution.md` §13). Los pares concretos de
color se declaran en `docs/design/prototypes/system.md` en la Puerta 3b.

- **Foco:**
  - P-01: al cargar, el foco se sitúa en el encabezado de la pantalla o en el campo
    «Correo electrónico»; al enviar con errores de campo, el foco va al primer
    campo inválido (o al resumen de errores si hay varios, con enlaces a cada
    campo); al recibir una alerta general, el foco se mueve al contenedor de la
    alerta si no hay un campo al que corresponda. Tras el éxito, el foco va al
    encabezado «Revisa tu correo».
  - P-02: al cargar, foco en el encabezado; al pasar a resultado, foco en el
    encabezado del resultado.
  - Foco visible en todos los controles interactivos, con indicador que no
    desaparezca por `outline: none` arbitrario; no hay trampas de foco.
- **Etiquetas:**
  - Cada campo tiene `<label>` asociado explícitamente (`for`/`id`): correo,
    contraseña, confirmación, idioma, control de mostrar/ocultar y CAPTCHA
    (etiqueta/leyenda de la zona).
  - Los textos de ayuda (`reg-email-hint`, `reg-password-hint`,
    `reg-language-hint`) se asocian con `aria-describedby`.
  - El selector de idioma tiene `<label>` (`reg-language-label`), opción vacía
    inicial (`reg-language-placeholder`) y opciones con valor `es` y `en`
    (`reg-language-option-es`, `reg-language-option-en`); su error se asocia al
    campo con `aria-describedby` y `aria-invalid="true"`.
  - Cada error de campo se asocia al campo con `aria-describedby` y marca el campo
    con `aria-invalid="true"`; el error no se comunica solo por color (texto e
    icono/indicador textual).
  - El mensaje de error general se asocia con `aria-describedby` al bloque de
    campos cuando aplique, sin sustituir la etiqueta de ningún campo.
  - El campo de CAPTCHA lleva etiqueta/leyenda (`reg-captcha-label`) y su mensaje
    de error se asocia a la zona del widget.
  - El control de mostrar/ocultar contraseña tiene nombre accesible que cambia
    entre «Mostrar contraseñas» y «Ocultar contraseñas», con `aria-pressed` para
    anunciar el estado; afecta a contraseña y confirmación a la vez (CA-8).
- **Contraste (ratios objetivo WCAG AA):**
  - Texto normal: ≥ 4,5:1 sobre su fondo.
  - Texto grande (≥ 18,66 px negrita o ≥ 24 px normal): ≥ 3:1.
  - Componentes de interfaz, bordes de campos, controles, estados de foco e
    iconos informativos: ≥ 3:1.
  - Los mensajes de error, éxito y alerta cumplen el ratio de texto normal contra
    su fondo y no dependen del color.
  - Los pares concretos de color del tema claro y del tema oscuro (si existe) se
    documentan en `docs/design/prototypes/system.md`; el tema oscuro no hereda
    pares del claro.
- **Teclado:**
  - Recorrido completo con `Tab`/`Shift+Tab`: correo → contraseña → mostrar/ocultar
    contraseñas → confirmación → idioma → CAPTCHA (widget y alternativa accesible)
    → botón «Registrarme» → enlace «Inicia sesión».
  - Activación con `Enter`/`Espacio` en botones, control de mostrar/ocultar,
    selector de idioma, casilla del CAPTCHA y enlaces.
  - En P-02: botón «Confirmar mi correo» y enlace «Ir a iniciar sesión» alcanzables
    por teclado.
  - El widget de reCAPTCHA v2 permite completar el desafío sin ratón y ofrece su
    alternativa accesible (desafío de audio); si el widget es externo, el módulo
    no lo sustituye por un control no accesible.
  - Sin scroll horizontal a 320 px; objetivos interactivos ≥ 44×44 px; se respeta
    `prefers-reduced-motion`.
- **Anuncios (lectores de pantalla):**
  - Resumen de errores de validación en región viva con `role="alert"`.
  - Alertas generales (409, 429, 503, red, 400/500) en `role="alert"`.
  - Estado de carga del envío (P-01) y de la confirmación (P-02) en región viva
    `aria-live="polite"`/`role="status"`.
  - Resultado de éxito de P-01 y resultado de P-02 (éxito, enlace ya utilizado,
    enlace no válido) anunciados con `role="status"` al enfocarse el encabezado.
  - Estado del CAPTCHA (cargado, superado, expirado, no disponible, no cargado),
    del selector de idioma y del control de mostrar/ocultar anunciados al cambiar.
  - El atributo `lang` del documento y de los textos cambia entre `es` y `en`
    según el idioma activo (CA-17).
- **Formulario:**
  - Sin validación basada solo en color; todos los campos obligatorios se
    identifican como tales.
  - No se recorta ni normaliza el valor del correo introducido (se conserva tal
    cual para enviarlo, CA-5); no se aplica `trim` automático.
  - El idioma se envía como `language: "es"` o `"en"` exactamente como valor
    seleccionado; si no hay selección, la validación de cliente muestra
    `err-language-invalid` y no se envía. El servidor sigue validando `language`
    (CA-22).
  - Los datos ya introducidos (correo, idioma seleccionado) se conservan tras un
    error, salvo el token de CAPTCHA, que se renueva al reiniciar el widget.

## Componentes

No existe ningún componente reutilizable en `apps/web` hoy (solo el punto de
entrada base de la aplicación). Esta lista es funcional; el sistema visual y los
componentes concretos de React se definen en la Puerta 3b y se implementan en
Fase 5.

- **Reutilizados:** ninguno existente. La plataforma deberá aportar (a nivel de
  aplicación, no de este módulo) el contenedor de página/idioma y el destino de
  Login (MOD-002, ruta `/login`).
- **Nuevos (funcionales):**
  - Contenedor de pantalla pública con encabezado y cambio de idioma (a nivel de
    aplicación).
  - Formulario de registro con campos de correo, contraseña, confirmación y
    selector de idioma obligatorio (`es`/`en`).
  - Campo de contraseña con control de mostrar/ocultar compartido para ambos
    campos (CA-8).
  - Bloque de CAPTCHA v2 con estados de carga, error de carga, sin resolver,
    superado, expirado y rechazo del servidor, y con alternativa accesible.
  - Resumen de errores de formulario y mensaje de error de campo asociado.
  - Alerta general de formulario (región viva) para errores de servidor y red.
  - Panel de éxito de registro y panel de resultado de confirmación (éxito, ya
    utilizado, no válido, error con reintento).
  - Componente de enlace/botón de navegación a Login (`/login`).
  - Servicio de API del módulo (sin `fetch` en componentes) que consume
    `POST /api/v1/registrations` y `POST /api/v1/registrations/confirmations`,
    adaptador de validación compartida de correo/contraseña/idioma y traductor de
    errores por `(error.code, detail.code)`.
  - Plantilla de correo de confirmación (C-01) con versiones es/en y enlace
    `<APP_PUBLIC_URL sin barra final>/confirm-email?token=<token URL-encoded>`.

## Datos que condicionan la API

| Pantalla / artefacto | Datos necesarios | Origen / contrato | Estado |
|---|---|---|---|
| P-01 | `email`, `password`, `passwordConfirmation`, `language` (`es`/`en`, obligatorio), `captchaToken` | `RegisterUserRequest` en `openapi.yaml` (0.3.0) | Cubierto |
| P-01 | Resultado de éxito `status: pending` | `201` `RegistrationCreatedResponse` | Cubierto |
| P-01 | Errores de campo con `field`, `code` estable y mensaje | `422 VALIDATION_ERROR` + `details` (`field`, `code`, `message`); enum de `ErrorDetail.code`: `INVALID_EMAIL_FORMAT`, `PASSWORD_POLICY`, `PASSWORD_CONFIRMATION_MISMATCH`, `CAPTCHA_INVALID`, `LANGUAGE_INVALID`, `REQUIRED_FIELD`, `INVALID_FIELD`, `UNEXPECTED_FIELD` | Cubierto: la UI traduce por `(error.code, detail.code)` sin depender de `message` (D-1 resuelta) |
| P-01 | Rechazo de correo existente genérico, sin detalles | `409 REGISTRATION_REJECTED`, `details: []` | Cubierto |
| P-01 | Límite de intentos y espera recomendada | `429 RATE_LIMIT_EXCEEDED` + cabecera `Retry-After` | Cubierto |
| P-01 | Fallo de envío del correo (alta compensada) | `503 EMAIL_DELIVERY_FAILED` | Cubierto |
| P-01 | CAPTCHA no disponible en servidor | `503 CAPTCHA_UNAVAILABLE` | Cubierto |
| P-01 | Error interno / petición mal formada | `500 INTERNAL_ERROR`, `400 BAD_REQUEST` | Cubierto |
| P-01 | Clave pública de reCAPTCHA | `VITE_RECAPTCHA_SITE_KEY` (entorno de build, no API) | Cubierto en arquitectura §11 |
| P-01 | Reglas de correo, contraseña e idioma, mismas que backend | Módulo puro compartido `packages/contracts` (ADR-0012; TASK-001) | Cubierto en arquitectura §2.2 |
| P-01 / P-02 / P-03 | Rutas frontend | `/register`, `/confirm-email?token=<token>`, `/login` (arquitectura §2.3) | Cubierto (D-2 resuelta) |
| P-02 | Token de confirmación de la URL | Query `token` de `/confirm-email?token=<token>`; `ConfirmEmailRequest.token` (minLength 1, maxLength 256) | Cubierto |
| P-02 | Resultado `status: active` | `200` `ConfirmEmailResponse` | Cubierto |
| P-02 | Token no válido | `404 CONFIRMATION_TOKEN_INVALID` | Cubierto |
| P-02 | Token ya utilizado | `409 CONFIRMATION_TOKEN_ALREADY_USED` | Cubierto |
| P-02 | Error interno / petición mal formada | `500 INTERNAL_ERROR`, `400 BAD_REQUEST` | Cubierto |
| P-03 | Destino de Login | Ruta `/login` (arquitectura §2.3) | Cubierto (D-2 resuelta) |
| C-01 | Enlace de confirmación con token | `<APP_PUBLIC_URL sin barra final>/confirm-email?token=<token URL-encoded>` (arquitectura §4.1 y §7.2) | Cubierto (D-2 resuelta) |
| C-01 | Idioma del correo (es/en) | `RegisterUserRequest.language` obligatorio (`es`/`en`); selecciona plantilla es/en | Cubierto (D-3 resuelta) |
| P-01/P-02/C-01 | Textos traducidos (es/en) | La UI traduce por `(error.code, detail.code)`; el correo usa la plantilla del idioma elegido | Cubierto (D-1 y D-3 resueltas) |

## Dudas y huecos

Todas las dudas de la Fase 3a quedan **resueltas**; no queda ninguna duda abierta.

| Id | Tema | Estado | Resolución | Fecha |
|---|---|---|---|---|
| D-1 | Mensajes de error e i18n | Resuelta | El contrato añade `code` estable obligatorio en `ErrorDetail` (enum de códigos de detalle) y la UI traduce por `(error.code, detail.code)` sin depender del texto de `message`. Ver «Mapeo de errores del contrato a textos». | dcs, 2026-12-17 |
| D-2 | Rutas del frontend | Resuelta | Rutas fijadas: `/register` (formulario), `/confirm-email?token=<token>` (confirmación) y `/login` (destino de Login); `confirmationUrl = <APP_PUBLIC_URL sin barra final>/confirm-email?token=<token URL-encoded>`. | dcs, 2026-12-17 |
| D-3 | Idioma del correo de confirmación | Resuelta | `language` es campo obligatorio del alta (`es`/`en`); P-01 lo recoge en un selector obligatorio (error `LANGUAGE_INVALID`), el contrato lo exige en `RegisterUserRequest` y C-01 se envía en ese idioma con plantillas es/en (REQ-021, RB-7, US-005; CA-1, CA-22). | dcs, 2026-12-17 |
| D-4 | CAPTCHA no cargado en cliente y expiración del widget | Resuelta (sin cambio de contrato) | Estado de UI ya cubierto en P-01 (mensaje de error de carga del widget y expiración local, bloqueando el envío); no requiere código de API propio. Retirada de dudas abiertas. | 2026-12-17 |

## Trazabilidad a criterios de aceptación

| CA | Representación en pantalla | Observación |
|---|---|---|
| CA-1 | P-01 campo idioma + éxito «Revisa tu correo»; C-01 en el idioma indicado | La creación en `pending`, tipo `trader`, hash y envío en el idioma son backend; la pantalla recoge `language` y muestra el resultado |
| CA-2 | P-01 error de campo correo (`err-email-invalid`) | Regla compartida frontend/backend |
| CA-3 | P-01 alerta general 409 (`err-registration-rejected`) | Mensaje genérico, no asociado al campo correo |
| CA-4 | P-01 alerta general 409, mismo texto que CA-3 | Idéntico para `pending` y `active`; sin reenvío |
| CA-5 | P-01 campo correo sin recorte; ayuda `reg-email-hint` | La comparación literal y el alta con mayúsculas distintas son backend; la UI conserva el valor tal cual |
| CA-6 | P-01 campo contraseña (`err-password-policy`) y ayuda de política | |
| CA-7 | P-01 campo confirmación (`err-password-mismatch`) | |
| CA-8 | P-01 control «Mostrar contraseñas»/«Ocultar contraseñas» | Alterna contraseña y confirmación a la vez |
| CA-9 | P-01 estados de CAPTCHA y error `err-captcha-invalid`/`err-captcha-unavailable` | El rechazo definitivo es del servidor |
| CA-10 | P-01 alerta general 429 (`err-rate-limit`) | |
| CA-11 | P-02 éxito «Correo confirmado» + enlace a `/login` (P-03) | Sin inicio de sesión automático |
| CA-12 | P-02 «Enlace ya utilizado» y «Enlace no válido» | Sin cambio de estado |
| CA-13 | Sin diferencia visual: P-02 acepta el token aunque sea antiguo; P-01 éxito indica «El enlace no caduca» | La ausencia de caducidad es del backend |
| CA-14 | Ausencia de control de reenvío en P-01 y P-02; literales `reg-success-no-resend`, `conf-no-resend`; C-01 no ofrece reenvío | |
| CA-15 | Sin representación en pantalla | Transporte HTTPS/HSTS; backend/verificación |
| CA-16 | Sin representación en pantalla | Almacenamiento de credenciales; backend/verificación |
| CA-17 | Todos los textos de P-01, P-02 y C-01 en es/en; `lang` correcto | |
| CA-18 | Sin representación en pantalla (no existe UI de administrador) | Tipo `trader` es backend; ausencia de administración es deliberada |
| CA-19 | Sin representación en pantalla | Pruebas de seguridad; verificación Fase 6 |
| CA-20 | Sin representación en pantalla (no existe UI de importación ni de operaciones) | Ausencia deliberada |
| CA-21 | P-01 alerta general 503 `err-email-delivery` | Indica que no se creó cuenta y permite reintentar |
| CA-22 | P-01 selector `language` obligatorio con `err-language-invalid`; C-01 en plantilla es/en según el idioma elegido; éxito menciona el idioma seleccionado | REQ-021, RB-7, US-005 |

Trazabilidad adicional: **REQ-021**, **RB-7** y **US-005** quedan cubiertos por
las pantallas P-01 (selector de idioma obligatorio), C-01 (plantilla es/en) y los
criterios **CA-1** y **CA-22**.

Criterios sin representación directa en pantalla (por ser de backend, seguridad
o verificación): CA-15, CA-16, CA-19; y parcialmente CA-1, CA-5, CA-13, CA-18,
CA-20 (su parte observable en UI sí está cubierta o su ausencia es deliberada,
según la tabla).
