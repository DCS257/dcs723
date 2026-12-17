# Git

## Ramas

- La rama de integración y por defecto es `develop`. Las ramas de módulo nacen de
  ella y vuelven a ella; `master` queda como rama de liberación.
- Integración por módulo, desde `develop`:
  `feat/MOD-<NNN>-<slug>`
- Una rama por fase, dentro de la anterior:
  `feat/MOD-<NNN>-fase0-alcance`
  `feat/MOD-<NNN>-fase1-requisitos`
  `feat/MOD-<NNN>-fase2-especificacion`
  `feat/MOD-<NNN>-fase3-arquitectura`
  `feat/MOD-<NNN>-fase4-publicacion`
  `feat/MOD-<NNN>-fase5-implementacion`   (se puede dividir por TASK)
  `feat/MOD-<NNN>-fase6-verificacion`
  `feat/MOD-<NNN>-fase7-entrega`
- Los artefactos de gobierno (`AGENTS.md`, `docs/gobernanza.md`,
  `docs/requirements/inventario.md`, el estado de idempotencia de la integración)
  van a `develop`, no a la rama del módulo.
- El módulo se cierra con una PR de `feat/MOD-<NNN>-<slug>` a `develop`, tras la
  Puerta 5. Cada fase tiene ya su propia PR dentro de la rama del módulo.

## Commits

    <tipo>(<MOD|TASK|SPEC>): <asunto en imperativo>

Tipos: `feat`, `fix`, `docs`, `refactor`, `test`, `chore`.

## PRs

Una PR por fase, con el artefacto de esa fase. Antes de pedir revisión:

    pnpm lint && pnpm typecheck && pnpm test

## Fusión

La fusión la aprueba el propietario humano. Si se hace en local:

    git checkout develop
    git merge --no-ff feat/MOD-<NNN>-<slug>
    git push

Verificación: `git log --graph --oneline -5` muestra el merge con `--no-ff` y la
rama queda borrada tras fusionar.
