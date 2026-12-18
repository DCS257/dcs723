# Arquitectura: MOD-001 — Módulo de Registro

- **Módulo:** MOD-001
- **Especificación:** `SPEC-001` (aprobada, Puerta 2, 2026-12-17)
- **Fase:** 3a — Arquitectura, contrato y plan
- **Estado:** Aprobado — Puerta 3a
- **Aprobado por:** dcs · **Fecha:** 2026-12-17
- **ADRs relacionados:** 0006, 0007, 0008, 0009, 0010, 0011, 0012

> Fuentes: `docs/constitution.md`, `docs/gobernanza.md`, `specs/SPEC-001-registration.md`,
> `docs/requirements/MOD-001-registration.md`,
> `docs/requirements/reglas-transversales.md`, `docs/requirements/glosario.md`,
> `docs/adr/0001`–`0005`. Ediciones OWASP vigentes consultadas el 2026-12-17:
> OWASP Top 10:2025 y OWASP API Security Top 10:2023 (R-12).
>
> Incorpora las decisiones del propietario (2026-12-17): **D-1** código estable
> por detalle de error, **D-2** rutas frontend `/register`,
> `/confirm-email?token=...` y `/login`, y **D-3** idioma obligatorio
> `language` (`es`/`en`) con correo en ese idioma (REQ-021, RB-7; CA-1, CA-22).
> Al cerrar la Fase 6 se registran además las decisiones del propietario
> (dcs, 2026-12-17) sobre presupuestos (**P-1** desviación aceptada del
> presupuesto de scrypt y **P-2** Lighthouse LCP/CLS/INP fuera del alcance de
> MOD-001), detalladas en §9.1.

## 1. Alcance y principios

El módulo implementa dos operaciones públicas sobre la cuenta de usuario:

1. **Alta de usuario**: valida correo, contraseña, confirmación, idioma
   obligatorio (`es` o `en`) y CAPTCHA; aplica límite de intentos; crea la cuenta
   `pending` de tipo `trader` con hash seguro; envía el correo de confirmación
   en el idioma indicado; compensa el alta si el envío falla; no crea sesión.
2. **Confirmación de correo**: recibe un token de un solo uso y sin caducidad,
   activa la cuenta `pending → active` y no crea sesión; el usuario pasa por
   Login (`/login`).

Queda fuera de este módulo y de esta arquitectura: login y sesión (MOD-002),
recuperación de contraseña (MOD-003), administración (no existe en v1), módulos
privados, importación desde brókeres y gestión de operaciones.

Principios aplicados:

- **Clean Architecture** (ADR-0003): `domain/` y `application/` no conocen
  Express, `pg`, Zod ni Winston; las reglas de dependencias se verifican con
  ESLint.
- **Constitución** §2 (stack obligatorio), §4.2 (capas y SOLID), §4.3
  (PostgreSQL y migraciones), §6 (REST `/api/v1`, OpenAPI 3.2 + Scalar), §11
  (error unificado y observabilidad), §12 (rendimiento), §13 (WCAG 2.1 AA).
- **Sin dependencias estructurales nuevas no aprobadas**: `nodemailer` se
  propone en ADR-0008 y requiere aprobación en la Puerta 3a; scrypt y `fetch`
  son nativos de Node.js.
- **Sin estado en memoria compartida**: el rate limit vive en PostgreSQL
  (ADR-0011).

## 2. Componentes y capas

### 2.1 Backend (`apps/api`)

