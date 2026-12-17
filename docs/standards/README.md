# Estándares de nomenclatura

Este directorio contiene las convenciones de nombres que aplican al código, los
archivos y la base de datos. La constitución fija el principio; estos estándares
lo detallan y los ADR registran el porqué de las decisiones con más de una
alternativa razonable.

## Precedencia

1. `docs/constitution.md`
2. Los estándares de este directorio
3. Los ADR de `docs/adr/`

Si un estándar contradice la constitución, prevalece la constitución. Si un ADR
contradice un estándar, prevalece el estándar y hay que corregir el ADR o
sustituirlo por uno nuevo.

## Índice

| Documento | Alcance |
| --- | --- |
| [`database.md`](./database.md) | Esquemas, tablas, columnas, constraints, índices y migraciones. |
| [`code.md`](./code.md) | Símbolos, puertos, adaptadores, casos de uso, errores y DTOs. |
| [`files-and-directories.md`](./files-and-directories.md) | Nombres de archivos, carpetas, scripts, documentación, ADR y specs. |

## Etiquetas de cumplimiento

Cada regla indica cómo se verifica:

| Etiqueta | Significado |
| --- | --- |
| `[ESLint]` | La regla se comprueba automáticamente en `pnpm lint` y bloquea el commit. |
| `[CI]` | La regla se comprueba en el pipeline; no necesariamente en local. |
| `[Revisión]` | La regla se verifica en revisión de código. No hay automatización. |

No se etiqueta como automática una regla que ESLint no pueda comprobar de forma
fiable. Si una etiqueta deja de ser cierta, se corrige el estándar en el mismo
cambio que altera la herramienta.

## Cuándo añadir una regla

Añade una regla solo cuando dos personas razonables elegirían distinto y la
divergencia tenga un coste real de mantenimiento. Las preferencias sin impacto
técnico no se convierten en normas.

Si una regla necesita una excepción, la excepción se documenta junto a la regla.
Si la excepción es estructural, se registra en un ADR.
