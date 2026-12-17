# Constitución del Proyecto

> Documento fundacional y normativo. Define los principios, reglas y estándares
> obligatorios para todo el equipo y para cualquier agente automatizado que
> participe en el desarrollo. Su cumplimiento es requisito para fusionar cambios.

- **Versión:** 1.0.0
- **Proyecto:** dcs723
- **Estado:** Vigente
- **Última actualización:** 2026-12-17

---

## 1. Propósito y alcance

### 1.1 Propósito

Esta constitución establece el marco técnico y metodológico que rige el diseño,
implementación, evolución y mantenimiento del proyecto. Su objetivo es garantizar
software **consistente, seguro, mantenible y verificable**, alineado con el
enfoque de **Spec-Driven Development (SDD)**.

### 1.2 Alcance

Aplica a:

- Todo el código de frontend, backend y base de datos.
- Las especificaciones, la documentación y los artefactos de configuración.
- Cualquier persona o agente que contribuya al repositorio.

### 1.3 Principios rectores

1. **La especificación es la fuente de verdad.** El código implementa la especificación, no al revés.
2. **La claridad gana a la astucia.** Código legible y explícito por encima de soluciones ingeniosas.
3. **La seguridad y la integridad de datos no son negociables.**
4. **Todo cambio es trazable y verificable.**
5. **Automatizar antes que repetir.**

### 1.4 Estructura del repositorio

El proyecto es un **monorepo** con la siguiente organización obligatoria:

| Ruta                 | Contenido                                        |
| -------------------- | ------------------------------------------------ |
| `apps/web`           | Frontend (React + Vite + TypeScript).            |
| `apps/api`           | Backend (Node.js + Express + TypeScript, API REST). |
| `packages/database`  | Base de datos PostgreSQL: esquema, migraciones y utilidades de acceso a datos. |
| `specs/`             | Especificaciones (SDD).                          |
| `docs/`              | Documentación, plantillas y esta constitución.   |
| `docs/standards/`    | Estándares de nomenclatura de código, archivos y base de datos. |

Reglas:

- El **frontend reside en `apps/web`**.
- El **backend reside en `apps/api`**.
- La **base de datos reside en `packages/database`**.
- El código compartido entre aplicaciones (tipos, contratos, utilidades) se ubica
  en `packages/`, nunca duplicado entre `apps/`.

---

## 2. Stack tecnológico obligatorio

| Capa              | Tecnología                        | Obligatorio |
| ----------------- | --------------------------------- | ----------- |
| Frontend          | React                             | Sí          |
| Bundler frontend  | Vite                              | Sí          |
| Lenguaje          | TypeScript (frontend y backend)   | Sí          |
| Hooks             | React Hooks (funciones)           | Sí          |
| Runtime backend   | Node.js (LTS)                     | Sí          |
| Framework backend | Express                           | Sí          |
| API               | REST                              | Sí          |
| Documentación API | OpenAPI 3.2 + Scalar              | Sí          |
| Base de datos     | PostgreSQL                        | Sí          |
| Migraciones       | Versionadas (herramienta única)   | Sí          |

### 2.1 Reglas del stack

- **Node.js:** usar una versión LTS soportada (no EOL) y fijarla en `.nvmrc` / `engines`.
- **TypeScript:** modo `strict` obligatorio en frontend y backend.
- **No introducir dependencias estructurales nuevas** (framework, ORM, gestor de
  estado global, librería de estilos) sin aprobación explícita (ver sección 18).
- Las versiones de las dependencias deben quedar bloqueadas mediante lockfile
  comprometido en el repositorio.

---

## 3. Desarrollo guiado por especificaciones (SDD)

### 3.1 Flujo obligatorio

Todo trabajo sigue este orden:

1. **Especificar:** crear/actualizar la especificación en `specs/`.
2. **Planificar:** describir el plan técnico y los contratos afectados.
3. **Implementar:** escribir código que satisfaga la especificación.
4. **Verificar:** ejecutar pruebas y validar contra los criterios de aceptación.
5. **Documentar:** actualizar documentación y trazabilidad.

### 3.2 Reglas

- Ninguna funcionalidad se implementa sin una especificación aprobada que
  incluya **criterios de aceptación verificables**.