| Capa | Componente | Responsabilidad |
|---|---|---|
| `domain/` | `User` (agregado) | Cuenta de usuario con invariantes de estado, tipo, correo y token de confirmación |
| `domain/` | `Email`, `PasswordPolicy`, `PasswordHash`, `UserType`, `UserStatus`, `ConfirmationToken`, `Language` (value objects) | Validación pragmática del correo, política de contraseña, hash opaco, tipo/estado, token e idioma (`es`/`en`) |
| `domain/` | Errores de dominio | `InvalidEmailError`, `PasswordPolicyViolationError`, `PasswordConfirmationMismatchError`, `InvalidLanguageError`, `EmailAlreadyRegisteredError`, `ConfirmationTokenInvalidError`, `ConfirmationTokenAlreadyUsedError`, `RegistrationValidationError` |
| `domain/ports/` | `UserRepository` | Puerto del agregado: búsqueda por correo literal, por hash de token, alta, borrado compensatorio, confirmación condicional |
| `application/` | `RegisterUser` (caso de uso) | Orquesta validación de dominio (incluido idioma), CAPTCHA, unicidad, hash, persistencia, envío localizado y compensación |
| `application/` | `ConfirmEmail` (caso de uso) | Verifica el token, distingue inválido/usado y activa la cuenta de forma atómica |
| `application/ports/` | `PasswordHasher` | `hash(plain)` / `verify(plain, stored)`; implementación scrypt (ADR-0006) |
| `application/ports/` | `CaptchaVerifier` | Verificación en servidor del token de CAPTCHA (ADR-0007) |
| `application/ports/` | `EmailSender` | Envío del correo de confirmación con plantilla en el idioma indicado (`es`/`en`) (ADR-0008) |
| `application/ports/` | `RegistrationRateLimiter` | Comprobación/consumo de intentos por IP y correo (ADR-0011) |
| `application/ports/` | `ConfirmationTokenGenerator` | Genera token aleatorio y su hash SHA-256 |
| `application/ports/` | `Clock` | Hora actual inyectable para `used_at`/`created_at` y pruebas |
| `application/ports/` | `Logger` | Puerto ya existente (ADR-0002) |
| `application/` | Errores de aplicación | `CaptchaVerificationFailedError`, `CaptchaProviderUnavailableError`, `EmailDeliveryFailedError`, `RateLimitExceededError` |
| `infrastructure/persistence/` | `PgUserRepository` | Implementación de `UserRepository` con SQL parametrizado |
| `infrastructure/persistence/` | `PgRegistrationRateLimiter` | Ventana de 15 minutos en `registration_attempts` con transacción y advisory locks |
| `infrastructure/security/` | `ScryptPasswordHasher` | Implementación de `PasswordHasher` con `node:crypto` |
| `infrastructure/captcha/` | `GoogleRecaptchaVerifier` | Llamada HTTP a `siteverify` con `fetch` y timeout |
| `infrastructure/email/` | `NodemailerEmailSender` | Envío SMTP con TLS y timeout; sin reintentos automáticos |
| `infrastructure/security/` | `NodeConfirmationTokenGenerator` | `randomBytes(32).toString("base64url")` y hash SHA-256 |
| `interfaces/http/express/` | Rutas y controladores de registro | Traducen HTTP a casos de uso y viceversa; no contienen reglas de negocio |
| `interfaces/http/express/` | Esquemas Zod de entrada y mapeo de errores | Validación de forma en el borde; mapper de errores de dominio/aplicación a §11 |
| `interfaces/http/express/middlewares/` | Middleware de rate limit del alta | Invoca `RegistrationRateLimiter` antes de la validación de esquema |
| `composition/` | `env.ts` y `container.ts` | Valida entorno nuevo, construye adaptadores y ensambla la aplicación |

### 2.2 Contrato y código compartido

- `packages/contracts/openapi.yaml`: **fuente normativa del contrato** OpenAPI
  3.2 de los endpoints de alta, confirmación, salud y documentación.
- Módulo puro de validación compartida (en `packages/contracts` en la
  implementación): exporta la regla exacta de correo (ADR-0012), la política de
  contraseña y las constantes de longitud, usada por el esquema Zod de la API y
  por el formulario del frontend para cumplir «misma regla en frontend y
  backend».
- `apps/api/src/interfaces/http/openapi/document.ts` debe exponer el mismo
  documento que `packages/contracts/openapi.yaml` en `GET /openapi.json`;
  `/reference` (Scalar) queda fuera de `/api/v1`, igual que `/openapi.json`.

### 2.3 Frontend (`apps/web`) — pendiente de la Puerta 3b

El servicio de API del módulo, las pantallas y sus componentes se detallan en
`docs/design/MOD-001-registration.md` y en `docs/design/prototypes/` tras la
Puerta 3b. La arquitectura fija ya:

- **Rutas frontend fijadas (decisión D-2):**

  | Ruta | Uso |
  |---|---|
  | `/register` | Formulario de registro; envía `language` obligatorio (`es`/`en`) |
  | `/confirm-email?token=<token>` | Pantalla de confirmación; lee el token de la query e invoca `POST /api/v1/registrations/confirmations` cuando el usuario confirma |
  | `/login` | Destino de Login (MOD-002) tras confirmar el correo; no se crea sesión en este módulo |

- Los componentes no hacen `fetch` directo: usan una capa `services/` con
  `AbortController` y manejo visible de carga/error (constitución §4.1, §11).
- La validación de correo, contraseña y idioma reutiliza el módulo puro
  compartido y el contrato.
- El widget de reCAPTCHA v2 se carga como recurso externo permitido en la CSP;
  la validación definitiva siempre es del servidor.
- La interfaz es bilingüe español/inglés (CA-17) y los textos/estados provienen
  del diseño funcional. La UI traduce los errores por
  `(error.code, detail.code)` sin depender del texto de `message` (D-1).

## 3. Modelo de dominio

### 3.1 Agregado `User`

