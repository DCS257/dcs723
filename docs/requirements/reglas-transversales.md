# Reglas transversales

> Reglas del proyecto que afectan a más de un módulo (R-5). Única fuente.
> Creadas en la Fase 1 de MOD-001 y ampliadas en la Fase 1 de MOD-002 a partir de
> `docs/inputs/requirements-specification-v0-6.md` (§1 y §3.1).

Ediciones OWASP consultadas el **2026-12-17**: OWASP Top 10:2025 (web) y OWASP
API Security Top 10:2023 (API) (R-12; no se congelan).

- **RT-1 — Almacenamiento seguro de contraseñas.** Las contraseñas son un dato
  sensible y no se guardan en texto plano ni con cifrado reversible; se guardan
  con hash específico para contraseñas (Argon2id, bcrypt o scrypt), con sal única
  por contraseña y parámetros de coste actualizados y seguros.
  — Fuente: `requirements-specification-v0-6.md`, §3.1. — OWASP: A04:2025
  Cryptographic Failures; API2:2023 Broken Authentication. — Módulos: todos los
  que gestionen credenciales (MOD-001, MOD-002, MOD-003).
- **RT-2 — Comunicaciones seguras.** Todas las comunicaciones navegador-plataforma
  usan HTTPS con TLS 1.2 o superior; se prohíbe transmitir credenciales o datos
  sensibles por HTTP sin cifrar; redirección automática HTTP→HTTPS y HSTS.
  — Fuente: `requirements-specification-v0-6.md`, §3.1. — OWASP: A04:2025
  Cryptographic Failures; A02:2025 Security Misconfiguration. — Módulos: todos.
- **RT-3 — Cumplimiento OWASP vigente.** La plataforma previene, detecta y
  mitiga los riesgos de las ediciones vigentes de OWASP Top 10 Web y OWASP API
  Security Top 10 según sus características; se verifica con pruebas de seguridad
  específicas antes de producción y periódicamente. — Fuente:
  `requirements-specification-v0-6.md`, §3.1. — OWASP: todas las categorías
  vigentes. — Módulos: todos.
- **RT-4 — Validación de CAPTCHA en servidor.** Todo CAPTCHA se valida
  obligatoriamente en el servidor contra el proveedor; el servidor comprueba el
  token antes de ejecutar la operación protegida y rechaza peticiones sin token,
  con token expirado o ya utilizado cuando el proveedor lo permita. No basta la
  validación en el navegador. El proveedor de CAPTCHA del proyecto es Google
  reCAPTCHA (decisión del propietario dcs, 2026-12-17, P-5 de MOD-001); la
  versión/variante se concreta en Fase 3. — Fuente:
  `requirements-specification-v0-6.md`, §3.1. — OWASP: A07:2025 Authentication
  Failures; API6:2023 Unrestricted Access to Sensitive Business Flows. —
  Módulos: todos los que incorporen CAPTCHA (MOD-001, MOD-002, MOD-003).
- **RT-5 — Protección contra fuerza bruta.** Limitación de intentos (rate
  limiting) y protección frente a fuerza bruta y credential stuffing. — Fuente:
  `requirements-specification-v0-6.md`, §3.1. — OWASP: API4:2023 Unrestricted
  Resource Consumption; A07:2025 Authentication Failures. — Módulos: todos los
  expuestos a intentos automatizados.
- **RT-6 — Gestión de sesiones.** Identificadores de sesión seguros, cookies con
  Secure, HttpOnly y SameSite, y tiempos de expiración adecuados. — Fuente:
  `requirements-specification-v0-6.md`, §3.1. — OWASP: A07:2025 Authentication
  Failures; API2:2023 Broken Authentication. — Módulos: los que autentican y
  mantienen sesión (MOD-002 y módulos privados).
- **RT-7 — Vías de incorporación de operaciones y acceso privado.** En v1 la
  única vía de incorporación de operaciones es el registro manual; la importación
  desde brókeres (IBKR, XTB) es futura (v2). A los módulos privados solo pueden
  acceder usuarios logueados con cuenta activa. — Fuente:
  `requirements-specification-v0-6.md`, §1 «Información del proyecto». — Módulos:
  MOD-004 a MOD-008 (y relación con MOD-001/MOD-002).
- **RT-8 — Idiomas.** La plataforma se ofrece en español e inglés. — Fuente:
  `requirements-specification-v0-6.md`, §1 «Información del proyecto». — Módulos:
  todos.