- Los cambios en el comportamiento deben reflejarse primero en la especificación.
- Cada tarea debe poder rastrearse hasta una especificación (trazabilidad
  bidireccional).
- Cada especificación es un archivo `specs/SPEC-<NNN>-<slug>.md`, escrito con
  `docs/templates/especificacion.md`. Su plan técnico vive en
  `docs/plan/SPEC-<NNN>.md`, escrito con `docs/templates/plan.md`. Las tareas son
  la tabla del plan y, una vez publicadas, elementos de Taiga. Estructura
  decidida en `docs/adr/0005-estructura-de-especificaciones.md`.

---

## 4. Principios arquitectónicos

### 4.1 Frontend

- **Arquitectura basada en componentes** con separación por responsabilidad.
- **Componentes funcionales + Hooks**; prohibidas las clases con estado.
- Separar **presentación** (UI) de **lógica de dominio** y **acceso a datos**.
- Estado local primero; elevar solo cuando sea necesario. Para estado global,
  usar una solución mínima y justificada.
- Acceso a API encapsulado en una capa de servicios; los componentes no hacen
  `fetch` directo.
- Estructura sugerida:
  - `components/` (UI reutilizable)
  - `features/` (dominio por funcionalidad)
  - `hooks/` (hooks reutilizables)
  - `services/` (clientes de API)
  - `lib/` (utilidades puras)

### 4.2 Backend

- **Clean Architecture** con capas que dependen solo hacia dentro:
  - `domain/`: entidades, value objects, errores de dominio y puertos. Sin
    dependencias de otras capas ni de librerías de infraestructura.
  - `application/`: casos de uso. Depende solo de `domain/`.
  - `infrastructure/`: implementaciones de los puertos (persistencia, logging).
  - `interfaces/`: adaptadores de entrada. Lo específico de un framework vive en
    su propia subcarpeta (p. ej. `interfaces/http/express/`).
  - `composition/`: único lugar que conoce todas las capas. Construye las
    dependencias, lee el entorno y ensambla la aplicación.
- **Regla de dependencias:** ninguna capa importa de una capa exterior. Se verifica
  con ESLint en CI.
- El dominio y los casos de uso son independientes del framework HTTP, del driver
  de base de datos y del proveedor de logging.
- Los controladores son delgados: traducen HTTP a casos de uso y viceversa.
- Validación de entrada en el borde (esquemas) antes de tocar el dominio.
- Los puertos se definen por agregado y por necesidad del dominio; no se usan
  repositorios genéricos.
- Los errores de dominio no conocen HTTP; el mapeo a códigos HTTP vive en `interfaces/`.
- Acceso a datos **solo** a través de repositorios que implementan puertos; prohibido
  SQL fuera de `infrastructure/persistence/`.
- **SOLID obligatorio** (SRP, OCP, LSP, ISP, DIP). Se revisa en code review y en la
  sección de diseño de cada especificación.
- Sin estado en memoria compartida entre peticiones; escalable horizontalmente.
- Las decisiones de estructura se registran como ADR (ver ADR-0003).

### 4.3 Base de datos

- PostgreSQL como **única fuente de persistencia**.
- Esquema versionado exclusivamente mediante **migraciones**.
- Integridad referencial garantizada con claves foráneas y restricciones.
- Nombres consistentes (`snake_case`, tablas en plural, claves primarias `id`),
  según `docs/standards/database.md`.
- Índices justificados por consultas reales; sin índices especulativos.
- Cambios destructivos gestionados con estrategia de migración segura.

### 4.4 Convenciones de nomenclatura

- Los nombres de archivos, directorios, símbolos y objetos de base de datos se
  rigen por los estándares de `docs/standards/`.
- La precedencia es: esta constitución, los estándares y, por último, los ADR.
- Los nombres se escriben en inglés; la prosa de la documentación se mantiene en
  español.
- Las reglas se aplican a código nuevo y a los archivos que se modifiquen. Una
  excepción estructural se registra como ADR.

---

## 5. Estándares de TypeScript y React Hooks

### 5.1 TypeScript

