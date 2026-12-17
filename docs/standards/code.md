# Convenciones de código

Aplican a TypeScript en `apps/` y `packages/`. Los identificadores se escriben en
inglés y en ASCII; la prosa de este documento va en español.

## Casos generales

- `[ESLint]` Variables y funciones en `camelCase`; los componentes React en
  `PascalCase`: `userId`, `createUser`, `UserCard`.
- `[ESLint]` Tipos, interfaces, clases, enums y componentes React en
  `PascalCase`: `UserRepository`, `CreateUser`, `UserCard`.
- `[ESLint]` Constantes de módulo en `UPPER_SNAKE_CASE` solo cuando son valores
  inmutables de configuración: `DEFAULT_PORT`, `MAX_RETRIES`. Un valor calculado
  o una función no se convierte en constante por el hecho de no reasignarse.
- `[ESLint]` No uses prefijos húngaros ni el prefijo `I` en interfaces:
  `Logger`, no `ILogger`.
- `[Revisión]` Evita sufijos redundantes como `Type`, `Class` o `Impl` cuando el
  nombre ya expresa el rol. `WinstonLogger` es un adaptador; `LoggerImpl` no
  aporta información.
- `[Revisión]` Los nombres describen intención, no implementación:
  `findPendingOrders`, no `queryTableOrders`.

## Arquitectura y roles

- `[Revisión]` Los puertos usan el rol que consumen (`Logger`, `Clock`) o el
  agregado con `Repository` (`UserRepository`, `OrderRepository`). Viven en
  `domain/` o, si son técnicos, en `application/ports/`.
- `[Revisión]` Los adaptadores combinan tecnología y rol:
  `WinstonLogger`, `PgUserRepository`, `ExpressUserController`. La tecnología va
  delante para que el rol siga siendo reconocible.
- `[Revisión]` Los casos de uso usan `<Verbo><Agregado>` sin sufijo:
  `CreateUser`, `CancelOrder`, `GetUserById`. No `CreateUserUseCase` ni
  `UserService`.
- `[Revisión]` Los errores usan `<Agregado><Condición>Error`:
  `UserNotFoundError`, `OrderAlreadyCancelledError`. Las clases base
  `DomainError` y `AppError` son la excepción.
- `[Revisión]` Las entradas y salidas de un caso de uso se nombran
  `<Acción><Agregado>Input` y `<Acción><Agregado>Output`:
  `CreateUserInput`, `CreateUserOutput`.
- `[Revisión]` Las funciones de construcción usan `create<Thing>`:
  `createApp`, `createLogger`, `createContainer`. No `buildApp` si el resultado
  es una instancia nueva del mismo tipo.

## Clases prohibidas

- `[ESLint]` No crees clases cuyo nombre termine en `Service`, `Manager`,
  `Helper`, `Util` o `Processor`. Son nombres que ocultan la responsabilidad y
  suelen concentrar código no relacionado. Usa el rol real del dominio o una
  función pura con nombre de acción.
- `[Revisión]` Si un nombre genérico parece inevitable, la causa suele ser un
  diseño con varias responsabilidades. Divide antes de renombrar.

## Booleanos

- `[Revisión]` En `domain/` y `application/`, los booleanos empiezan por `is`,
  `has`, `can` o `should`: `isActive`, `hasStock`, `canCancel`, `shouldRetry`.
- `[Revisión]` La regla no se aplica a opciones de configuración ni a APIs
  externas: `expose`, `logToFile`, `dryRun`. Renombrar esos campos rompe el
  contrato sin mejorar la claridad.
- `[Revisión]` Un booleano no se llama `flag`, `status` ni `enabled` sin
  contexto. `isEnabled` indica qué se habilita; `flag` no indica nada.

## Verificación

| Regla | Etiqueta |
| --- | --- |
| Casing de variables, tipos, clases y funciones | `[ESLint]` |
| Prefijo `I` en interfaces | `[ESLint]` |
| Sufijos de clase prohibidos | `[ESLint]` |
| Puertos, adaptadores, casos de uso, errores y DTOs | `[Revisión]` |
| Booleanos | `[Revisión]` |
