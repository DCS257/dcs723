# Taiga

La única vía es la capa del repositorio. Sin llamadas HTTP propias, sin cambios
en la interfaz, sin base de datos.

## Variables

`TAIGA_URL`, `TAIGA_PROJECT`, `TAIGA_USER`, `TAIGA_PASS`, `TAIGA_TOKEN`.
Nunca en el repositorio; `TAIGA_USER` es una precondición: si no resuelve a un
usuario, el comando falla y no escribe.

## Conexión

    pnpm taiga:sync verify

Verificación: pasa todos los pasos, informa del modo de trabajo del proyecto
(backlog/kanban) y no deja elementos de prueba. Un `fetch failed` aquí es red, no
código: comprobar antes de diagnosticar.

## Tablero

El proyecto trabaja en **kanban**: sin sprints, sin hitos y sin backlog. El avance
se lee en la columna de la historia, y las columnas son los estados que el
proyecto ya tiene.

| Estado | Significa |
|---|---|
| `New` | publicada y sin empezar |
| `Ready` | planificada en un corte de implementación |
| `In progress` | Fase 5 en curso |
| `Ready for test` | Fase 6 en curso |
| `Done` | verificación `CONFORME` |
| `Archived` | entregada (Puerta 5 aprobada) o publicada y fuera de alcance |

Límite de trabajo en curso: **un corte de implementación activo**. Las historias
que el corte toca pasan a `In progress`; las demás permanecen en `Ready`. Un corte
puede abrir varias historias si las dependencias cruzan historias.

Quién mueve: el `orchestrator` publica en la Fase 4 y, al aprobarse la Puerta 5,
mueve las historias del módulo a `Archived`; el `implementer` mueve las tarjetas
que su trabajo cierra; el `test-engineer` mueve la historia según su veredicto.
Nadie mueve a mano en la interfaz, y una tarjeta sin mover no se cita como prueba
de avance.

## Publicar

    pnpm taiga:sync story --spec <SPEC> --key <US-KEY> ...
    pnpm taiga:sync task  --spec <SPEC> --key <TASK-KEY> --story <ref> ...

Sin hitos ni epics por módulo. Las tareas viven dentro de su historia.

**Todo elemento nace asignado a `TAIGA_USER`.** La capa resuelve su id una vez por
ejecución y lo envía en el `POST`, así que lo que se publica queda asignado sin un
paso posterior. No hay un paso de comprobación previa: si `TAIGA_USER` no
resolviera a un miembro del proyecto, la capa se detendría antes de enviar nada,
en lugar de publicar sin responsable.

Verificación: los `ref` se releen del proyecto leyendo también `assigned_to`, y se
registran en la ficha del módulo y en el estado local.

## Asignar

Lo que se publica ya nace asignado (ver «Publicar»). Este comando existe para lo
que ya estaba en el tablero y para reconciliar:

    pnpm taiga:sync assign --spec <SPEC> --key <KEY>
    pnpm taiga:sync assign --spec <SPEC> --all

`--all` existe solo aquí porque asignar es idempotente y reversible.

Verificación: se relee `assigned_to` de cada elemento.

## Mover estado

    pnpm taiga:sync status --spec <SPEC> --key <KEY> --status <nombre>

Requiere la `version` de la lectura previa (bloqueo optimista). Un `409` es un
conflicto: lo resuelve quien opera releyendo; el script no reintenta solo.

Verificación: el comando relee y muestra el estado nuevo. Al mover una tarea,
muestra también su historia padre y el estado en que está.

## Tras un fallo de red

No se reintenta a ciegas: se relee el proyecto. Un timeout no significa que no se
escribió; un `POST` agotado puede haber creado el elemento.
