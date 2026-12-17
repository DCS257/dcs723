# Sistema visual — <plataforma>

- **Versión:** <n>
- **Aprobado por:** <nombre> · **Fecha:** <AAAA-MM-DD> (Puerta 3b)
- **Dirección:** <nombre de la dirección aprobada por el propietario>
- **Prototipos:** `docs/design/prototypes/` (misma versión)

Precedencia ante conflicto: diseño funcional (textos, estados y `CA`) > este
sistema (apariencia) > prototipos (nunca mandan). Este documento es la fuente
normativa de la apariencia; `system.html`, si existe, es solo una vista previa.

## Tokens

| Token | Valor | Uso |
|---|---|---|
| `--color-surface` | `#ffffff` | Fondo de página |
| `<token>` | `<valor>` | `<uso>` |

Los nombres de token que use la app coinciden con esta tabla y se declaran como
variables CSS en `apps/web`.

## Tipografía

| Rol | Familia | Tamaño | Peso | Interlineado |
|---|---|---|---|---|
| Título | <familia> | <tamaño> | <peso> | <interlineado> |

## Espaciado, radios y sombras

| Token | Valor | Uso |
|---|---|---|
| `<token>` | `<valor>` | `<uso>` |

## Componentes

| Componente | Tokens que usa | Estados | Notas de accesibilidad |
|---|---|---|---|
| Botón primario | `<tokens>` | normal, hover, foco, ocupado, deshabilitado | Objetivo ≥44×44 px |

## Contraste

Pares verificados con su ratio calculado. Texto normal ≥4,5:1; texto grande e
indicadores de interfaz ≥3:1. El error y el éxito no se comunican solo por color.

| Par | Colores | Ratio | Uso |
|---|---|---|---|
| Texto principal sobre fondo | `<#>` sobre `<#>` | `<n>:1` | Texto de cuerpo |
| Texto de error sobre fondo | `<#>` sobre `<#>` | `<n>:1` | Mensajes de error |

## Foco y movimiento

- Foco de teclado: `<color>` de `<grosor>`, con separación visible; nunca se
  elimina sin sustituto.
- Movimiento: se respeta `prefers-reduced-motion`.

## Cambios de versión

| Versión | Fecha | Cambio |
|---|---|---|
| 1 | <AAAA-MM-DD> | Versión inicial aprobada en la Puerta 3b |
