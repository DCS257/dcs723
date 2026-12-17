# Runbook

Procedimientos, no normas. Un runbook dice **cómo se hace** y **cómo se comprueba
que se hizo**; lo que se exige vive en `docs/gobernanza.md` y en
`docs/constitution.md`. Si un procedimiento necesita justificarse, la
justificación va al ADR y aquí queda el comando.

## Índice

| Archivo | Contiene |
|---|---|
| `git.md` | Ramas por módulo y fase, commits, PRs y fusión |
| `taiga.md` | Tablero, publicar, asignar y mover estado |
| `base-de-datos.md` | Migraciones: crear, aplicar, revertir |
| `entorno-local.md` | Contenedores, variables y arranque |
| `verificacion.md` | Pruebas, cobertura e informe |
| `design.md` | Prototipos UX/UI, revisión de conformidad y Puerta 3b |

## Convenciones

- Cada procedimiento empieza por el comando y termina por **cómo se verifica**.
- Todo comando es copiable y lleva sus `<placeholders>` marcados.
- Si un comando no existe o no se ha probado, se dice; no se inventa.
- Vive con el código: se versiona y se revisa en el mismo PR que lo cambia.

## Qué no entra aquí

| Contenido | Dónde va |
|---|---|
| Qué se exige y a quién | `docs/gobernanza.md` |
| Por qué se decidió así, con alternativas | `docs/adr/` |
| Invariantes técnicos | `docs/constitution.md` |
| Quién aprueba y cuándo | `AGENTS.md` |
| Historial de cambios | `git log` |

La prueba de que está bien: un agente nuevo puede ejecutar el ciclo completo sin
leer una norma y aun así no saltarse ninguna puerta.
