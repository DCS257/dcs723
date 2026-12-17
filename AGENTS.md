# AGENTS.md — dcs723

## 1. Principio

La especificación es la fuente de verdad funcional. La constitución fija el marco
técnico. `gobernanza.md` fija las reglas operativas y guarda el contexto vigente.
`runbook/` explica cómo se ejecuta. Ningún agente sustituye una fuente por su
criterio.

## 2. Agentes

Cada agente decide lo que ningún otro puede decidir. Lo que solo ejecuta un
procedimiento escrito no es un agente: es un runbook.

| Agente | Decide | No decide |
|---|---|---|
| `orchestrator` | Qué se delega, qué puerta se solicita, si una fase puede cerrarse | Requisitos, tecnología ni veredictos |
| `requirements-analyst` | Qué es ambiguo, qué es supuesto, qué es desviación | Tecnología ni alcance |
| `solution-architect` | Opciones técnicas y sus concesiones; contrato OpenAPI; plan y tareas | Requisitos ni alcance |
| `designer` | Pantallas, estados, textos, accesibilidad y sistema visual a partir de la dirección aprobada por el propietario | Tecnología, requisitos ni dirección visual |
| `implementer` | Cómo se construye | Qué se construye ni si cumple |
| `test-engineer` | Si algo cumple la especificación | Qué se especifica ni qué se implementa |

## 3. Puertas

«Puerta» es **solo** una aprobación humana. Un control técnico que no requiere
intervención humana es **condición de salida** y no se numera como puerta.

| Puerta | Fase | Prepara | Qué se aprueba | Artefacto |
|---|---|---|---|---|
| 0 Alcance | 0 | orchestrator + analyst | Qué módulo se implementa y en qué orden | `docs/requirements/inventario.md` |
| 1 Requisitos | 1 | analyst | `REQ`, reglas de negocio y supuestos | Ficha del módulo (`docs/requirements/MOD-<NNN>-<slug>.md`) |
| 2 Especificación | 2 | analyst | `SPEC` y criterios `CA-n` | `specs/SPEC-XXX.md` |
| 3a Arquitectura, plan y diseño funcional | 3 | architect + designer | Arquitectura, ADR, contrato OpenAPI, plan y diseño funcional | `docs/architecture/`, `docs/adr/`, `packages/contracts/openapi.yaml`, `docs/plan/`, `docs/design/MOD-<NNN>-<slug>.md` |
| 3b UX/UI | 3 | designer + propietario | Sistema visual, prototipos de pantalla y su conformidad con el diseño funcional | `docs/design/prototypes/` (`README.md`, `system.md`, pantallas HTML) |
| 4 Publicación | 4 | orchestrator | Qué historias y tareas se publican, antes de escribir en Taiga | Ficha del módulo § Publicación (aprobado por/fecha) |
| 5 Entrega | 7 | orchestrator | Que la entrega del módulo se acepta | `docs/verification/<SPEC>.md` § Puerta 5 |

Correspondencia: fase 0 → 0, fase 1 → 1, fase 2 → 2, fase 3 → 3a y 3b, fase 4 →
4, fase 7 → 5. **Las fases 5 y 6 no tienen puerta.**

Una aprobación sin aprobador y fecha registrados no supera la puerta. La registra
el agente dueño del artefacto a solicitud del orchestrator. La Puerta 3b la
aprueba el propietario: el diseño UX/UI lo produce y lo decide fuera del ciclo de
agentes. La revisión de conformidad del `designer` es condición de salida previa
a la 3b y no se numera como puerta (ver `runbook/design.md`). Al aprobarse la
Puerta 5, el `orchestrator` mueve las historias del módulo a `Archived` en Taiga
a través de la capa de integración (`runbook/taiga.md` §Tablero).

## 4. Fases

**0 · Alcance** — `orchestrator` + `requirements-analyst`
Entrada: documento de requisitos. Se convierte a Markdown en `docs/inputs/`, se
detectan los módulos y se registra el inventario. El humano decide qué módulo y en
qué orden.
Salida: `docs/requirements/inventario.md`. Cierre: **Puerta 0**.

**1 · Requisitos** — `requirements-analyst`
Entrada: módulo `En alcance`. Extrae `REQ` funcionales y no funcionales, reglas de
negocio, actores, glosario, reglas transversales, preguntas abiertas y desviaciones
declaradas.
Salida: ficha del módulo. Cierre: **Puerta 1**.

