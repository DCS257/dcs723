# Convenciones de archivos y directorios

Los nombres de archivo y carpeta se escriben en inglés y en `kebab-case`, salvo
las excepciones indicadas. La prosa de la documentación va en español.

El sufijo `.jinja` es un detalle de esta plantilla: al validar un proyecto
generado no existe y el nombre que cuenta es el anterior al sufijo.

## Código

| Elemento | Convención | Ejemplo |
| --- | --- | --- |
| Archivo `.ts` | `kebab-case` | `create-user.ts`, `to-app-error.ts` |
| Test `.ts` | `<sujeto>.test.ts` en `kebab-case` | `create-user.test.ts` |
| Archivo `.tsx` | `PascalCase` | `UserCard.tsx`, `App.tsx` |
| Test `.tsx` | `<Componente>.test.tsx` | `UserCard.test.tsx` |
| Carpeta | `kebab-case` | `order-items/`, `http/express/` |
| Declaración de tipos | `<nombre>.d.ts` | `express.d.ts` |

Reglas:

- `[ESLint]` Todo `.ts` usa `kebab-case`, incluidos los tests.
- `[ESLint]` Todo `.tsx` usa `PascalCase`.
- `[ESLint]` Las carpetas usan `kebab-case` y no contienen mayúsculas.
- `[ESLint]` No se crean archivos `index.ts` como barrel. La única excepción es
  el punto de entrada `apps/api/src/index.ts`.
- `[Revisión]` El test vive en la ruta espejo del archivo probado dentro de
  `tests/`: `src/infrastructure/logging/logger.ts` →
  `tests/infrastructure/logging/logger.test.ts`.
- `[Revisión]` Un archivo exporta una responsabilidad principal. No agrupes
  utilidades no relacionadas para evitar crear un `utils.ts`.

## Configuración y puntos de entrada

- `[ESLint]` Los archivos de herramienta siguen `herramienta.config.ext`:
  `vite.config.ts`, `vitest.config.ts`, `playwright.config.ts`,
  `eslint.config.js`.
- `[Revisión]` Los puntos de entrada conservan su nombre convencional:
  `index.ts` para Node y `main.tsx` para Vite. Son la excepción documentada a la
  regla de `.tsx` en `PascalCase`.
- `[Revisión]` Los archivos que impone el ecosistema no se renombran:
  `Dockerfile`, `tsconfig.json`, `package.json`, `pnpm-lock.yaml`,
  `README.md`, `LICENSE`, `.gitignore`.

## Scripts

- `[ESLint]` Los scripts usan `kebab-case` y nombre en inglés:
  `generate-sonar-coverage.sh`, `init-env.sh`.
- `[Revisión]` Un script nuevo se añade a `scripts/` y se invoca desde
  `package.json`. No se duplica la lógica en el README ni en CI.

## Documentación

| Elemento | Convención | Ejemplo |
| --- | --- | --- |
| Documento | `kebab-case.md` | `logging-strategy.md` |
| ADR | `NNNN-english-kebab.md` | `0004-naming-conventions.md` |
| Plantilla | `kebab-case.md` | `spec-template.md` |
| Estándar | `kebab-case.md` | `files-and-directories.md` |

- `[Revisión]` `NNNN` son cuatro dígitos correlativos y no se reutilizan.
- `[Revisión]` El número del archivo coincide con el título del ADR:
  `0004-naming-conventions.md` → `# ADR 0004: ...`.
- `[Revisión]` Los ADR son archivos planos en `docs/adr/`. No se agrupan en
  carpetas porque son registros inmutables, no unidades de trabajo.
- `[Revisión]` El paquete UX/UI aprobado vive en `docs/design/prototypes/`:
  `README.md` (acta), `system.md` (sistema visual normativo), `system.html`
  opcional (vista previa no normativa) y las pantallas HTML en inglés
  `kebab-case`. Los HTML son referencia, no código de producción: `apps/` y
  `packages/` no los importan.

## Especificaciones

- `[Revisión]` Cada spec vive en su propia carpeta:
  `specs/NNNN-english-kebab/`.
- `[Revisión]` La carpeta contiene obligatoriamente:

  | Archivo | Responde a |
  | --- | --- |
  | `spec.md` | Qué debe pasar: contexto, alcance, comportamiento y criterios de aceptación. |
  | `plan.md` | Cómo se hará: diseño técnico, capas, alternativas, riesgos y verificación. |
  | `tasks.md` | Qué falta: tareas `T-N` enlazadas a los criterios `CA-N` y su evidencia. |

- `[Revisión]` `NNNN` son cuatro dígitos correlativos. El campo
  `Identificador: SPEC-NNNN` de `spec.md` coincide con el número de la carpeta.
- `[Revisión]` Las plantillas de los tres archivos están en `docs/templates/`:
  `spec-template.md`, `plan-template.md` y `tasks-template.md`.

## Verificación

| Regla | Etiqueta |
| --- | --- |
| `.ts`, `.tsx`, carpetas y archivos de configuración | `[ESLint]` |
| Scripts `.cjs` incluidos en `lint` | `[ESLint]` |
| Scripts de shell | `[Revisión]` |
| Documentación, ADR y specs | `[Revisión]` |
