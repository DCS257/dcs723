# ADR 0004: Convenciones de nombres

- **Estado:** Aceptado
- **Fecha:** 2026-12-12

## Contexto

La plantilla mezclaba nombres en `PascalCase`, `camelCase` y `kebab-case` para
archivos del mismo tipo. La base de datos no tenía una regla escrita para
constraints ni índices. Esa ausencia obliga a decidir en cada cambio y produce
diferencias que cuestan mantenimiento: imports rotos al renombrar, revisiones que
discuten estilo en lugar de diseño y búsquedas que dependen de recordar el casing.

Las reglas vinculantes están en `docs/standards/` y la constitución §4.4. Este ADR
registra las alternativas y el porqué de la decisión.

## Decisión

1. **Archivos `.ts` en `kebab-case`, archivos `.tsx` en `PascalCase`.**
   `kebab-case` es la convención de Angular y NestJS, coincide con scripts y
   documentación, y reduce la regla a dos líneas. Los componentes React conservan
   `PascalCase` porque su nombre de archivo coincide con el símbolo exportado y
   así lo espera el ecosistema.
2. **Carpetas en `kebab-case` y nombres en inglés.** El repositorio no mezcla
   idiomas en rutas y evita depender de mayúsculas en sistemas de archivos
   sensibles a ellas.
3. **Símbolos por rol, no por patrón genérico.** Puertos con el rol o
   `<Agregado>Repository`, adaptadores `<Tecnología><Rol>`, casos de uso
   `<Verbo><Agregado>` sin sufijo y errores `<Agregado><Condición>Error`. Se
   prohíben las clases `Service`, `Manager`, `Helper`, `Util` y `Processor`
   porque esconden responsabilidades.
4. **Base de datos en `snake_case`, tablas en plural, PK `id` y FK
   `<tabla_singular>_id`.** Los constraints usan los nombres por defecto de
   PostgreSQL (`<tabla>_pkey`, `<tabla>_<columnas>_key`,
   `<tabla>_<columna>_fkey`, `<tabla>_<columna>_check`) y los índices
   `idx_<tabla>_<columnas>`.
5. **Migraciones `<timestamp>_<verbo>_<sujeto>.js`.** El timestamp lo genera
   `node-pg-migrate`; el verbo va en imperativo y el sujeto en inglés.
6. **Specs en carpeta `NNNN-english-kebab/` con `spec.md`, `plan.md` y
   `tasks.md`.** Los ADR siguen planos en `docs/adr/`. Un ADR es un registro
   inmutable; una spec es una unidad de trabajo con varios artefactos que
   evolucionan por separado.
7. **La automatización se limita a lo que ESLint puede comprobar.** El casing de
   archivos, carpetas y símbolos es `[ESLint]`. Los nombres de documentación,
   specs y ADR son `[Revisión]`. Los booleanos son `[Revisión]` porque
   `naming-convention` no infiere tipos sin anotación explícita.

## Alternativas consideradas

| Alternativa | Por qué se descartó |
| --- | --- |
| `PascalCase` para todos los `.ts` | Incoherente con scripts y documentación, y obliga a renombrar tests y utilidades que no exportan un tipo. |
| `camelCase` para todos los `.ts` | Choca con la convención de Angular/NestJS y con la mayoría de archivos de configuración del ecosistema. |
| `kebab-case` también para `.tsx` | El ecosistema React asocia el archivo al componente; renombrar `UserCard.tsx` a `user-card.tsx` rompe esa correspondencia sin ganancia. |
| Permitir `PascalCase` y `kebab-case` según la carpeta | Duplica la regla y `check-file` no puede expresar “el archivo se llama como su export principal”. |
| Nombrar constraints manualmente con prefijo propio | PostgreSQL ya genera nombres estables y predecibles; un prefijo propio obliga a recordar una tabla de abreviaturas sin mejorar la consulta. |
| Validar documentación y specs con ESLint | ESLint no lintá `.md`. Un script de CI es posible, pero hoy no hay volumen de specs que lo justifique. |

## Consecuencias

- Renombrar un archivo `.ts` obliga a actualizar sus imports; el compilador lo
  detecta en el mismo cambio.
- Los tests se renombran junto al archivo probado y mantienen la ruta espejo.
- La revisión de nombres de documentación y specs sigue siendo manual hasta que
  exista un volumen que justifique un check de CI.
- Los nuevos proyectos generados reciben las plantillas de spec, plan y tasks, y
  no tienen que deducir la estructura.

## Referencias

- `docs/standards/database.md`
- `docs/standards/code.md`
- `docs/standards/files-and-directories.md`
- `docs/constitution.md` §4.3 y §4.4
