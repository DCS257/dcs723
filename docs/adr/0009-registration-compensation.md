# ADR 0009: Compensación sincrónica del alta si falla el envío del correo

- **Estado:** Aceptado — Puerta 3a, 2026-12-17
- **Fecha:** 2026-12-17
- **Contexto:** `SPEC-001` (CA-21, OQ-1 resuelta por el propietario), `MOD-001`.
  Si el envío del correo de confirmación falla después de intentar crear la
  cuenta, no debe consolidarse ninguna cuenta `pendiente` y debe devolverse un
  error para reintentar. No existe reenvío del correo.

## Decisión

Se **crea y confirma la cuenta pendiente en su propia transacción y se envía el
correo después**; si el envío falla, se ejecuta una **compensación que elimina
la cuenta recién creada** y se devuelve error al usuario.

Secuencia del caso de uso `RegisterUser`:

1. Validar forma, email, contraseña, confirmación, idioma obligatorio (`es`/`en`),
   CAPTCHA y unicidad.
2. Insertar el usuario `pending` (y el hash del token de confirmación) en una
   transacción corta y confirmarla.
3. Invocar `EmailSender.sendConfirmationEmail` con `to`, `confirmationUrl`
   (`/confirm-email?token=<token>`) y `language`.
4. Si el envío falla:
   - ejecutar la compensación `UserRepository.deletePendingById(user.id)`, que
     solo borra si el usuario sigue `pending` y su token no ha sido usado;
   - registrar el fallo con el `requestId` (sin token ni contraseña) y devolver
     `EmailDeliveryFailedError` → HTTP 503 `EMAIL_DELIVERY_FAILED`.
5. Si el envío tiene éxito, devolver 201 `{ status: "pending" }` sin sesión.

La compensación es idempotente y no depende de un `rollback` de la transacción
de inserción, porque el envío externo no puede formar parte de la transacción de
base de datos.

## Alternativas consideradas

| Opción | Por qué no |
|---|---|
| Insertar y enviar el correo dentro de una misma transacción SQL | Mantiene la transacción abierta durante una llamada de red; si el correo sale y el commit falla, queda un correo con cuenta inexistente; si el commit sale y el envío falla, el `rollback` no puede deshacer el correo ya enviado |
| Patrón outbox con envío asíncrono | El alta respondería 201 antes de saber si el correo se envió; no cumple CA-21 (debe devolver error y no consolidar cuenta `pendiente`) y sin reenvío una cola fallida dejaría cuentas pendientes huérfanas |
| Crear la cuenta solo después de enviar el correo | No se puede construir el enlace con un token persistido y confirmable; además un fallo posterior a la inserción deja el mismo problema |
| Dejar la cuenta `pending` y no compensar | Contradice la decisión OQ-1 del propietario y CA-21 |

## Consecuencias

- Positivas: la transacción de base de datos es corta; el fallo del proveedor se
  traduce en un error accionable para el usuario; no quedan cuentas `pending`
  consolidadas por un fallo de envío; el alta sigue sin sesión.
- Negativas asumidas: existe una ventana breve en la que la cuenta `pending`
  existe antes del envío; una petición concurrente con el mismo correo puede
  recibir el rechazo genérico mientras tanto. El envío es síncrono y suma
  latencia al alta.
- Riesgo residual:
  - Si el proceso muere entre el insert y la compensación, puede quedar una
    cuenta `pending` huérfana; se registra como incidente operativo y se prevé
    una limpieza operativa de cuentas `pending` con correo no confirmado.
  - Si el SMTP acepta el mensaje pero la respuesta se pierde, el usuario puede
    recibir un enlace de una cuenta ya compensada; al abrirlo recibe «enlace no
    válido» y debe registrarse de nuevo.
  - Si la propia compensación falla, se debe reintentar/alertar; el error
    devuelto al usuario sigue siendo de fallo de envío.
- Cuándo se revisa: si se introduce reenvío de correo, si se aprueba un outbox
  compatible con CA-21 o si la limpieza de cuentas huérfanas se vuelve frecuente.
