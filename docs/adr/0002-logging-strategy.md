# ADR 0002: Estrategia de logging y observabilidad

- **Estado:** Aceptado
- **Fecha:** 2026-11-12
- **Proyecto:** dcs723

## Contexto

La API necesita logs estructurados, correlación por petición y capacidad de
enviar eventos a la infraestructura existente (Graylog), sin comprometer la
seguridad ni la disponibilidad. La constitución exige logs JSON, `requestId`,
errores centralizados y, a futuro, métricas y trazas.

El proyecto no quiere acoplarse a un proveedor de observabilidad ni introducir
un stack pesado en una plantilla base.

## Decisión

1. **Winston** como librería de logging.
2. **Transportes independientes:**
   - consola siempre;
   - archivo diario rotativo opcional (`winston-daily-rotate-file`);
   - Graylog GELF HTTP opcional.
3. **Correlación por petición** con un logger hijo (`logger.child`) y
   `X-Request-Id` heredado o generado.
4. **Redacción centralizada** de claves sensibles antes de cualquier transporte.
5. **Fail-open** para Graylog: un fallo externo se registra en `stderr` y no
   afecta a la API.
6. **Cierre ordenado** con `logger.end()` durante el apagado.
7. La configuración se valida al arranque mediante Zod.

El diseño completo y el contrato de campos están en
`docs/observability.md`.

## Consecuencias

### Positivas

- Un único logger con formato y redacción homogéneos.
- La misma entrada puede ir a consola, archivo y Graylog sin duplicar código.
- La API sigue operativa aunque Graylog no esté disponible.
- El contrato de campos facilita construir métricas y alertas encima.
- La configuración por entorno no requiere cambios de código.

### Negativas

- Winston añade dependencia y complejidad frente a `console` o `pino`.
- Sin `AsyncLocalStorage`, el `requestId` no llega automáticamente a servicios y
  repositorios.
- El archivo rotativo no es adecuado para varias réplicas compartiendo volumen.
- El contador de descartes de Graylog no se expone todavía.
- Métricas y trazas siguen pendientes.

## Alternativas consideradas

- **Solo `console.log`:** descartado por falta de niveles, redacción y
  transportes.
- **Pino:** buena alternativa de rendimiento, pero se prioriza la integración
  directa con transportes personalizados y el ecosistema ya conocido.
- **Solo stdout y recolección externa:** válido en Kubernetes, pero la plantilla
  también debe cubrir despliegues con archivo local y Graylog.
