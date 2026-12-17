# ADR 0001: Scalar como interfaz de documentación de la API

- **Estado:** Aceptado
- **Fecha:** 2026-11-12
- **Proyecto:** dcs723

## Contexto

La API se construye con Express y TypeScript siguiendo un contrato REST
versionado. La constitución exige que todos los endpoints estén documentados y
que exista un contrato OpenAPI sincronizado con el código.

Se necesita una interfaz interactiva que permita explorar y probar los
endpoints sin mantener una aplicación adicional ni duplicar la definición del
contrato.

## Decisión

Usar **Scalar** mediante el paquete
`@scalar/express-api-reference` como interfaz de documentación de la API,
alimentada por un contrato **OpenAPI 3.2** (`openapi: "3.2.0"`).

- Documento OpenAPI: `GET /openapi.json`.
- Documentación interactiva: `GET /reference`.
- Ambas rutas se sirven fuera del prefijo `/api/v1`.

La integración se monta en `apps/api/src/app.ts`:

```ts
app.use(
  "/reference",
  apiReference({
    url: "/openapi.json",
    theme: "default",
  }),
);
```

## Consecuencias

### Positivas

- Una sola dependencia ligera, integrada directamente en Express.
- Interfaz interactiva moderna sin desplegar un servicio aparte.
- El contrato OpenAPI sigue siendo la única fuente de verdad.
- Permite cambiar el tema visual y apuntar a otro documento mediante opciones.

### Negativas

- El contrato OpenAPI se mantiene de forma manual en
  `apps/api/src/interfaces/http/openapi/document.ts` y puede desincronizarse de
  las rutas.
- Scalar añade una dependencia al backend que debe recibir mantenimiento.
- `@scalar/express-api-reference` solo genera el HTML: el renderizador se carga
  en el navegador desde el CDN de Scalar sin fijar versión. Para reproducir un
  fallo o bloquear actualizaciones, pasar `cdn` o `bundle` con una URL
  versionada en `apiReference(...)`.
- La declaración `3.2.0` obliga a que validadores, generadores de clientes y
  gateways que consuman el contrato entiendan OpenAPI 3.2. No usar campos
  exclusivos de 3.2 en documentos que deban seguir siendo 3.1.
- La documentación interactiva queda expuesta en los mismos entornos que la API;
  en producción debe evaluarse si restringir su acceso.

## Alternativas consideradas

- **Swagger UI:** maduro y ampliamente conocido, pero requiere otra dependencia y
  una configuración adicional para Express.
- **Sin interfaz interactiva:** solo publicar el JSON OpenAPI; se descarta por la
  pérdida de exploración y pruebas manuales.
