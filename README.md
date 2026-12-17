# dcs723

Monorepo fullstack DCS 723

Monorepo gestionado con pnpm que incluye:

- **Frontend** (`apps/web`): React + Vite + TypeScript.
- **Backend** (`apps/api`): Node.js + Express + TypeScript (API REST).
- **Base de datos** (`packages/database`): PostgreSQL con migraciones versionadas (`node-pg-migrate`).
- **Documentación** (`docs/`): constitución, gobernanza, estándares y plantillas.
- **Especificaciones** (`specs/`): desarrollo guiado por especificaciones (SDD).
- **Runbook** (`runbook/`): procedimientos de git, Taiga, base de datos y verificación.

## Estructura

| Ruta | Contenido |
| --- | --- |
| `apps/web` | Frontend React + Vite. |
| `apps/api` | API REST con Express. |
| `packages/database` | Migraciones y acceso a PostgreSQL. |
| `AGENTS.md` | Agentes, puertas y fases del ciclo SDD. |
| `docs/constitution.md` | Invariantes técnicos (propiedad del proyecto). |
| `docs/gobernanza.md` | Reglas operativas con su incidente y contexto vigente. |
| `docs/standards/` | Convenciones de nombres de código, archivos y base de datos. |
| `docs/adr/` | Decisiones arquitectónicas. |
| `docs/requirements/` | Inventario de módulos, glosario y reglas transversales. |
| `docs/templates/` | Plantillas de los artefactos de cada fase. |
| `runbook/` | Cómo se ejecuta y se comprueba cada procedimiento. |
| `specs/` | Especificaciones funcionales y técnicas. |
| `scripts/` | Utilidades de entorno, Taiga, gobernanza y SonarQube. |

## Requisitos

- Node.js >= 24
- pnpm 9
- Docker y Docker Compose (opcional, para el entorno completo)
- PostgreSQL 16 (si ejecutas la API sin Docker)

## Puesta en marcha

```bash
pnpm install
cp .env.example .env   # o ejecuta bash scripts/init-env.sh
pnpm dev
```

El script `scripts/init-env.sh` crea `.env` con una contraseña aleatoria de
PostgreSQL. El archivo `.env` no se versiona. Los scripts `dev` y de migraciones
cargan la raíz del monorepo automáticamente.

Con Docker:

```bash
docker compose up --build
```

| Servicio | URL |
| --- | --- |
| Frontend | http://localhost:8080 |
| API | http://localhost:3000/api/v1 |
| Documentación OpenAPI | http://localhost:3000/reference |
| PostgreSQL | localhost:5432 |

## Documentación de la API (Scalar)

