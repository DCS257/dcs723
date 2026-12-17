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
| Plantilla | `kebab-case.md` | `especificacion.md` |
| Estándar | `kebab-case.md` | `files-and-directories.md` |

- `[Revisión]` `NNNN` son cuatro dígitos correlativos y no se reutilizan.
- `[Revisión]` El número del archivo coincide con el título del ADR:
  `0004-naming-conventions.md` → `# ADR 0004: ...`.
- `[Revisión]` Los ADR son archivos planos en `docs/adr/`. No se agrupan en
  carpetas porque son registros inmutables, no unidades de trabajo.
- `[Revisión]` La ficha del módulo vive en
  `docs/requirements/MOD-<NNN>-<slug>.md`. Es la excepción a `kebab-case` por el
  identificador.
- `[Revisión]` El diseño funcional vive en `docs/design/MOD-<NNN>-<slug>.md`.
- `[Revisión]` El paquete UX/UI aprobado vive en `docs/design/prototypes/`:
  `README.md` (acta), `system.md` (sistema visual normativo), `system.html`
  opcional (vista previa no normativa) y las pantallas HTML en inglés
  `kebab-case`.
- `[Revisión]` Los HTML de `docs/design/prototypes/` son referencia de UX/UI, no
  código de producción: `apps/` y `packages/` no los importan ni dependen de
  ellos.

## Especificaciones

- `[Revisión]` Cada especificación es **un archivo**:
  `specs/SPEC-<NNN>-<slug>.md`, escrito con `docs/templates/especificacion.md`.
- `[Revisión]` `NNN` son tres dígitos correlativos y **no se reutilizan** aunque
  la especificación se descarte (R-11 de `docs/gobernanza.md`).
- `[Revisión]` El plan técnico vive aparte, en `docs/plan/SPEC-<NNN>.md`, escrito
  con `docs/templates/plan.md`. No se escribe plan sin especificación aprobada.
- `[Revisión]` Las tareas no se mantienen como lista en el repositorio: son la
  tabla del plan y, una vez publicadas, elementos de Taiga con su `ref` en
  `.taiga/state.json`.
- `[Revisión]` Motivo de esta estructura: ver
  `docs/adr/0005-estructura-de-especificaciones.md`.

## Contratos

- `[Revisión]` El contrato OpenAPI vive en `packages/contracts/openapi.yaml`. Lo
  crea el arquitecto en la Fase 3 y el implementer lo mantiene sincronizado.

## Verificación

| Regla | Etiqueta |
| --- | --- |
| `.ts`, `.tsx`, carpetas y archivos de configuración | `[ESLint]` |
| Scripts `.cjs` incluidos en `lint` | `[ESLint]` |
| Scripts de shell | `[Revisión]` |
| Documentación, ADR y specs | `[Revisión]` |
