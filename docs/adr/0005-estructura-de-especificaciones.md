# ADR 0005: Una especificación, un archivo; el plan vive aparte

- **Estado:** Aceptado — adoptado en `docs/constitution.md` v1.0.0 el 2026-12-17
- **Fecha:** 2026-12-17
- **Contexto:** La estructura heredada de la plantilla organizaba cada
  especificación en una carpeta (`specs/NNNN-english-kebab/`) con `spec.md`,
  `plan.md` y `tasks.md`. La metodología que este proyecto aplica separa los
  artefactos por **puerta**: la especificación se aprueba en la Puerta 2 y el
  plan en la Puerta 3, con revisores y criterios distintos.

## Decisión

- Una especificación es **un archivo**: `specs/SPEC-<NNN>-<slug>.md`.
- El plan es **otro archivo**: `docs/plan/SPEC-<NNN>.md`, escrito por el
  arquitecto en la Fase 3.
- Las tareas no viven en el repositorio como lista: son la tabla del plan y, una
  vez publicadas, elementos de Taiga con su `ref` en `.taiga/state.json`.

## Alternativas consideradas

| Opción | Por qué no |
|---|---|
| Carpeta por especificación con `spec.md`, `plan.md` y `tasks.md` | Los tres archivos se crean en momentos distintos y los aprueba el humano en puertas distintas; una carpeta que nace vacía invita a rellenarla antes de tiempo, y el plan acaba escrito por quien escribió la especificación, que es justo la separación de incentivos que se quiere evitar |
| Un archivo por especificación con el plan dentro | El plan cambia más que la especificación y arrastra aprobaciones: cada cambio de tarea reabriría un documento aprobado |
| Dejar la estructura actual y no tocar la constitución | El proyecto seguiría teniendo una especificación sin plan aprobable por separado, y las plantillas no corresponderían a ningún artefacto real |

## Consecuencias

- Positivas: cada artefacto corresponde a una puerta y a un autor; el plan puede
  cambiar sin reabrir la especificación aprobada.
- Negativas asumidas: la relación especificación–plan depende de una referencia
  (`SPEC-<NNN>`), no de una carpeta compartida.
- Riesgo residual: si el número de especificaciones crece, `specs/` y `docs/plan/`
  pueden desalinearse. Se comprueba en la Puerta 3: no se aprueba un plan sin su
  especificación aprobada.

## Regla adoptada en la constitución (§3.2, último punto)

Texto incorporado en la versión base v1.0.0 de `dcs723` el 2026-12-17:

```
- Cada especificación es un archivo `specs/SPEC-<NNN>-<slug>.md`, escrito con
  `docs/templates/especificacion.md`. Su plan técnico vive en
  `docs/plan/SPEC-<NNN>.md`, escrito con `docs/templates/plan.md`. Las tareas son
  la tabla del plan y, una vez publicadas, elementos de Taiga. Estructura
  decidida en `docs/adr/0005-estructura-de-especificaciones.md`.
```

Sustituye a la regla heredada de la plantilla, que organizaba las
especificaciones en `specs/NNNN-english-kebab/` con `spec.md`, `plan.md` y
`tasks.md`. La regla entra directamente en la versión base v1.0.0 de la
constitución de `dcs723`.

## Cuándo se revisa

Si el volumen de especificaciones hace que dos rutas separadas (`specs/` y
`docs/plan/`) cuesten más que una carpeta, o si una revisión de la constitución
cambia el flujo de aprobación por puertas.
