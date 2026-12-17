# Base de datos

## Configuración de conexión

La API y las migraciones construyen la URL de conexión con
`POSTGRES_USER`, `POSTGRES_PASSWORD`, `POSTGRES_IP`, `POSTGRES_PORT` y
`POSTGRES_DB` cuando `POSTGRES_IP` está definida. `DATABASE_URL` solo se usa
como override si `POSTGRES_IP` está vacía.

`POSTGRES_IP` es la IP o host del servidor PostgreSQL: `db` dentro de Docker
Compose, una IP/host externo en otros entornos y `localhost` si la API o las
migraciones se ejecutan directamente en el host (por ejemplo, `pnpm dev` o
`pnpm db:migrate`). `POSTGRES_HOST_PORT` es únicamente el puerto publicado en el
host por el servicio `db` de `docker-compose.yml`.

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
