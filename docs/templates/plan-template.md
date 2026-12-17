# Plan: <nombre de la funcionalidad o del cambio>

- **Spec:** `specs/<NNNN>-<english-kebab>/spec.md`
- **Estado:** Borrador | Aprobado

## Enfoque técnico

Cómo se implementa el comportamiento de la spec. Decisiones de diseño con su
justificación, no una lista de tareas.

## Capas y archivos afectados

| Ruta | Cambio |
| --- | --- |
| `apps/api/src/...` | ... |
| `packages/database/migrations/...` | ... |

## Diseño y principios

- [ ] SRP: cada componente nuevo tiene una sola razón para cambiar.
- [ ] OCP: el comportamiento nuevo se añade extendiendo, no modificando código estable.
- [ ] LSP: las implementaciones de un puerto cumplen el mismo contrato (suite compartida).
- [ ] ISP: los puertos exponen solo los métodos que sus consumidores usan.
- [ ] DIP: los casos de uso dependen de puertos de `domain`, no de `infrastructure`.

## Alternativas consideradas

Qué otras opciones existían y por qué se descartaron. Si la decisión es
arquitectónica, se registra además como ADR.

## Riesgos y mitigación

| Riesgo | Mitigación |
| --- | --- |
| ... | ... |

## Estrategia de verificación

- [ ] Pruebas unitarias: ...
- [ ] Pruebas de integración: ...
- [ ] E2E: ...
- [ ] Verificación manual: ...
