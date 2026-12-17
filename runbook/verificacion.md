# Verificación

## Pruebas

    pnpm test
    pnpm test:coverage

Verificación: el umbral es el de `apps/api/vitest.config.ts` —80 % de líneas y
funciones, 70 % de ramas—, y no se rebaja para que pase. Si una prueba necesita
PostgreSQL, se le da una base real: medir la cobertura sin la base que ejercita
los adaptadores da un número más bajo y falso. La variable es `DATABASE_URL`
(ver `.env.example`), hoy fijada en la configuración de pruebas; las pruebas de
integración que existan en el futuro deben apuntar a una base propia.

En CI no hay PostgreSQL en el job: el runner de QNAP usa `network_mode = "host"`,
y Docker no permite combinar esa red con los `services` (links). Por eso el NAS
mantiene un contenedor permanente `dcs-db` (`postgres:16-alpine`, solo en
`127.0.0.1:5432`, volumen `dcs-db`) y el job apunta
`TEST_DATABASE_URL`, `MIGRATE_TEST_DATABASE_URL` y `PERF_TEST_DATABASE_URL` a
`127.0.0.1:5432` mediante variables de CI *masked* del proyecto. El job ejecuta
`apps/api/tests/integration/support/create-test-databases.ts`, que reintenta
hasta que la base responde y **elimina y recrea** las tres bases en cada
ejecución: ninguna prueba puede leer filas ni esquema de una ejecución anterior.
Las credenciales no se versionan. En local no cambia nada: las URL siguen
apuntando a `localhost` por defecto y el mismo script sirve para reiniciar las
bases de prueba (`pnpm --filter @dcs723/api exec tsx
tests/integration/support/create-test-databases.ts`).

## Informe

Se escribe en `docs/verification/<SPEC-ID>.md`, acumulativo: cada ejecución añade
una sección fechada y no edita las anteriores.

Debe declarar:

- Veredicto: `CONFORME` o `NO CONFORME`.
- Matriz de cobertura de los `CA`, y los que quedan **sin cobertura**.
- Mapeo OWASP de los requisitos de seguridad.
- Desviaciones declaradas y su estado.