- `strict: true`; prohibido `any` implícito o explícito sin justificación documentada.
- Preferir `unknown` sobre `any` y refinar con type guards.
- Tipos explícitos en fronteras públicas (funciones exportadas, APIs, DTOs).
- Usar `interface`/`type` con nombres en `PascalCase`; sin prefijos `I`.
- Preferir `const` y funciones puras; evitar mutaciones no locales.
- Prohibido `@ts-ignore`; usar `@ts-expect-error` solo con justificación.
- Errores tipados; no lanzar strings.

### 5.2 React Hooks

- Solo componentes funcionales y hooks.
- Respetar las **Reglas de los Hooks**: no llamarlos condicionalmente ni dentro
  de bucles.
- Dependencias de `useEffect`/`useMemo`/`useCallback` **completas y correctas**;
  no silenciar el linter.
- Extraer lógica reutilizable a **hooks personalizados** (`useXxx`).
- Un efecto, una responsabilidad; limpiar suscripciones y peticiones (AbortController).
- Evitar `useEffect` para lógica derivada; usar cálculo directo o `useMemo`.
- No mutar el estado directamente; usar setters e inmutabilidad.

---

## 6. Diseño y contratos de la API REST

### 6.1 Convenciones

- Recursos en **sustantivos plurales** y `kebab-case`: `/api/v1/users`.
- Versionado explícito en la ruta (`/api/v1`).
- Verbos HTTP semánticos: `GET`, `POST`, `PUT`/`PATCH`, `DELETE`.
- Códigos de estado correctos: `200`, `201`, `204`, `400`, `401`, `403`,
  `404`, `409`, `422`, `500`.
- Formato JSON consistente (`camelCase` en claves de API).
- Paginación, filtrado y ordenamiento estandarizados y documentados.

### 6.2 Contratos

- Todo endpoint debe estar **documentado** mediante un contrato **OpenAPI 3.2**.
- La documentación interactiva se sirve con **Scalar** en `/reference` y el
  contrato JSON se expone en `/openapi.json`. Ambas rutas quedan fuera del
  prefijo `/api/v1`.
- El contrato OpenAPI debe mantenerse sincronizado con las rutas y con los
  esquemas de validación de entrada y salida.
- Los contratos son explícitos y versionados; **cambios incompatibles** requieren
  nueva versión.
- Validación de entrada y salida mediante esquemas.
- Formato de error unificado (ver sección 11).
- Idempotencia en operaciones seguras; uso de `Idempotency-Key` cuando aplique.

---

## 7. Integridad de datos y migraciones

- **Toda** modificación de esquema se realiza mediante migraciones versionadas.
- Las migraciones son **inmutables** una vez aplicadas en entornos compartidos.
- Cada migración debe ser **reversible** o documentar explícitamente por qué no lo es.
- Uso de transacciones para operaciones relacionadas.
- Estrategia obligatoria para cambios destructivos: expandir → migrar → contraer.
- Restricciones en la base de datos, no solo en la aplicación:
  `NOT NULL`, `UNIQUE`, `CHECK`, claves foráneas.
- Datos sensibles cifrados cuando corresponda.
- Nunca editar directamente datos de producción desde scripts ad hoc.

---

## 8. Seguridad y gestión de secretos

- **Nunca** commitear secretos, tokens, credenciales ni `.env` reales.
- Secretos gestionados por variables de entorno o gestor de secretos.
- Validar y sanear **toda** entrada del usuario (prevención de inyección).
- Consultas parametrizadas siempre; prohibida la concatenación de SQL.
- Hash de contraseñas con algoritmos robustos (bcrypt/argon2); nunca texto plano.
- HTTPS obligatorio en entornos no locales.
- Configurar cabeceras de seguridad (p. ej. Helmet) y CORS restringido.
- Aplicar principio de **mínimo privilegio** en credenciales de base de datos.
- Escaneo de dependencias y de secretos en CI.

---

## 9. Configuración y entornos

- Entornos definidos: **local**, **test**, **staging**, **producción**.
- Configuración vía variables de entorno, validada al arranque.
- Proveer un `.env.example` actualizado, sin valores reales.
- El código es **el mismo** en todos los entornos; solo cambia la configuración.
- Sin valores por defecto inseguros en producción (p. ej. secretos por defecto).
- La aplicación debe **fallar rápido** ante configuración inválida o faltante.

