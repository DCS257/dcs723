# Módulo: <nombre>

- **Identificador:** MOD-<NNN>
- **Origen:** `docs/inputs/<documento>.md`, sección <n>
- **Aprobado por:** <nombre> · **Fecha:** <AAAA-MM-DD>
- **Specs:** SPEC-<NNN> (o «pendiente»)

## Propósito
Qué problema de negocio resuelve y a quién sirve. Sin implementación.

## Alcance
Qué incluye y, explícitamente, qué no.

## Actores y procesos
Quién interviene y qué procesos cubre.

## Requisitos
- REQ-001: <enunciado> — Fuente: `<documento>`, sección <n>.
- REQ-002: <enunciado> — **Supuesto:** <por qué se deduce> (requiere confirmación).
- REQ-003: <enunciado de seguridad> — OWASP: <categoría>.

## Capacidades funcionales (US)
- US-001: Como <actor>, quiero <capacidad> para <beneficio>.
  - Spec: SPEC-<NNN> · Criterios: CA-1, CA-3 · Taiga `ref`: pendiente.

## Reglas de negocio
Las de este módulo. Las que afectan a más de uno van a
`docs/requirements/reglas-transversales.md` como `RT-n`.

## Dependencias entre módulos
De qué depende y qué depende de él.

## Publicación
- **Aprobado por:** <nombre> · **Fecha:** <AAAA-MM-DD>
- **Estado de idempotencia:** `.taiga/state.json`
- **Historias y tareas:** `<US-KEY>` → `ref` <n> · `<TASK-KEY>` → `ref` <n>

## Preguntas abiertas
- [ ] P-1: <pregunta> — Bloquea: REQ-00X — Responde: <humano>.

## Desviaciones declaradas
- D-1: <norma> — Motivo: <…> — Riesgo residual: <…> — Estado: aceptada / pendiente.
