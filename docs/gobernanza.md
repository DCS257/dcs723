# Gobernanza — dcs723

> Parte A: reglas operativas. Cada regla cita el incidente que la originó y a su
> dueño. Parte B: contexto vigente. No prevalece sobre `docs/constitution.md` ni
> sobre las especificaciones aprobadas.

## A. Reglas

**R-1 — Antes de actuar, todo agente lee `AGENTS.md`, `docs/constitution.md`,
`docs/gobernanza.md` y las especificaciones relevantes.**
*Incidente:* el protocolo de lectura obligatoria era incumplible porque los
documentos que exigía no existían.
*Dueño:* todos.

**R-2 — Solo hay un módulo `En alcance` a la vez y lo declara el propietario
humano. El agente no deduce el alcance del documento de entrada.**
*Incidente:* tres decisiones de alcance dependían del criterio de cada agente; el
documento de entrada contenía dos módulos y nadie había dicho cuál tocaba.
*Dueño:* orchestrator.

**R-3 — Toda aprobación se registra con aprobador y fecha en el artefacto de su
fase. La registra el agente dueño del artefacto a solicitud del orchestrator. Una
aprobación conversacional no supera una puerta.**
*Incidente:* la ficha del módulo afirmó dos veces, como presente, un estado que ya
era falso («las especificaciones no existen todavía»).
*Dueño:* orchestrator.

**R-4 — Los criterios de aceptación usan `CA-n` y el formato «Dado …, cuando …,
entonces …». Describen un resultado observable, no una tarea técnica.**
*Incidente:* la plantilla de especificación y las reglas usaban prefijos distintos
(`AC-` frente a `CA-`) para el mismo objeto.
*Dueño:* requirements-analyst.

**R-5 — El glosario y las reglas transversales son únicos y del proyecto, no de un
módulo. Todo requisito pertenece a un módulo `En alcance`.**
*Incidente:* dos artefactos con el mismo campo de estado divergieron; el criterio
se generalizó a todo lo que afecta a más de un módulo.
*Dueño:* requirements-analyst.

**R-6 — Toda desviación de una norma externa se declara con motivo y riesgo
residual.**
*Incidente:* dos desviaciones de OWASP se declararon en el mismo documento que
aprobaba los requisitos, sin estado ni condición de revisión; una de ellas acabó
siendo la única prueba de lo que no se cumplía.
*Dueño:* requirements-analyst.

**R-7 — Toda escritura externa se confirma releyendo el elemento. Un timeout no
significa que no se escribió: se relee antes de reintentar.**
*Incidente:* el `POST` de una historia se agotó y el sistema externo sí la había
creado; se detectó por un hueco en la numeración de `ref`.
*Dueño:* quien escribe.

**R-8 — El estado de idempotencia de una integración se versiona en la rama de
integración y por defecto (`develop`), no en una rama de fase.**
*Incidente:* el estado de idempotencia vivía solo en una rama de fase y la capa de
integración no resolvía ningún elemento desde la rama por defecto.
*Dueño:* orchestrator.

**R-9 — El estado de una tarjeta lo mueve quien produjo el cambio, y solo a través
de la capa de integración del repositorio.**
*Incidente:* una tarea cerrada dejó su historia en `New` sin que nadie lo viera.
*Dueño:* el agente que ejecuta la fase.

**R-10 — Una regla sin incidente citado no entra, y una cuyo incidente ya no se
reproduce se borra. Las reglas no se acumulan: se sustituyen.**
*Incidente:* 47 reglas para un módulo, con una de cada cuatro correcciones
arreglando otra corrección.
*Dueño:* orchestrator.

**R-11 — Los identificadores `MOD-<NNN>` y `SPEC-<NNN>` son series globales y un
número no se reutiliza aunque su artefacto se descarte.**
*Incidente:* una historia se retiró antes de publicarse y su número no se
reutilizó, para que un `ref` antiguo del tablero nunca apunte a otro elemento.
*Dueño:* requirements-analyst (asigna), orchestrator (verifica en la puerta).

**R-12 — Todo requisito de seguridad cumple las ediciones vigentes de OWASP Top 10
(web) y OWASP API Security Top 10, cita la categoría que mitiga y se verifica en el
informe con la fecha de consulta. La edición no se congela.**
*Incidente:* la constitución fijaba controles concretos pero ninguna referencia
externa verificable, y seis criterios de proveedor quedaron «no verificado» sin
dueño ni fecha.
*Dueño:* requirements-analyst (declara), test-engineer (verifica).

**R-13 — El diseño UX/UI se aprueba por el propietario en la Puerta 3b, tras el
diseño funcional y previa revisión de conformidad del designer. Los prototipos sin
acta aprobada no son normativos y no se implementan.**
*Incidente:* un conjunto de prototipos existía en el repositorio sin versionar y
fuera de todo flujo; las pantallas se implementaron con un estilo mínimo y la
verificación no lo detectó, porque el diseño funcional no fijaba aspecto y el
agente designer tenía prohibido el sistema de diseño.
*Dueño:* designer (revisa y registra), orchestrator (verifica en la puerta).