---

## 10. Pruebas unitarias, integración y end-to-end

### 10.1 Niveles

- **Unitarias:** lógica pura, hooks y servicios; rápidas y aisladas.
- **Integración:** API + base de datos (real o contenedor), contratos y repositorios.
- **End-to-end:** flujos críticos de usuario a través del frontend y la API.

### 10.2 Reglas

- Toda funcionalidad nueva incluye pruebas de los casos relevantes.
- Los **criterios de aceptación** de la especificación deben estar cubiertos.
- Cubrir camino feliz y casos límite/errores.
- Las pruebas son deterministas y no dependen de servicios externos reales no
  controlados.
- La cobertura mínima es una meta, no un sustituto de pruebas significativas.
- La suite completa debe ejecutarse en CI y estar **en verde** para fusionar.

---

## 11. Gestión de errores y observabilidad

- Manejo centralizado de errores en el backend (middleware de errores).
- Errores tipados y jerarquía de excepciones propia.
- **Nunca** exponer trazas internas ni detalles sensibles al cliente.
- Formato de error unificado:

```json
{
  "error": {
    "code": "RECURSO_NO_ENCONTRADO",
    "message": "Descripción legible",
    "details": []
  }
}
```

- Logs estructurados (JSON) con niveles `debug`, `info`, `warn`, `error`.
- Incluir identificador de correlación/`requestId` en cada petición.
- La capa de logging es un componente arquitectónico documentado en
  `docs/observability.md`; sus decisiones se registran en el ADR
  `docs/adr/0002-logging-strategy.md`.
- Redactar secretos y datos sensibles antes de enviarlos a cualquier transporte.
- Un fallo de un transporte externo (p. ej. Graylog) no debe interrumpir la API.
- El apagado ordenado debe hacer flush de los logs pendientes.
- Frontend: manejo de estados de carga y error visibles al usuario; sin fallos silenciosos.
- Métricas y trazas para operaciones críticas.

---

## 12. Rendimiento

- Presupuestos de rendimiento definidos por funcionalidad y respetados.
- Frontend:
  - Code splitting y carga diferida (`lazy`/`Suspense`).
  - Memoización justificada; evitar recálculos costosos.
  - Optimización de imágenes y recursos estáticos.
- Backend:
  - Índices adecuados; consultas sin `N+1`.
  - Paginación en listados; evitar respuestas masivas.
  - Caché cuando esté justificado y sea invalidable.
- Medir antes de optimizar; cambios de rendimiento acompañados de evidencia.

---

## 13. Accesibilidad y experiencia de usuario

- Objetivo de cumplimiento **WCAG 2.1 nivel AA**.
- HTML semántico y navegación por teclado completa.
- Contraste de color suficiente y foco visible.
- `aria-*` correcto; etiquetas en formularios.
- Estados de carga, vacío y error claros y accesibles.
- Mensajes de error comprensibles, asociados a sus campos.
- Diseño responsivo y consistente.

---

## 14. Git y dependencias

### 14.1 Git

- Rama de integración y por defecto protegida (`develop`); cambios vía pull request.
  `master` queda como rama de liberación.
- **Conventional Commits** obligatorios (`feat:`, `fix:`, `docs:`, `refactor:`, `test:`, `chore:`).
- Ramas descriptivas: `feat/…`, `fix/…`, `docs/…`.
- PRs pequeños, enfocados y con descripción; requieren revisión.
- No se fusiona con CI en rojo ni con conflictos pendientes.

### 14.2 Dependencias

- Añadir solo dependencias necesarias y mantenidas.
- Lockfile siempre comprometido y coherente.
- Revisar licencias (compatibles con el proyecto).
- Actualizaciones periódicas y controladas; sin `latest` flotante.
- Auditar vulnerabilidades en CI.

---

## 15. DevOps, contenedores y despliegue (Docker)

### 15.1 Principios

- La aplicación debe poder construirse y ejecutarse de forma **reproducible** en
  cualquier entorno mediante contenedores.
- **Un artefacto, muchos entornos:** la misma imagen se promueve de staging a
  producción sin recompilar; solo cambia la configuración.
