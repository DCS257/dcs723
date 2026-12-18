# Inventario de módulos

> Única fuente del estado de un módulo. La ficha del módulo no repite el estado.
> Solo puede haber **un módulo `En alcance` a la vez**, y lo indica el propietario
> humano (R-2).

## Módulos detectados

| MOD | Nombre | Estado | Aprobado por | Fecha |
|---|---|---|---|---|
| MOD-001 | Módulo de Registro | Entregado | dcs | 2026-12-17 |
| MOD-002 | Módulo de Login | Especificado | dcs | 2026-12-18 |
| MOD-003 | Módulo de Recuperar contraseña | Detectado | — | — |
| MOD-004 | Configuración | Detectado | — | — |
| MOD-005 | Dashboard | Detectado | — | — |
| MOD-006 | Operaciones | Detectado | — | — |
| MOD-007 | Histórico | Detectado | — | — |
| MOD-008 | Estadísticas | Detectado | — | — |

Estados admitidos: `Detectado`, `En alcance`, `Especificado`, `Verificado`, `Entregado`.

## Alcance aprobado

- Módulo en alcance: `MOD-002` — Módulo de Login
- Orden de implementación: `1. MOD-001` — Módulo de Registro; `2. MOD-002` — Módulo de Login
- Aprobado por: dcs · Fecha: 2026-12-18

## Notas

- El identificador `MOD-<NNN>` es global y no se reutiliza aunque el módulo se
  descarte (R-11).
- Un módulo pasa a `Especificado` cuando su especificación queda aprobada, a
  `Verificado` cuando la verificación es `CONFORME`, y a `Entregado` cuando se
  aprueba la Puerta 5.