**R-14 — Cada fase del ciclo se ejecuta en su propia rama
`feat/MOD-<NNN>-fase<N>-<slug>`, creada antes de producir los artefactos de esa
fase, según `runbook/git.md`. Los artefactos de gobierno siguen en `develop`.**
*Incidente:* la Fase 0 se ejecutó sobre `develop` sin rama de fase: la obligación
solo constaba en `runbook/git.md`, que además no listaba rama para las fases 0, 4
ni 7, y `docs/gobernanza.md` no la exigía.
*Dueño:* orchestrator.

**R-15 — Ninguna prueba depende del timeout por defecto de 5 s de Vitest. Las
que ejecutan herramientas costosas (p. ej. axe-core) o recorren varios estados
declaran un timeout explícito proporcionado a su coste, y el criterio de verde es
el runner de CI, no solo la máquina local.**
*Incidente:* el job `test` del pipeline #155 falló porque los tests de axe en
`Conformance.test.tsx` superaban los 5 s en el runner del NAS; al expirar, el
`axe.run` en vuelo siguió activo y el test siguiente falló en cascada con «Axe
is already running».
*Dueño:* test-engineer (declara y verifica en CI); implementer (pruebas
unitarias).

## B. Contexto

### B.1 Entorno

- Monorepo con `apps/web`, `apps/api` y `packages/database`. Node LTS, pnpm.
- Rama de integración y por defecto: `develop`.
- La documentación se escribe en español; el código y sus identificadores, en
  inglés.
- Constitución vigente: **1.0.0**.
- Base de seguridad: **ediciones vigentes** de OWASP Top 10 (web) y OWASP API
  Security Top 10. No se congelan: al publicarse una edición nueva, pasa a ser la
  vigente (R-12).
- Seguimiento del trabajo: Taiga en modo kanban; ver `runbook/taiga.md`.

### B.2 Decisiones vigentes

| Decisión | Motivo | Fuente |
|---|---|---|
| Empezar cada fase por la especificación, no por el código | El código sin criterios verificables no se puede verificar | `docs/constitution.md`, flujo de desarrollo |
| Una especificación es un archivo; el plan vive aparte en `docs/plan/` | Cada artefacto se aprueba en una puerta distinta y con autor distinto | `docs/adr/0005-estructura-de-especificaciones.md` |
| Taiga es la herramienta de seguimiento: historias y tareas, sin hitos ni epics | Una tarea exige historia padre y un hito modela un sprint, no un módulo | `runbook/taiga.md` |
| Seguir el trabajo con un tablero kanban, no con sprints | La unidad de control es la puerta, no el intervalo de tiempo | `runbook/taiga.md` §Tablero |
| Un corte de implementación activo a la vez, coherente con el módulo único | Un límite de una historia era inalcanzable: las dependencias cruzan historias | R-2 |
| Un solo módulo `En alcance` a la vez | Evita decidir sobre trabajo en construcción | R-2 |
| `develop` es la rama de integración y por defecto; `master` queda como liberación | El flujo de módulos y el estado de idempotencia viven en `develop` | `docs/constitution.md` §14.1, `runbook/git.md` |
| Las pruebas unitarias las escribe el implementer bajo `tests/`; integración, contrato y E2E son del test-engineer | El estándar ya ubica todas las pruebas bajo `tests/` en ruta espejo | `AGENTS.md`, `docs/standards/files-and-directories.md` |
| El UX/UI se aprueba por el propietario en la Puerta 3b tras el diseño funcional y previa revisión de conformidad del designer; sistema visual normativo en `docs/design/prototypes/system.md` | El diseño funcional no fija apariencia y el hueco se rellenó improvisando CSS | R-13, `AGENTS.md`, `runbook/design.md` |
| Al aprobarse la Puerta 5, las historias del módulo pasan a `Archived` en Taiga mediante la capa de integración | Cierra el ciclo del módulo en el tablero y evita confundir una historia entregada con una en curso | Decisión del propietario (dcs, 2026-12-17); `runbook/taiga.md` §Tablero, R-9 |
| En MOD-001 (piloto), los presupuestos wall-clock se verifican en el entorno local de referencia; en CI sobre el NAS se miden y reportan, y solo bloquean los controles deterministas (consultas por alta y presupuestos con hasher rápido) | El runner del NAS tiene CPU limitada (scrypt ~721 ms frente a ~338 ms local) y un presupuesto absoluto de tiempo no es fiable en ese entorno | Decisión del propietario (dcs, 2026-12-17); P-1 en `docs/plan/SPEC-001.md` y `docs/architecture/MOD-001-registration.md` |

### B.3 Problemas conocidos

| Problema | Estado | Dueño |
|---|---|---|
| La constitución heredada fijaba la estructura de especificaciones por carpetas; la base v1.0.0 adoptó un archivo por especificación el 2026-12-17 | Resuelto | orchestrator |
| La constitución heredada fijaba `main` como rama principal; la base v1.0.0 fija `develop` el 2026-12-17 | Resuelto | orchestrator |
| Los prototipos UX/UI existían sin versionar y fuera de todo flujo; la base v1.0.0 incorpora el procedimiento de la Puerta 3b y la revisión de conformidad (R-13) el 2026-12-17 | Resuelto | designer |

### B.4 Lo que no va aquí

- Historial de cambios: lo cuenta `git log`.
- Decisiones con fecha y alternativas: van a `docs/adr/`.
- Cómo se ejecuta un procedimiento: va a `runbook/`.
- Lo que se comprueba con un comando: se comprueba.
