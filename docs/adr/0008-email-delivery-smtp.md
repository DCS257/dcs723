# ADR 0008: Envío del correo de confirmación por SMTP con nodemailer

- **Estado:** Aceptado — Puerta 3a, 2026-12-17 (incluye aprobación de la
  dependencia nueva `nodemailer` conforme a la constitución §2.1 y §18)
- **Fecha:** 2026-12-17
- **Contexto:** `SPEC-001` (REQ-010, CA-1, CA-21), `MOD-001`; la constitución
  pide no introducir dependencias sin aprobación y el módulo necesita enviar un
  correo de confirmación y detectar su fallo para compensar el alta.

## Decisión

Se define el puerto `EmailSender` en `application/ports` y se implementa con
**SMTP genérico mediante el paquete `nodemailer`** en
`infrastructure/email/` (`NodemailerEmailSender`).

- Configuración solo por entorno: `SMTP_HOST`, `SMTP_PORT`, `SMTP_SECURE`
  (`starttls`/`implicit`), `SMTP_USER`, `SMTP_PASSWORD`, `MAIL_FROM`,
  `MAIL_TIMEOUT_MS` y `APP_PUBLIC_URL` (base del enlace de confirmación).
- El enlace de confirmación compone
  `<APP_PUBLIC_URL sin barra final>/confirm-email?token=<token URL-encoded>`,
  con la ruta frontend `/confirm-email` fijada por la decisión D-2; las otras
  rutas del módulo son `/register` y `/login`.
- El asunto y el cuerpo se renderizan en el idioma obligatorio recibido en el
  alta (`es` o `en`, REQ-021/RB-7), con plantillas del módulo; no se incluyen
  contraseñas ni secretos en logs.
- El adaptador no reintenta automáticamente: un fallo síncrono se propaga como
  error para que el caso de uso compense el alta y devuelva el error al usuario
  (ver ADR 0009). Los reintentos silenciosos podrían duplicar correos.
- Timeout de envío (10 s por defecto) y TLS obligatorio fuera de local
  (`requireTLS`/puerto seguro).
- La dependencia `nodemailer` se añade a `apps/api/package.json` con versión
  fijada en el lockfile y solo tras aprobarse este ADR.

## Alternativas consideradas

| Opción | Por qué no |
|---|---|
| API HTTP de un proveedor concreto (SendGrid, SES, Mailgun…) | Ata al proyecto a un proveedor y a su SDK/HTTP propio; la propuesta no lo eligió y SMTP es agnóstico |
| Implementar un cliente SMTP con `node:net`/`node:tls` | Alto coste y riesgo de seguridad; `nodemailer` es la librería estándar y mantenida |
| Ejecutar `sendmail` local | Depende del sistema operativo y del contenedor; no es portable ni verificable en local/test |
| Dejar el envío fuera del módulo (webhook externo) | No permite detectar el fallo antes de responder ni cumplir CA-21 |

## Consecuencias

- Positivas: interfaz de correo desacoplada y fácil de sustituir; funciona con
  cualquier servidor SMTP; pruebas unitarias con un `EmailSender` falso; el
  enlace se configura por entorno sin cambios de código; las plantillas `es`/`en`
  cubren el idioma obligatorio del alta sin persistirlo.
- Negativas asumidas: una dependencia nueva debe aprobarse y mantenerse; la
  entregabilidad depende del servidor SMTP y de la configuración de dominio
  (SPF/DKIM/DMARC), fuera del alcance del código; el envío síncrono añade
  latencia al alta.
- Riesgo residual: un timeout del SMTP después de que el proveedor haya aceptado
  el mensaje puede provocar que el usuario reciba el enlace y el alta se haya
  compensado; no hay reenvío, así que el usuario tendrá que registrarse de nuevo.
  Se documenta como riesgo asumido de la compensación (ADR 0009).
- Cuándo se revisa: si el proveedor de correo exige API firmada, si la
  entregabilidad o el coste hacen necesario cambiar de transporte, o si se
  aprueba un patrón de cola/outbox compatible con CA-21.
