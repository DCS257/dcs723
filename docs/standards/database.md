# Convenciones de base de datos

Aplican a PostgreSQL y a las migraciones de `packages/database/migrations/`.
Los identificadores se escriben en inglés; la prosa de este documento va en
español.

## Identificadores

- `[Revisión]` Usa `snake_case` en minúsculas. PostgreSQL pliega los
  identificadores sin comillas a minúsculas; si necesitas comillas, el nombre no
  sigue esta convención.
- `[Revisión]` Tablas en plural: `users`, `orders`, `order_items`.
- `[Revisión]` Columnas en singular: `email`, `total_amount`, `created_at`.
- `[Revisión]` Clave primaria `id` de tipo `uuid` con `gen_random_uuid()`:

  ```sql
  id uuid PRIMARY KEY DEFAULT gen_random_uuid()
  ```

- `[Revisión]` Clave foránea `<tabla_singular>_id`: `user_id`, `order_id`. Si una
  tabla referencia dos veces la misma tabla, añade el rol:
  `owner_user_id`, `assignee_user_id`.
- `[Revisión]` Booleanos con prefijo `is_`, `has_` o `can_`: `is_active`,
  `has_shipping_address`, `can_be_deleted`.
- `[Revisión]` Marcas de tiempo con sufijo `_at` y tipo `timestamptz`:
  `created_at`, `updated_at`, `deleted_at`. No uses `timestamp` sin zona horaria.
- `[Revisión]` Los nombres no usan palabras reservadas de SQL ni abreviaturas
  opacas. Prefiere `description` a `descr`.

## Constraints

- `[Revisión]` Usa los nombres por defecto de PostgreSQL. No inventes un
  prefijo propio para claves ni restricciones.
- `[Revisión]` Si necesitas un nombre explícito, sigue el patrón por defecto:

  | Tipo | Patrón por defecto | Ejemplo |
  | --- | --- | --- |
  | Clave primaria | `<tabla>_pkey` | `users_pkey` |
  | Unique | `<tabla>_<columnas>_key` | `users_email_key` |
  | Clave foránea | `<tabla>_<columna>_fkey` | `orders_user_id_fkey` |
  | Check | `<tabla>_<columna>_check` | `orders_total_amount_check` |
  | Exclusión | `<tabla>_<columna>_excl` | `bookings_room_id_excl` |

- `[Revisión]` Las restricciones `CHECK` describen una regla de negocio y llevan
  un nombre explícito solo cuando el nombre automático sea ambiguo.
- `[Revisión]` No desactives una `FOREIGN KEY` para evitar un error de datos.
  Corrige los datos o define la acción `ON DELETE` / `ON UPDATE` que corresponda.

## Índices

- `[Revisión]` Nombre `idx_<tabla>_<columnas>`: `idx_orders_user_id`,
  `idx_orders_status_created_at`.
- `[Revisión]` Un índice existe por una consulta real. Documenta la consulta en
  la migración o en el ADR que lo justifica.
- `[Revisión]` Los índices únicos usan el nombre por defecto de la restricción
  (`<tabla>_<columnas>_key`), no `idx_`.
- `[Revisión]` Los índices parciales añaden el sufijo `_partial`:
  `idx_orders_user_id_pending_partial`.

## Migraciones

- `[ESLint]` El archivo se llama
  `<timestamp>_<verbo>_<sujeto>.js`, con `snake_case` y palabras en inglés.
  `node-pg-migrate` genera el timestamp; no lo escribas a mano.
- `[Revisión]` El verbo es una acción en imperativo: `create`, `add`, `drop`,
  `rename`, `backfill`.
- `[Revisión]` El sujeto describe el cambio completo en una o varias palabras:
  `users`, `email_to_users`, `orders_status_index`.

Ejemplos:

```text
1730000000000_create_users.js
1730000001000_add_email_to_users.js
1730000002000_create_orders_user_id_index.js
```

Reglas de cambio:

- `[Revisión]` Una migración = un cambio lógico. No mezcles una tabla nueva con
  un índice no relacionado.
- `[Revisión]` Toda migración implementa `up` y `down`. Si el `down` pierde datos
  de forma inevitable, dilo en el propio archivo y en la especificación.
- `[Revisión]` No edites una migración ya aplicada. Corrige con una migración
  nueva.
- `[Revisión]` Los cambios destructivos (`DROP`, `ALTER TYPE`, renombrados)
  siguen la estrategia de migración segura de la constitución §7.
- `[Revisión]` Usa transacciones cuando el motor lo permita y el cambio sea
  atómico.

## Verificación

| Regla | Etiqueta |
| --- | --- |
| Nombre de archivo de migración | `[ESLint]` |
| Identificadores, constraints e índices | `[Revisión]` |
| Contenido y reversibilidad de la migración | `[Revisión]` |