| Atributo | Tipo / regla |
|---|---|
| `id` | UUID v4 generado por la base de datos |
| `email` | Cadena literal, sin normalización; único (comparación literal, sensible a mayúsculas); máximo 254 caracteres |
| `passwordHash` | Cadena opaca con algoritmo, parámetros, sal y hash (formato ADR-0006) |
| `userType` | `trader` \| `administrator`; toda alta pública crea `trader` |
| `status` | `pending` \| `active`; nace `pending` y solo pasa a `active` al confirmar |
| `confirmationTokenHash` | SHA-256 del token; se conserva tras usarse |
| `confirmationTokenUsedAt` | `null` hasta la confirmación; se fija una sola vez |
| `createdAt`, `updatedAt` | `timestamptz` |

Invariantes:

- Un `User` `pending` tiene `confirmationTokenHash`; un `User` `active` tiene
  `confirmationTokenUsedAt`.
- La transición de estado solo es `pending → active` y es de un solo uso.
- El correo se almacena y compara tal cual, sin `trim` ni `toLowerCase`.

### 3.2 Reglas exactas de validación

**Correo electrónico (ADR-0012, OQ-2):** validación pragmática; longitud total
3–254; sin espacios ni controles; una sola `@`; parte local 1–64 con segmentos
`[A-Za-z0-9_%+-]+` separados por un único punto (sin punto inicial/final ni
consecutivos); dominio 1–253 con al menos dos etiquetas
`[A-Za-z0-9](?:[A-Za-z0-9-]{0,61}[A-Za-z0-9])?` y TLD alfabético
`[A-Za-z]{2,63}`. El `pattern` canónico está en
`packages/contracts/openapi.yaml` y en ADR-0012. No se recorta ni se normaliza.

**Contraseña (REQ-004, RB-1, decisión P-4):**

