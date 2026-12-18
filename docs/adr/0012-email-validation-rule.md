# ADR 0012: Regla exacta de validación pragmática del correo electrónico

- **Estado:** Aceptado — Puerta 3a, 2026-12-17
- **Fecha:** 2026-12-17
- **Contexto:** `SPEC-001` (REQ-002, CA-2, CA-5, OQ-2 resuelta por el
  propietario), `MOD-001`. El propietario decidió validación pragmática, no RFC
  5322 completa: sin espacios (sin normalizar), una sola `@`, parte local y
  dominio con formato razonable y longitud máxima acotada; la regla exacta la
  concreta el arquitecto en el contrato OpenAPI de Fase 3a y se aplica igual en
  frontend y backend.

## Decisión

La regla exacta, publicada como `pattern` y límites en
`packages/contracts/openapi.yaml`, es:

- Longitud total: entre 3 y 254 caracteres.
- Sin ningún espacio ni carácter de control; no se recorta ni se normaliza.
- Exactamente una `@`.
- Parte local: 1 a 64 caracteres, formada por uno o más segmentos
  `[A-Za-z0-9_%+-]+` separados por un único punto; prohibidos punto inicial,
  final o consecutivos.
- Dominio: 1 a 253 caracteres, con al menos dos etiquetas separadas por punto;
  cada etiqueta `[A-Za-z0-9](?:[A-Za-z0-9-]{0,61}[A-Za-z0-9])?` (sin guion
  inicial/final); la última etiqueta (TLD) es alfabética
  `[A-Za-z]{2,63}`.
- Expresión regular canónica (ECMA-262), con final estricto:

```text
^(?=.{3,254}(?![\s\S]))(?=[^@]{1,64}@)(?=[^@]+@[^@]{1,253}(?![\s\S]))[A-Za-z0-9_%+-]+(?:\.[A-Za-z0-9_%+-]+)*@(?:[A-Za-z0-9](?:[A-Za-z0-9-]{0,61}[A-Za-z0-9])?\.)+[A-Za-z]{2,63}(?![\s\S])
```

La regla se implementa en un módulo puro compartido en `packages/contracts`
que consumen el esquema Zod de la API y el formulario del frontend; el contrato
OpenAPI es la fuente normativa de la regla.

## Alternativas consideradas

| Opción | Por qué no |
|---|---|
| RFC 5322 completa con expresiones regulares extensas | Difícil de mantener, lenta y con casos que no aportan valor real al alta; el propietario la descartó en OQ-2 |
| Validación mínima `texto@texto` | Acepta dominios y locales claramente inválidos y no acota longitudes; no cumple «formato razonable» |
| Rechazar cualquier TLD no alfabético o direcciones con `+`/`%` | Se ha permitido `+`, `%`, `_`, `-` en la parte local por ser habituales; se excluyen comillas, literales de IP y dominios internacionales sin punycode |
| Usar una librería de validación de correo (p. ej. `validator`) | Añade dependencia y no garantiza que frontend y backend usen la misma versión/regla; la regla es sencilla y compartible |

## Consecuencias

- Positivas: una sola regla exacta y verificable en contrato, API y frontend;
  acota longitudes y evita espacios y ambigüedades; encaja con la comparación
  literal de REQ-003.
- Negativas asumidas: se rechazan direcciones técnicamente válidas según RFC
  5322 (parte local entrecomillada, dominios literales `[IP]`, TLD no alfabético
  o dominios internacionales sin punycode). El usuario con un correo así no
  podrá registrarse.
- Riesgo residual: falsos negativos para direcciones poco comunes; si el
  producto necesita admitirlas se ampliará la regla en una nueva versión del
  contrato y con tests compartidos.
- Cuándo se revisa: si aparecen quejas de usuarios con correos válidos
  rechazados o si se internacionaliza el registro con dominios IDN.
