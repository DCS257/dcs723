# ADR 0006: Hash de contraseñas con scrypt nativo de Node.js

- **Estado:** Aceptado — Puerta 3a, 2026-12-17
- **Fecha:** 2026-12-17
- **Contexto:** `SPEC-001` (REQ-015, CA-16), `MOD-001`; RT-1 de
  `docs/requirements/reglas-transversales.md`; constitución §2.1 y §8. La
  contraseña debe guardarse con un hash específico de contraseñas, sal única y
  parámetros de coste seguros. La constitución exige aprobación explícita antes
  de introducir dependencias nuevas.

## Decisión

Se usa el módulo nativo `node:crypto` de Node.js y su función `scrypt` para
derivar y verificar contraseñas, **sin añadir dependencias**.

- Sal aleatoria de 16 bytes por contraseña (`randomBytes(16)`).
- Parámetros base: `N = 2^15` (32768), `r = 8`, `p = 3`, longitud de clave 32
  bytes, `maxmem` explícito (64 MiB). Son un perfil equivalente admitido por
  OWASP para scrypt y se almacenan **dentro del hash** para permitir subir el
  coste sin invalidar hashes existentes.
- Formato de almacenamiento (PHC-like, autocontenido):
  `$scrypt$N=<N>,r=<r>,p=<p>$<sal-base64url>$<hash-base64url>`.
- Verificación con `crypto.timingSafeEqual`; el puerto `PasswordHasher` expone
  `hash(plain)` y `verify(plain, stored)` para reutilización de MOD-002.
- `users.password_hash` es `text NOT NULL`; nunca se guarda la contraseña en
  claro, ni se registra en logs.

## Alternativas consideradas

| Opción | Por qué no |
|---|---|
| Argon2id con el paquete `argon2` | Es la primera recomendación OWASP, pero añade una dependencia nativa con compilación y mantenimiento; la constitución exige aprobación explícita y no hay necesidad funcional que lo imponga |
| bcrypt con el paquete `bcrypt` | Añade dependencia; además trunca entradas de más de 72 bytes y sus parámetros de coste son menos flexibles en memoria |
| Librería externa de scrypt | Duplica funcionalidad que `node:crypto` ya ofrece y suma dependencia innecesaria |
| Cifrado reversible o hash rápido (SHA-256) | Prohibido por REQ-015 / RT-1; no es un KDF de contraseñas |

## Consecuencias

- Positivas: cero dependencias nuevas; un solo formato versionado por hash;
  parámetros actualizables; compatible con la capa de dominio mediante el puerto
  `PasswordHasher`.
- Negativas asumidas: el coste de CPU/memoria lo consume el proceso de la API;
  hay que fijar `maxmem` y validar los parámetros al arranque; el formato debe
  documentarse y probarse para que MOD-002 verifique con el mismo adaptador.
- Riesgo residual: Argon2id sigue siendo la opción preferida por OWASP; un
  perfil scrypt con `N = 2^15` es más débil en resistencia a memoria que
  `N = 2^17`. Se compensa con la política de contraseñas, el rate limiting y la
  monitorización de latencia.
- Cuándo se revisa: si se aprueba Argon2id como dependencia, si OWASP actualiza
  su recomendación de scrypt o si la medición de latencia del alta supera el
  presupuesto.