- Longitud de 8 a 15 caracteres (contados como puntos de código Unicode).
- Al menos una mayúscula ASCII (`A-Z`), una minúscula ASCII (`a-z`), un dígito
  (`0-9`) y un símbolo ASCII imprimible no alfanumérico:
  `\x21-\x2F`, `\x3A-\x40`, `\x5B-\x60`, `\x7B-\x7E`
  (es decir `!"#$%&'()*+,-./:;<=>?@[\]^_`{|}~`; el espacio `0x20` no cuenta como
  símbolo).
- La confirmación debe coincidir exactamente con la contraseña.

**Idioma (REQ-021, RB-7, CA-1, CA-22):** `language` es obligatorio y solo
admite `es` o `en`. Ausente o con otro valor produce un detalle de validación
`field: body.language`, `code: LANGUAGE_INVALID`. Se usa para renderizar el
correo de confirmación en ese idioma; **no se persiste** en `users` porque no
hay reenvío ni otra comunicación en MOD-001 (ver §6 y ADR-0010). La UI lo envía
en el alta desde el idioma seleccionado.

**Token de confirmación:** 32 bytes aleatorios (`base64url`, 43 caracteres);
solo se persiste su hash SHA-256 en hexadecimal; no caduca; un solo uso. Nunca
se registra en logs.

## 4. Casos de uso

### 4.1 `RegisterUser` (alta de cuenta)

Entrada: `email`, `password`, `passwordConfirmation`, `language` (`es`/`en`),
`captchaToken`, `ipAddress`, `requestId` (para logging). Salida:
`{ status: "pending" }`.

Orden de ejecución:

1. **Rate limit (borde HTTP):** antes de la validación de esquema, el middleware
   del alta invoca `RegistrationRateLimiter.consume({ ipAddress, email })` con
   la IP y el correo literal si el cuerpo trae una cadena; comprueba 5 intentos
   en 15 minutos por IP y por correo. Si se supera, devuelve 429 con
   `Retry-After` sin crear cuenta ni llamar a CAPTCHA.
2. **Validación de forma (Zod) y validación de dominio:** email (regla
   ADR-0012), política de contraseña, coincidencia de confirmación y idioma
   (`es`/`en`). Los errores de campo se devuelven como 422 `VALIDATION_ERROR`
   con `details` que incluyen `field`, `code` estable y `message`; p. ej.
   `INVALID_EMAIL_FORMAT`, `PASSWORD_POLICY`,
   `PASSWORD_CONFIRMATION_MISMATCH`, `LANGUAGE_INVALID`.
3. **CAPTCHA en servidor:** si falta el token o `CaptchaVerifier` lo rechaza,
   `CaptchaVerificationFailedError` (422, detalle `body.captchaToken`); si el
   proveedor no está disponible o expira el timeout,
   `CaptchaProviderUnavailableError` (503). Nunca se confía en el estado del
   widget en el cliente.
4. **Unicidad:** `UserRepository.findByEmail(email)` literal. Si existe en
   `pending` o `active`, lanza `EmailAlreadyRegisteredError`, que el mapeo HTTP
   convierte en 409 `REGISTRATION_REJECTED` con mensaje genérico y sin detalles
   que revelen la existencia. La restricción `UNIQUE` de la base de datos cubre
   la carrera concurrente y su violación se traduce al mismo error genérico.
5. **Hash y persistencia:** `PasswordHasher.hash(password)`,
   `ConfirmationTokenGenerator.generate()` (token + hash), construcción de
   `User` `pending` de tipo `trader` y `UserRepository.save(user)` en una
   transacción corta.
6. **Envío del correo:** `EmailSender.sendConfirmationEmail({ to: email,
   confirmationUrl, language })`, con
   `confirmationUrl = <APP_PUBLIC_URL sin barra final>/confirm-email?token=<token URL-encoded>`
   y plantilla en el idioma indicado (`es` o `en`). Si falla:
   `UserRepository.deletePendingById(user.id)` (compensación, ADR 0009) y
   `EmailDeliveryFailedError` (503 `EMAIL_DELIVERY_FAILED`).
7. **Respuesta:** 201 `{ status: "pending" }`; no se crea sesión ni cookie.

### 4.2 `ConfirmEmail` (confirmación de correo)

Entrada: `token` (cadena no vacía). Salida: `{ status: "active" }`.

1. Calcular `sha256(token)` y buscar por `confirmation_token_hash`.
2. Si no existe: `ConfirmationTokenInvalidError` → 404
   `CONFIRMATION_TOKEN_INVALID`.
3. Si existe y `confirmation_token_used_at` no es `null` (o la cuenta ya está
   `active`): `ConfirmationTokenAlreadyUsedError` → 409
   `CONFIRMATION_TOKEN_ALREADY_USED`, sin cambiar el estado.
4. Si existe, está `pending` y no usado: actualización condicional atómica
   (`UPDATE ... SET status = 'active', confirmation_token_used_at = now(),
   updated_at = now() WHERE id = $1 AND status = 'pending' AND
   confirmation_token_used_at IS NULL`). Si otra petición ganó la carrera, se
   devuelve «ya utilizado» sin segundo cambio.
5. Respuesta 200 `{ status: "active" }`; no se crea sesión ni cookie; no se
   comprueba caducidad (el token no caduca). En el frontend, la ruta
   `/confirm-email?token=<token>` muestra el resultado y tras confirmar remite a
   `/login`.

## 5. Contrato HTTP

El contrato completo está en `packages/contracts/openapi.yaml` (OpenAPI 3.2.0,
`servers: /` para documentar también las rutas fuera de `/api/v1`).

| Método y ruta | Uso | Éxito |
|---|---|---|
| `POST /api/v1/registrations` | Alta de cuenta; cuerpo `RegisterUserRequest` | 201 `{ "status": "pending" }` |
| `POST /api/v1/registrations/confirmations` | Confirmación con token; cuerpo `{ "token" }` | 200 `{ "status": "active" }` |
| `GET /api/v1/health` | Salud existente | 200 `{ "status": "ok" }` |
| `GET /openapi.json` | Contrato JSON (fuera de `/api/v1`) | 200 aplicación/json |
| `GET /reference` | Documentación interactiva Scalar (fuera de `/api/v1`) | 200 HTML |

La confirmación se expone como `POST` y no como `GET` para que un prefetch o un
escáner de correo no consuma el token de un solo uso; la pantalla que abre el
enlace decide cuándo invocar la operación.

### 5.1 Formato de error y mapeo

Formato unificado de la constitución §11:

```json
{
  "error": {
    "code": "VALIDATION_ERROR",
    "message": "La petición no es válida",
    "details": [
      {
        "field": "body.email",
        "code": "INVALID_EMAIL_FORMAT",
        "message": "El formato del correo no es válido"
      }
    ]
  }
}
```

Cada detalle lleva `field`, `code` estable y `message` (decisión D-1). La UI
traduce por `(error.code, detail.code)`; `message` es un texto legible de
respaldo. Códigos de detalle definidos en el contrato:
`INVALID_EMAIL_FORMAT`, `PASSWORD_POLICY`,
`PASSWORD_CONFIRMATION_MISMATCH`, `CAPTCHA_INVALID`, `LANGUAGE_INVALID`,
`REQUIRED_FIELD`, `INVALID_FIELD`, `UNEXPECTED_FIELD`.

| Condición | HTTP | `error.code` | Observaciones |
|---|---|---|---|
| JSON mal formado / no interpretable | 400 | `BAD_REQUEST` | Sin detalles internos |
| Error de forma o validación de campo | 422 | `VALIDATION_ERROR` | `details` con `field`, `code` y `message`; incluye email, contraseña, confirmación |
| Idioma ausente o distinto de `es`/`en` | 422 | `VALIDATION_ERROR` | Detalle `body.language`, `code: LANGUAGE_INVALID` (CA-22) |
| CAPTCHA ausente/inválido/expirado/usado | 422 | `VALIDATION_ERROR` | Detalle `body.captchaToken`, `code: CAPTCHA_INVALID` |
| Correo ya registrado (`pending` o `active`) | 409 | `REGISTRATION_REJECTED` | Mensaje genérico, `details: []`, no revela existencia |
| Límite de intentos excedido | 429 | `RATE_LIMIT_EXCEEDED` | Cabecera `Retry-After` |
| Correo de confirmación no enviado | 503 | `EMAIL_DELIVERY_FAILED` | Alta compensada; reintentar |
| Proveedor de CAPTCHA no disponible | 503 | `CAPTCHA_UNAVAILABLE` | Fail-closed |
| Token de confirmación no válido | 404 | `CONFIRMATION_TOKEN_INVALID` | Sin cambio de estado |
| Token de confirmación ya utilizado | 409 | `CONFIRMATION_TOKEN_ALREADY_USED` | Sin cambio de estado |
| Error no controlado | 500 | `INTERNAL_ERROR` | Nunca expone trazas ni detalles |

Los errores de dominio no conocen HTTP; el mapeo vive en
`interfaces/http/express/mappers/`. El mensaje de 409 de correo existente debe
ser idéntico para estados `pending` y `active`.

## 6. Persistencia

Esquema y migraciones según ADR-0010:

- `users`: `id uuid`, `email text UNIQUE` (sin normalizar, sensible a
  mayúsculas), `password_hash text`, `user_type` con `CHECK`, `status` con
  `CHECK`, `confirmation_token_hash text UNIQUE`, `confirmation_token_used_at
  timestamptz NULL`, `created_at`, `updated_at`; restricciones de coherencia
  entre `status`, token y `used_at`.
- `registration_attempts`: `id uuid`, `ip_address inet`, `email text NULL`,
  `created_at`; índices
  `idx_registration_attempts_ip_address_created_at` y
  `idx_registration_attempts_email_created_at_partial`.
- Migraciones `*_create_users.js` y `*_create_registration_attempts.js`,
  reversibles, verificadas tres veces contra PostgreSQL real y con filas que
  ejerciten `NOT NULL`, `UNIQUE` y `CHECK`. Un cambio lógico por migración.
- Todo el SQL vive en `infrastructure/persistence/` y en
  `packages/database/migrations/`. Las consultas son parametrizadas; no hay
  concatenación de SQL.
- La confirmación usa un `UPDATE` condicional dentro de una transacción; la
  compensación borra solo cuentas `pending` con token no usado.
- **No se añade columna `language` a `users`**: el idioma solicitado en el alta
  solo se usa para renderizar el único correo de confirmación (no hay reenvío ni
  otra comunicación en MOD-001). Si un módulo futuro necesita persistir la
  preferencia de idioma, se hará con su propia migración (ver ADR-0010).

## 7. Integraciones externas

### 7.1 CAPTCHA — Google reCAPTCHA v2 «No soy un robot» (ADR-0007)

- Cliente: widget v2 con `VITE_RECAPTCHA_SITE_KEY`; el token se envía en
  `captchaToken`.
- Servidor: `GoogleRecaptchaVerifier` hace `POST` a
  `https://www.google.com/recaptcha/api/siteverify` con `secret`, `response` y
  `remoteip`, timeout 5 s, sin reintentos; fail-closed.
- La respuesta se reduce a éxito/fallo; los códigos de error del proveedor se
  registran sin el token. `RECAPTCHA_SECRET_KEY` es obligatoria fuera de test.
- Tokens expirados, inválidos o ya utilizados se rechazan aunque el cliente
  marque el widget como superado.

### 7.2 Correo — SMTP con nodemailer (ADR-0008)

- `NodemailerEmailSender` envía el correo con
  `confirmationUrl = <APP_PUBLIC_URL sin barra final>/confirm-email?token=<token URL-encoded>`
  (ruta frontend fijada por D-2).
- El asunto y el cuerpo se renderizan en el idioma indicado en el alta (`es` o
  `en`, REQ-021/RB-7) con plantillas del módulo; no incluyen contraseña ni
  secretos.
- Configuración por entorno; TLS obligatorio fuera de local; timeout 10 s; sin
  reintentos automáticos para no duplicar correos. El fallo se propaga al caso
  de uso para compensar (ADR-0009).
- `nodemailer` es la única dependencia nueva propuesta; su aprobación está en
  ADR-0008 (Puerta 3a).

### 7.3 Rate limiting — PostgreSQL (ADR-0011)

- `PgRegistrationRateLimiter` implementa la ventana deslizante de 15 minutos con
  5 intentos por IP y 5 por correo.
- La comprobación y el registro del intento son atómicos mediante transacción y
  `pg_advisory_xact_lock` por IP y por correo. Si se supera el límite no se
  inserta un intento nuevo; se devuelve `Retry-After`.
- Limpieza de intentos fuera de ventana (retención acotada, p. ej. 24 h).
- La IP se obtiene de `req.ip` con `trust proxy` limitado a los proxies
  conocidos; no se confía en `X-Forwarded-For` arbitrario.

## 8. Seguridad y transporte

- **HTTPS/TLS (REQ-016, RT-2):** terminación TLS en el proxy/ingress con TLS
  1.2 o superior; redirección automática HTTP→HTTPS; cabecera HSTS en HTTPS
  (`max-age=31536000; includeSubDomains`, `preload` opcional). En entornos no
  locales no se acepta tráfico HTTP sin cifrar.
- **Cabeceras y CORS:** `X-Content-Type-Options`, `X-Frame-Options`,
  `Referrer-Policy`, CSP que permita el script de Google reCAPTCHA y el resto de
  orígenes aprobados; CORS restringido a `CORS_ORIGIN`; límite de tamaño del
  cuerpo JSON.
- **Sesión:** el alta y la confirmación no crean sesión ni cookie (REQ-011,
  REQ-019, decisión P-8); no se emite `Set-Cookie`.
- **Anti-enumeración:** mismo mensaje y mismo código para correo `pending` y
  `active` (REQ-008, RB-2); validación de formato y CAPTCHA antes de consultar
  la unicidad; los errores no exponen detalles internos.
- **Credenciales:** hash scrypt con sal única (ADR-0006); nunca se registran
  contraseña, token, secreto de reCAPTCHA ni contraseña SMTP.
- **Rate limiting y abuso:** 5/15 min por IP y por correo (ADR-0011); CAPTCHA
  obligatorio en servidor.
- **OWASP:** A02 Security Misconfiguration (cabeceras, CORS, configuración
  fail-fast), A04 Cryptographic Failures (hash y TLS), A07 Authentication
  Failures (política de contraseña, CAPTCHA, rate limit), API2 Broken
  Authentication, API4 Unrestricted Resource Consumption (rate limit y límites
  de tamaño), API6 Unrestricted Access to Sensitive Business Flows (CAPTCHA y
  límites). La verificación con fecha de consulta es de Fase 6 (CA-19).

## 9. Presupuestos de rendimiento

Medidos con PostgreSQL real y el entorno de referencia de CI; los valores
externos (Google/SMTP) se contabilizan aparte. El objetivo se verifica en Fase 6.

| Operación / métrica | Presupuesto | Cómo se mide |
|---|---|---|
| `POST /api/v1/registrations`, procesamiento interno (sin CAPTCHA ni SMTP) | p95 ≤ 800 ms; p99 ≤ 1,5 s | Prueba de carga con proveedores simulados; incluye hash scrypt y consultas |
| `POST /api/v1/registrations`, extremo a extremo con proveedores (simulados ≤ 1 s) | p95 ≤ 2,5 s | Prueba de integración/rendimiento |
| `POST /api/v1/registrations/confirmations` | p95 ≤ 300 ms | Prueba de carga contra PostgreSQL |
| Consulta de rate limit / inserción de intento | p95 ≤ 50 ms | Medición con índice y prueba concurrente |
| Consulta por correo o por hash de token | p95 ≤ 20 ms | `EXPLAIN`/prueba con datos sintéticos; uso de índice único |
| Hash scrypt (`N=2^15, r=8, p=3`) | Presupuesto de referencia: ≤ 250 ms por hash en entorno de referencia; nunca bloquea el event loop. **Desviación aceptada P-1 (dcs, 2026-12-17):** para MOD-001 se acepta la medición observada en el entorno local (~346–424 ms/hash) sin cambiar los parámetros de ADR-0006 (§9.1) | Benchmark unitario |
| Timeout de verificación de CAPTCHA | ≤ 5 s (fail-closed) | Prueba de adaptador con retardo simulado |
| Timeout de envío SMTP | ≤ 10 s (fail-closed) | Prueba de adaptador con retardo simulado |
| Consultas por alta | ≤ 6 consultas (rate limit 2 + unicidad 1 + inserción 1 + compensación 1); sin N+1 | Conteo en prueba de repositorio |
| Frontend (cuando exista interfaz, tras 3b) | chunk de la ruta ≤ 150 KB gzip. **Fuera del alcance de MOD-001 (P-2, dcs, 2026-12-17):** LCP ≤ 2,5 s, CLS ≤ 0,1, INP ≤ 200 ms en Lighthouse móvil (§9.1) | Análisis de build |
| Interacción de validación en formulario | feedback ≤ 100 ms tras el evento | Prueba de UI/medición |

### 9.1 Decisiones del propietario al cerrar la Fase 6 (2026-12-17)

Se registran a continuación dos decisiones del propietario humano (**dcs**,
**2026-12-17**) tomadas al cerrar la Fase 6, en respuesta a los criterios
pendientes `P-1` y `P-2` de `docs/verification/SPEC-001.md`. No modifican
requisitos ni criterios `CA` de `SPEC-001`.

| Id | Decisión | Aprobado por | Fecha | Motivo | Riesgo residual |
|---|---|---|---|---|---|
| P-1 | **Desviación aceptada del presupuesto de scrypt.** El presupuesto de referencia sigue siendo ≤ 250 ms/hash, pero para MOD-001 se acepta la medición observada en el entorno local (~346–424 ms/hash) con los parámetros de ADR-0006 (`N=2^15, r=8, p=3`) sin cambios | dcs | 2026-12-17 | El entorno local no es el entorno de referencia (no hay entorno de referencia/CI accesible en Fase 6) y el coste medido es el esperado del algoritmo con ese perfil | Mayor latencia de alta/verificación y consumo de CPU bajo concurrencia, mitigados por el rate limit de ADR-0011; revisable si se mide en el entorno de referencia. No se cambian ADR-0006 ni sus parámetros. En CI sobre el NAS (recursos limitados) scrypt mide ~721 ms frente a ~338 ms local y el presupuesto de alta `p95 ≤ 800 ms` no es alcanzable: en MOD-001 (piloto) los presupuestos wall-clock se verifican en el entorno local de referencia; CI mide y reporta, manteniendo bloqueantes los controles deterministas (consultas por alta ≤ 6 y presupuestos con hasher rápido). Decisión del propietario (dcs, 2026-12-17) |
| P-2 | **Lighthouse (LCP/CLS/INP) fuera del alcance de MOD-001.** Se retira el presupuesto `LCP ≤ 2,5 s, CLS ≤ 0,1, INP ≤ 200 ms en Lighthouse móvil` de este módulo y de `TASK-023`; se mantienen los presupuestos de chunk ≤ 150 KB gzip, accesibilidad, tokens y conformidad visual | dcs | 2026-12-17 | No hay herramienta Lighthouse ni entorno de laboratorio móvil controlado en la verificación de Fase 6 | El rendimiento de carga percibido (LCP/CLS/INP) no queda medido en MOD-001; el tamaño de bundle (chunk gzip) y las métricas de interacción de formulario siguen siendo el control de rendimiento frontend vigente |

## 10. Presupuestos de accesibilidad

Objetivo: **WCAG 2.1 AA** (constitución §13), verificable en Fase 6 y en la
revisión de conformidad de la Puerta 3b.

| Criterio | Presupuesto verificable |
|---|---|
| Automatizado | 0 violaciones críticas o serias en axe-core sobre las pantallas de registro, confirmación y sus estados de error/éxito |
| Contraste | ≥ 4,5:1 para texto normal y ≥ 3:1 para componentes/controles y foco; pares declarados en `docs/design/prototypes/system.md` |
| Teclado | Recorrido completo con Tab/Shift+Tab, activación con Enter/Espacio, sin trampas de foco y foco visible en todos los controles |
| Formulario | Cada campo con `<label>` asociado; errores con `aria-describedby` y `aria-invalid`; errores no comunicados solo por color |
| CAPTCHA | El widget permite alternativa accesible y se anuncia su estado; el usuario puede completar el registro sin ratón |
| Región viva | Los mensajes de error generales y el resultado de éxito se anuncian (`role="alert"`/`aria-live`) |
| Reflow y táctil | Sin scroll horizontal a 320 px; objetivos interactivos ≥ 44×44 px |
| Movimiento | Se respeta `prefers-reduced-motion` |
| Idiomas | Textos del módulo disponibles en español e inglés (CA-17), con `lang` correcto |
| Mostrar contraseña | Control accesible con estado anunciado que muestra/oculta contraseña y confirmación (CA-8) |

## 11. Configuración y arranque

Nuevas variables (validadas con Zod en `composition/env.ts`, fail-fast; `.env.example`
sin valores reales):

| Variable | Uso | Obligatoriedad |
|---|---|---|
| `RECAPTCHA_SECRET_KEY` | Clave secreta de Google reCAPTCHA | Obligatoria fuera de `test` |
| `RECAPTCHA_VERIFY_URL` | URL de `siteverify` | Por defecto la de Google; sobreescribible en test |
| `RECAPTCHA_TIMEOUT_MS` | Timeout de verificación | Por defecto 5000 |
| `VITE_RECAPTCHA_SITE_KEY` | Clave pública del widget (frontend) | Obligatoria fuera de `test` |
| `SMTP_HOST`, `SMTP_PORT`, `SMTP_SECURE`, `SMTP_USER`, `SMTP_PASSWORD` | Servidor SMTP | Obligatorias fuera de `test` |
| `MAIL_FROM` | Remitente del correo | Obligatoria fuera de `test` |
| `MAIL_TIMEOUT_MS` | Timeout de envío | Por defecto 10000 |
| `APP_PUBLIC_URL` | Base pública del frontend para componer el enlace de confirmación (`<base>/confirm-email?token=<token>`; se normaliza sin barra final) | Obligatoria fuera de `test` |
| `TRUST_PROXY` | Proxies de confianza para `req.ip` | Configurado explícitamente; sin confiar en cabeceras arbitrarias |

El límite 5/15 min no se hace configurable por entorno: es una regla de
`SPEC-001` y se fija en el dominio/aplicación; las pruebas usan reloj y
repositorio falsos.

## 12. Observabilidad

- Logs estructurados con `requestId` (ADR-0002). Eventos del módulo con
  resultado (`registration_created`, `registration_rejected`,
  `registration_email_failed`, `email_confirmed`, `confirmation_token_reused`,
  `rate_limit_exceeded`) sin incluir contraseña, token, secreto ni el correo
  completo.
- 4xx se registran como `warn`, 5xx como `error`; el fallo de compensación se
  registra como `error` con el `id` de la cuenta y `requestId` para limpieza
  operativa.
- No se registran cuerpos completos de petición/respuesta.

## 13. Decisiones y ADRs

| ADR | Decisión | Motivo principal |
|---|---|---|
| 0006 | Hash con `scrypt` nativo de Node | Evita dependencia y cumple RT-1; parámetros por hash |
| 0007 | reCAPTCHA v2 «No soy un robot» | Verificación explícita en servidor y accesible; coincide con el comportamiento de SPEC-001 |
| 0008 | Correo por SMTP con `nodemailer` | Transporte agnóstico; requiere aprobación de dependencia |
| 0009 | Compensación sincrónica del alta si falla el correo | Cumple CA-21 sin transacciones con I/O externo |
| 0010 | Esquema `users` + `registration_attempts` y migraciones | Integridad en PostgreSQL; token hasheado y distinguible |
| 0011 | Rate limiting en PostgreSQL | Escalable horizontalmente sin servicio ni dependencia nuevos |
| 0012 | Regla exacta de validación pragmática del correo | Concreta OQ-2 y se comparte frontend/backend |

## 14. Prerrequisitos, riesgos y divergencias

### Prerrequisitos

- Aprobación de la Puerta 3a, incluida la excepción de dependencia `nodemailer`
  (ADR-0008).
- Credenciales/entorno de Google reCAPTCHA y servidor SMTP para entornos no
  locales; no se versionan secretos.
- Migraciones aplicadas como paso explícito de despliegue (no al arrancar).
- Diseño funcional del módulo (`docs/design/MOD-001-registration.md`) y, para las
  tareas de interfaz, UX/UI aprobado en la Puerta 3b.

### Riesgos técnicos

| Riesgo | Impacto | Mitigación |
|---|---|---|
| Caída o lentitud de Google reCAPTCHA | Alto (registro no disponible) | Timeout corto y fail-closed; monitorización; mensaje claro para reintentar |
| Caída del SMTP o rechazo de entrega | Alto | Timeout, compensación del alta, registro de error; configuración de dominio SPF/DKIM/DMARC |
| Cuenta `pending` huérfana si el proceso muere entre insert y compensación | Medio | Compensación idempotente, logs de error con `id`; limpieza operativa prevista |
| Enumeración de cuentas por diferencias de mensaje/estado | Medio | Mensaje/código genéricos idénticos; validaciones y CAPTCHA antes de consultar unicidad |
| `registration_attempts` crece sin límite | Bajo/Medio | Índices de ventana y limpieza de filas fuera de retención |
| Coste de scrypt en CPU/memoria | Medio | Rate limit, presupuesto de latencia y parámetros revisables por hash; desviación `P-1` aceptada por dcs el 2026-12-17 (§9.1) |
| Confianza excesiva en `X-Forwarded-For` | Alto (bypass de rate limit) | `trust proxy` explícito y limitado; IP de `req.ip` |
| Desincronización entre `openapi.yaml` y `/openapi.json` | Medio | Tarea de sincronización y prueba de contrato en CI |
| Widget de reCAPTCHA y CSP/privacidad | Medio | Orígenes permitidos explícitos; documentar tercero; alternativa accesible |
| Aprobación no concedida de `nodemailer` | Medio | ADR-0008 explícito; no implementar hasta aprobación de Puerta 3a |

### Divergencias observadas

- No se detecta contradicción entre `SPEC-001` y la constitución. El uso de
  `429` y `503` responde a semántica HTTP estándar para rate limit y fallo de
  proveedor; la constitución §6.1 enumera códigos habituales y no prohíbe otros
  códigos estándar correctos. Se deja constancia para la Puerta 3a.
- La desviación D-1 (máximo de 15 caracteres por debajo de la recomendación
  OWASP de longitud) ya está declarada y aceptada por el propietario en
  `MOD-001`; no se reabre. No debe confundirse con la decisión D-1 de esta fase
  (código estable por detalle de error).
- La dependencia nueva `nodemailer` queda cubierta por ADR-0008 y requiere la
  aprobación explícita de la Puerta 3a (constitución §2.1, §18).
- Las decisiones del propietario D-1 (código estable por detalle), D-2 (rutas
  frontend) y D-3 (idioma obligatorio) están incorporadas en contrato,
  arquitectura y plan; la Puerta 3a quedó aprobada por dcs el 2026-12-17.
