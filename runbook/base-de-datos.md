# Base de datos

## Crear una migración

    pnpm --filter @dcs723/database migrate:create <nombre>

Una migración aplicada en un entorno compartido es inmutable.

## Aplicar y revertir

    pnpm db:migrate        # sube
    pnpm db:migrate:down   # baja una

Verificación: aplicar y revertir **tres veces** contra PostgreSQL real, y ejercer
las restricciones nuevas con filas de prueba (`NOT NULL`, `UNIQUE`, `CHECK`,
claves foráneas). Una migración que solo se probó al aplicar no está probada.

## Cambios destructivos

Expandir → migrar → contraer. La contracción va en una migración posterior.

## En despliegue

Las migraciones son un paso explícito del despliegue, nunca del arranque de la
aplicación.