La API sirve documentación interactiva con [Scalar](https://scalar.com/) a
partir del contrato OpenAPI 3.2. El campo `openapi` del documento declara
`3.2.0`; los campos exclusivos de 3.2 (`itemSchema`, `additionalOperations`,
`in: querystring`, etc.) solo pueden usarse manteniendo esa declaración.

| Recurso | URL |
| --- | --- |
| Documentación interactiva | http://localhost:3000/reference |
| Contrato OpenAPI (JSON) | http://localhost:3000/openapi.json |

Ambas rutas están fuera del prefijo `/api/v1` y funcionan igual con `pnpm dev`
y con Docker.

Scalar se monta en `apps/api/src/app.ts`:

```ts
app.use(
  "/reference",
  apiReference({
    url: "/openapi.json",
    theme: "default",
  }),
);
```

- `url` indica el documento OpenAPI que consume Scalar.
- `theme` cambia el tema visual de la interfaz.
- El contrato vive en `apps/api/src/interfaces/http/openapi/document.ts` y se mantiene de forma
  manual: al añadir o modificar endpoints hay que actualizarlo.

La decisión arquitectónica está registrada en
`docs/adr/0001-scalar-openapi.md`.

## Scripts

| Comando | Descripción |
| --- | --- |
| `pnpm dev` | Arranca API y frontend en modo desarrollo. |
| `pnpm build` | Compila todos los paquetes. |
| `pnpm lint` | Ejecuta ESLint. |
| `pnpm typecheck` | Comprueba tipos con TypeScript. |
| `pnpm test` | Ejecuta las pruebas con Vitest. |
| `pnpm test:coverage` | Pruebas con cobertura de API y web (falla bajo el umbral). |
| `pnpm test:ci` | Cobertura + informe JUnit para el pipeline. |
| `pnpm db:migrate` | Aplica las migraciones pendientes. |
| `pnpm db:migrate:down` | Revierte la última migración. |
| `pnpm docker:up` | Levanta el entorno con Docker Compose. |
| `pnpm docker:down` | Detiene el entorno Docker. |

| `pnpm e2e` | Levanta un stack Compose aislado y ejecuta las pruebas E2E. |
| `pnpm e2e:install` | Descarga el navegador Chromium para Playwright. |
| `pnpm e2e:down` | Destruye un stack E2E que quedó activo. |


| `pnpm sonar` | Ejecuta el análisis completo de SonarQube. |
| `pnpm taiga:sync` | Sincroniza historias y tareas con Taiga (capa única del repositorio). |
| `pnpm gobernanza:informe` | Informa del presupuesto de reglas de gobernanza (no bloquea). |


## Git hooks (Husky)

El proyecto usa [Husky](https://typicode.github.io/husky/) para ejecutar
comprobaciones en local antes de cada commit y push. Los hooks se instalan
automáticamente al ejecutar `pnpm install` (script `prepare`).

Si inicializas el repositorio Git después de instalar las dependencias, vuelve
a ejecutar `pnpm install` (o `pnpm run prepare`) para que Husky registre los
hooks.

| Hook | Comandos | Objetivo |
| --- | --- | --- |
| `pre-commit` | `pnpm lint`, `pnpm typecheck` | Detectar problemas de estilo y de tipos antes de crear el commit. |
| `pre-push` | `pnpm test:coverage`, `pnpm e2e` | Validar las pruebas y los umbrales de cobertura y el flujo completo con Playwright. |

El `pre-commit` está pensado para ser rápido. El pipeline
sigue siendo la fuente de verdad y ejecuta `lint`, `typecheck`, los tests con
cobertura y el build.


### Requisitos del E2E en pre-push

`pnpm e2e` levanta un stack Docker Compose aislado y ejecuta Playwright contra
él. Antes del primer push necesitas:

- Docker con Compose v2.
- Un archivo `.env` (Copier ya lo crea).
- Chromium instalado una vez: `pnpm e2e:install`.

El E2E no se ejecuta en el pipeline por defecto: requiere Docker y recursos
que un runner compartido puede no tener. Es una comprobación local.

Para saltarlo:

```bash
SKIP_E2E=1 git push                 # solo este push
git config hooks.skipE2E true       # permanente en este clon
git config --unset hooks.skipE2E    # desactivar
```


### Saltarse los hooks

```bash
git commit --no-verify
git push --no-verify
```

Úsalo solo de forma puntual: estás omitiendo todas las comprobaciones.

### VS Code

Los hooks también se ejecutan al hacer commit o push desde el panel de Source
Control. Si VS Code se inicia desde el icono del escritorio puede no heredar el
`PATH` de tu shell y fallar con `pnpm: command not found` (código 127). En ese
caso, ábrelo desde una terminal (`code .`) o añade `pnpm` al `PATH` de la
sesión gráfica.


## Pipeline de CI

El proyecto incluye un `.gitlab-ci.yml` con tres stages. Los jobs de una misma
stage se ejecutan en paralelo; las stages, en orden.

```mermaid
graph TD
  subgraph validate
    lint[lint]
    typecheck[typecheck]
  end
  subgraph test
    tests["test:ci + cobertura"]
  end
  subgraph build
    buildjob[build]

    sonar["sonar<br/>rama principal + SONAR_TOKEN"]

  end
  lint --> tests
  typecheck --> tests
  tests --> buildjob

  tests -.->|artefactos de cobertura| sonar

```


`sonar` se ejecuta en paralelo con `build`, solo en la rama principal y si
`SONAR_TOKEN` está definido.



## Logging

La API usa Winston con logs estructurados JSON en producción y formato legible
en desarrollo. Cada petición recibe un `X-Request-Id` que se incluye en todos
sus logs.

El diseño, el contrato de campos, la política de redacción y las decisiones
pendientes están en `docs/observability.md`. La decisión arquitectónica se
registra en `docs/adr/0002-logging-strategy.md`.

- `LOG_LEVEL`: nivel de Winston (`error`, `warn`, `info`, `http`, `verbose`, `debug`, `silly`, `silent`).
- `LOG_TO_FILE`: activa la escritura en archivo (por defecto `true`).
- `LOG_DIR`: carpeta de logs (por defecto `logs`).
- `LOG_FILE_RETENTION_DAYS`: días de retención (por defecto `30`).
- `LOG_FILE_COMPRESS`: comprime los archivos rotados.
- `LOG_FILE_UTC`: usa UTC para la fecha del nombre (por defecto `true`).

Los archivos se generan con el formato:

```
logs/YYYYMMDD_<LOG_SERVICE_NAME>.log
```

Ejemplo: `logs/20261111_mi-proyecto.log`.

### Graylog (opcional)

La API puede enviar los logs a un input **GELF HTTP** de Graylog. Desactivado
por defecto:

```dotenv
GRAYLOG_ENABLED=true
GRAYLOG_HOST=graylog.example.com
GRAYLOG_PORT=12201
GRAYLOG_PROTOCOL=http
GRAYLOG_PATH=/gelf
GRAYLOG_TIMEOUT_MS=3000
```

El transporte es fail-open: si Graylog no responde, la API sigue funcionando y
registra el fallo en `stderr`. En despliegues con varias réplicas se recomienda
usar stdout/Graylog en lugar de un archivo compartido.

## Migraciones

La plantilla arranca **sin migraciones**: la primera ejecución de
`pnpm db:migrate` solo crea la tabla de control `pgmigrations` y confirma que el
pipeline funciona. No se crea ningún esquema de dominio de ejemplo.

```bash
pnpm --filter @dcs723/database migrate:create mi_migracion
pnpm db:migrate
```

Las migraciones viven en `packages/database/migrations` y deben ser reversibles.
El directorio se mantiene versionado con `.gitkeep`; no lo elimines o el runner
fallará al no encontrar la ruta. No necesitas instalar extensiones para UUIDs:
`gen_random_uuid()` es nativo desde PostgreSQL 13.

## Pruebas

- `apps/api`: Vitest + Supertest para pruebas de integración (`tests/`).
- `apps/web`: Vitest + Testing Library (`tests/`).

```bash
pnpm test
pnpm test:coverage
```


### Pruebas E2E (Playwright)

Las pruebas end-to-end viven en `apps/e2e` y se ejecutan en local contra un
stack Docker Compose **aislado** del entorno de desarrollo. No forman parte del
pipeline de CI: requieren navegador y un stack completo, y el runner compartido
no está dimensionado para ello.

Instala Chromium una sola vez:

```bash
pnpm e2e:install
```

Después, cada ejecución levanta su propio stack, ejecuta los tests y lo
destruye:

```bash
pnpm e2e
```

El stack usa el proyecto Compose `<slug>-e2e` y puertos dedicados, así que
puedes tener `pnpm docker:up` activo a la vez:

| Recurso | Valor |
| --- | --- |
| Web | `http://localhost:8180` |
| API | `http://localhost:3100/api/v1` |
| PostgreSQL | `localhost:5532` |

Puedes sobrescribir los puertos con `E2E_WEB_PORT`, `E2E_API_PORT` y
`E2E_DB_PORT`. Para depurar un fallo, `E2E_KEEP=1 pnpm e2e` deja el stack vivo;
límpialo luego con `pnpm e2e:down`.



## SonarQube

El análisis local requiere un servidor SonarQube accesible y un token:

```bash
export SONAR_HOST_URL="http://localhost:9000"
export SONAR_TOKEN="<token>"
pnpm sonar
```

En GitLab CI configura `SONAR_HOST_URL` y `SONAR_TOKEN` como variables protegidas.


## Metodología

El proyecto sigue **Spec-Driven Development (SDD)**. La especificación es la
fuente de verdad y el código implementa lo especificado.

Antes de contribuir, lee en este orden: `AGENTS.md`, `docs/constitution.md`,
`docs/gobernanza.md` y `runbook/README.md`. Los seis agentes `sdd-*` viven en
`.opencode/agents/` y aplican las puertas descritas en `AGENTS.md`.

## Actualizar desde la plantilla

Este proyecto se generó con Copier. Conserva `.copier-answers.yml` en el
repositorio para poder recibir mejoras de la plantilla:

```bash
copier update --trust --defaults
```

`--defaults` conserva las respuestas guardadas en `.copier-answers.yml`; no
vuelve a los valores por defecto de la plantilla.
