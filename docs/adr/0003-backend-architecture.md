# ADR 0003: Arquitectura limpia para el backend

- **Estado:** Aceptado
- **Fecha:** 2026-12-12
- **Proyecto:** dcs723

## Contexto

El backend (`apps/api`) tiene hoy una estructura mínima: rutas, middlewares y
configuración, sin capas de negocio. La constitución (§4.2) exige una arquitectura
en capas, pero su estructura sugerida (`controllers/`, `services/`,
`repositories/`, `models/`) no separa el dominio de los detalles de framework y
de persistencia.

Queremos que las reglas de negocio sobrevivan a un cambio de framework, de driver
de base de datos o de proveedor de logging, y que cada capa se pueda probar en
aislamiento.

## Decisión

1. **Clean Architecture** con cinco capas dentro de `apps/api/src`:
   - `domain/`: entidades, value objects, errores de dominio y puertos de
     repositorio. No depende de ninguna otra capa ni de librerías de infraestructura.
   - `application/`: casos de uso y puertos técnicos que estos necesitan (p. ej.
     `Logger`). Depende solo de `domain`.
   - `infrastructure/`: implementaciones de los puertos (`persistence/`,
     `logging/`).
   - `interfaces/`: adaptadores de entrada. Lo específico de Express vive en
     `interfaces/http/express/`.
   - `composition/`: único lugar que conoce todas las capas. Construye las
     dependencias (`container.ts`), lee el entorno (`env.ts`) y entrega
     `createApp(deps)`.
2. **Independencia del framework.** Las reglas de dependencia se formulan en
   términos de capas. Express, `pg` y Winston son detalles de la capa exterior y
   pueden sustituirse sin tocar `domain/` ni `application/`.
3. **Regla de dependencias verificada con ESLint** mediante `no-restricted-imports`
   nativo, sin dependencias adicionales.
4. **Puertos por agregado y por necesidad del dominio**, nunca un `Repository<T>`
   genérico. Los fakes en memoria viven en `tests/` y pasan la misma suite de
   contrato que la implementación real.
5. **Errores separados por capa.** `domain/errors/` define `DomainError` con
   códigos semánticos (`NOT_FOUND`, `CONFLICT`, `VALIDATION_ERROR`). El mapeo a
   códigos HTTP y al formato de §11 vive solo en `interfaces/http/`.
6. **Acceso a PostgreSQL desde la API.** `apps/api` añade `pg` como dependencia
   propia y `infrastructure/persistence/` la usa directamente. Se aprueba como
   excepción a §2.1 por ser la API quien abre la conexión.
7. **SOLID obligatorio** en el backend (SRP, OCP, LSP, ISP, DIP). Se verifica en
   revisión de código y en la sección de diseño de cada especificación.

Las reglas vinculantes están en `docs/constitution.md` §4.2. Este ADR registra la
decisión y no repite el texto de la constitución.

## Consecuencias

### Positivas

- Las reglas de negocio se prueban sin base de datos ni servidor HTTP.
- Un cambio de framework o de driver afecta solo a una capa exterior.
- La regla de dependencias queda automatizada en lint.

### Negativas

- Más carpetas y más indirección que una estructura en capas clásica.
- Cada puerto requiere su implementación y su fake, lo que aumenta el código de
  pruebas.
- Hasta que exista un agregado, `domain/` y `application/` estarán casi vacíos.

## Alternativas consideradas

- **Capas clásicas (`routes/`, `services/`, `repositories/`):** descartado porque
  la lógica de negocio acaba acoplada a Express y a la base de datos.
- **Arquitectura hexagonal sin capa de aplicación:** descartado porque deja los
  casos de uso mezclados con el dominio.
- **Repositorio genérico `Repository<T>`:** descartado porque filtra detalles de
  persistencia hacia el dominio.
- **Acceso a datos desde `packages/database`:** descartado porque acopla la API a
  la estructura interna del paquete de migraciones.