**2 · Especificación** — `requirements-analyst`
Entrada: ficha aprobada. Normaliza, agrupa por dominio funcional, redacta criterios
`CA-n` y mantiene la trazabilidad hacia `REQ`.
Salida: una o varias `specs/SPEC-XXX.md`. Cierre: **Puerta 2**.

**3 · Arquitectura, plan y diseño** — `solution-architect` + `designer`
Entrada: especificaciones aprobadas. Se cierra en dos puertas:

- **3a · Arquitectura y diseño funcional.** El arquitecto define componentes,
  puertos, ADR, contrato OpenAPI, plan con `TASK` y presupuestos de rendimiento y
  accesibilidad. El diseñador define pantallas, estados, textos y accesibilidad.
  Salida: `docs/architecture/`, `docs/adr/`, `packages/contracts/openapi.yaml`,
  `docs/plan/`, `docs/design/MOD-<NNN>-<slug>.md`. Cierre: **Puerta 3a**.
- **3b · UX/UI.** El propietario define y aprueba el sistema visual y los
  prototipos fuera del ciclo de agentes y los deposita en
  `docs/design/prototypes/`. El diseñador audita su conformidad con el diseño
  funcional, escribe `system.md` y el acta `README.md` y reporta observaciones
  `F-n`. Corregidas o aceptadas como desviación (R-6), el propietario aprueba la
  **Puerta 3b**. Salida: `docs/design/prototypes/`.

**4 · Publicación** — `orchestrator`
Entrada: plan, diseño funcional y, cuando aplique, UX/UI aprobados. El plan
incluye las `TASK` de interfaz añadidas tras la Puerta 3b. Prepara el paquete de
publicación desde la ficha y el plan, y solicita la **Puerta 4** antes de escribir
en Taiga. Aprobada la puerta, publica historias y tareas con sus etiquetas, las
asigna y verifica releyendo.
Salida: sección `Publicación` de la ficha con aprobación previa, `ref` de historias
y tareas y estado de idempotencia. Cierre: **Puerta 4** antes de publicar; la
publicación verificada es condición de salida de la fase.

**5 · Implementación** — `implementer`
Entrada: tareas aprobadas. Implementa, escribe las pruebas unitarias bajo `tests/`
en ruta espejo, verifica cada migración contra PostgreSQL real, mantiene el contrato
OpenAPI (`packages/contracts/openapi.yaml`), aplica el sistema visual aprobado
cuando el módulo tenga UX/UI (`docs/design/prototypes/system.md`) y mueve las
tarjetas que cierra.
Salida: código, migraciones y evidencia de pruebas. Cierre: **condición de salida**
—implementación lista para pruebas—, sin aprobación humana.

**6 · Verificación** — `test-engineer`
Entrada: implementación terminada. Diseña y ejecuta pruebas de integración,
contrato y extremo a extremo; mide cobertura con base de datos; construye la matriz
de `CA`; verifica el mapeo OWASP, la conformidad visual con el sistema aprobado
cuando aplique y escribe el informe.
Salida: `docs/verification/<SPEC>.md`. Cierre: **veredicto**. `NO CONFORME` vuelve
a la fase 5.

**7 · Entrega** — `orchestrator`
Entrada: veredicto `CONFORME`. Comprueba requisitos cubiertos, ausencia de fallos
críticos, trazabilidad completa y que el tablero refleja lo real.
Salida: entrega del módulo. Cierre: **Puerta 5**.

## 5. Dónde vive cada cosa

| Contenido | Documento |
|---|---|
| Invariantes técnicos | `docs/constitution.md` |
| Reglas operativas con dueño y contexto vigente | `docs/gobernanza.md` |
| Comandos y procedimientos | `runbook/` |
| Decisiones con motivo y riesgo | `docs/adr/` |
| Vocabulario del dominio | `docs/requirements/glosario.md` |
| Reglas de negocio transversales | `docs/requirements/reglas-transversales.md` |
| Diseño funcional del módulo | `docs/design/MOD-<NNN>-<slug>.md` |
| Sistema visual del proyecto (tokens, componentes, contraste) | `docs/design/prototypes/system.md` |
| Prototipos UX/UI aprobados y su acta | `docs/design/prototypes/` |