- Todo el ciclo (build, test, migración, despliegue) debe ser **automatizable en CI/CD**.

### 15.2 Contenedores

- Cada aplicación (`apps/web`, `apps/api`) tiene su propio `Dockerfile`; el backend
  y el frontend no comparten imagen.
- Usar **builds multietapa** (multi-stage): una etapa de construcción y una etapa
  de ejecución mínima.
- Imágenes base **oficiales, LTS y con versión fija** (sin `latest`).
- Ejecutar los procesos como **usuario no root**.
- Usar `.dockerignore` para excluir `node_modules`, secretos, artefactos y archivos innecesarios.
- Frontend: compilar los estáticos con Vite y servirlos mediante un servidor estático
  ligero (p. ej. Nginx) o CDN.
- Backend: imagen de producción sin dependencias de desarrollo ni código fuente innecesario.

### 15.3 Orquestación local

- Proveer un `docker-compose.yml` para el entorno local que levante:
  `apps/web`, `apps/api` y **PostgreSQL**.
- Sin secretos embebidos en el compose; usar variables de entorno o `.env` no versionado.
- Definir `healthcheck` para los servicios, especialmente la base de datos.
- El arranque del backend debe esperar a que PostgreSQL esté disponible.

### 15.4 Configuración y despliegue

- Configuración exclusivamente por **variables de entorno** (ver sección 9).
- Las **migraciones** se ejecutan como paso explícito del despliegue, nunca
  automáticamente al arrancar la aplicación en producción.
- Despliegues **idempotentes** y **reversibles** (posibilidad de rollback a la
  imagen anterior).
- Estrategia de despliegue sin o con mínima interrupción (p. ej. rolling update).
- Los datos persisten en **volúmenes** o almacenamiento gestionado, nunca dentro
  del contenedor.

### 15.5 CI/CD

- El pipeline debe: instalar dependencias, linter, type-check, pruebas, build de
  imágenes y publicación con **etiqueta versionada**.
- Integración de la auditoría de seguridad (dependencias e imagen) en el pipeline.
- El despliegue a producción requiere aprobación y CI en verde.

---

## 16. Documentación

- Documentar el **porqué**, no solo el **qué**.
- El `README` explica instalación, configuración y ejecución.
- Cada decisión arquitectónica relevante se registra como ADR.
- La API se mantiene documentada y sincronizada con el código.
- Comentarios solo donde aporten valor; el código debe ser autoexplicativo.
- Documentación en español; términos técnicos y de código en su forma original.
- Los nombres de archivo de la documentación se rigen por
  `docs/standards/files-and-directories.md` y se escriben en inglés.

---

## 17. Definición de terminado (DoD)

Una tarea se considera terminada cuando:

1. Existe una especificación aprobada y se cumple.
2. El código implementa el comportamiento especificado.
3. `strict` de TypeScript pasa sin errores ni supresiones injustificadas.
4. Linter y formateador pasan sin advertencias.
5. Pruebas unitarias, de integración y E2E relevantes pasan.
6. Cobertura de criterios de aceptación verificada.
7. No se añadieron secretos ni datos sensibles.
8. Migraciones aplicadas, probadas y reversibles (si aplica).
9. Documentación y contratos actualizados.
10. Imagen de contenedor construida y ejecutable correctamente (si aplica).
11. Revisión de código aprobada y CI en verde.

---

## 18. Cumplimiento y modificación de la constitución

### 18.1 Cumplimiento

- Esta constitución es **vinculante** para todas las contribuciones humanas y automatizadas.
- Las revisiones de código deben verificar su cumplimiento.
- Las violaciones deben corregirse antes de fusionar o justificarse y aprobarse
  explícitamente.

### 18.2 Excepciones

- Toda excepción debe registrarse como ADR con justificación, alcance y fecha de
  expiración si aplica.
- Las excepciones son puntuales, no permanentes.

### 18.3 Modificación

- La constitución se modifica mediante **pull request** dedicado.
- Requiere consenso del equipo responsable y actualización de la versión
  (Semantic Versioning: `MAYOR.MENOR.PARCHE`).
- Toda modificación debe reflejarse en este documento y anunciarse al equipo.
- Los cambios incompatibles incrementan la versión mayor.
