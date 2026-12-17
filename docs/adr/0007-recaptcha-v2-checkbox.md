# ADR 0007: reCAPTCHA v2 «No soy un robot» como variante de CAPTCHA

- **Estado:** Aceptado — Puerta 3a, 2026-12-17
- **Fecha:** 2026-12-17
- **Contexto:** `SPEC-001` (REQ-007, REQ-017, CA-1, CA-9), `MOD-001`; decisión P-5
  del propietario: proveedor Google reCAPTCHA, versión/variante a concretar en
  Fase 3; RT-4 y REQ-017 exigen validación obligatoria en servidor.

## Decisión

Se adopta **Google reCAPTCHA v2 con casilla «No soy un robot»** (`g-recaptcha`).

- El cliente muestra el widget con la clave pública de sitio
  (`VITE_RECAPTCHA_SITE_KEY`) y envía el token obtenido en el campo
  `captchaToken` del alta.
- El servidor **siempre** verifica el token contra
  `https://www.google.com/recaptcha/api/siteverify` mediante `POST`
  (`secret`, `response` y, si está disponible, `remoteip`), usando `fetch`
  nativo de Node.js y un timeout configurable (5 s por defecto).
- La petición sin token, con token vacío o con token rechazado/expirado/ya usado
  según la respuesta del proveedor se rechaza en el servidor; la validación en
  el navegador no es suficiente.
- Fail-closed: si el proveedor no responde o responde con error, no se crea la
  cuenta. Se distingue el fallo de validación (`CAPTCHA_INVALID` → 422) del
  proveedor no disponible (`CAPTCHA_UNAVAILABLE` → 503).
- La clave secreta (`RECAPTCHA_SECRET_KEY`) solo existe en el servidor, se
  valida al arranque y nunca se registra en logs.

## Alternativas consideradas

| Opción | Por qué no |
|---|---|
| reCAPTCHA v3 (invisible por puntuación) | No hay interacción explícita que el usuario «resuelva» y el resultado es un score con umbral que hay que calibrar; encaja peor con el comportamiento descrito («resuelve el CAPTCHA», «aunque el cliente hubiera marcado el CAPTCHA como superado») y con CA-9 |
| reCAPTCHA v2 invisible | Sigue siendo v2, pero la casilla visible es más predecible para accesibilidad y para la prueba manual; el propietario pidió una variante concreta y esta es la más sencilla de verificar |
| reCAPTCHA Enterprise | Añade configuración de proyecto, facturación y API propias sin necesidad funcional en v1 |
| CAPTCHA propio o proveedor alternativo | Contradice la decisión P-5 (Google reCAPTCHA) y añade un desarrollo de seguridad no requerido |

## Consecuencias

- Positivas: verificación explícita y fácil de probar; el widget v2 ofrece reto
  alternativo (audio) para accesibilidad; no añade dependencias al backend
  (`fetch` nativo); el contrato expone un único campo `captchaToken`.
- Negativas asumidas: dependencia externa de Google (disponibilidad y latencia);
  el script del widget es un recurso externo que condiciona la CSP; hay que
  gestionar claves por entorno; en pruebas no se usa el verificador real.
- Riesgo residual: indisponibilidad de Google deja el registro fuera de servicio
  (fail-closed, preferible a saltarse el CAPTCHA); el widget introduce un
  tercero con implicaciones de privacidad que deben documentarse en la política
  del sitio; la versión v2 puede ser retirada en el futuro.
- Cuándo se revisa: si Google deprecia reCAPTCHA v2, si la accesibilidad del
  widget resulta insuficiente o si se necesita una evaluación de riesgo sin
  interacción.
