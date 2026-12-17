# Diseño funcional: MOD-<NNN>

- **Aprobado por:** <nombre> · **Fecha:** <AAAA-MM-DD> (junto a la arquitectura)

## Pantallas

| Pantalla | Actor | Criterios que sirve | Datos que necesita |
|---|---|---|---|
| <nombre> | <actor> | CA-1, CA-4 | email, estado de la cuenta |

## Estados por pantalla

| Pantalla | Inicial | Carga | Vacío | Error | Éxito |
|---|---|---|---|---|---|
| <nombre> | … | … | … | … | … |

## Textos literales

| Clave | Texto | Dónde aparece | Criterio que verifica |
|---|---|---|---|
| msg-envio | «Si el correo existe, recibirás un mensaje» | tras enviar | CA-7 |

Los textos que verifican un `CA` se escriben literales: son evidencia, no copy
provisional.

## Accesibilidad

- Foco: <orden y visibilidad>
- Etiquetas: <asociación campo–mensaje de error>
- Contraste: ratios objetivo WCAG AA (≥4,5:1 texto normal, ≥3:1 interfaz y
  controles). Si el módulo tiene sistema visual aprobado en la Puerta 3b, los
  pares concretos viven en `docs/design/prototypes/system.md` y deben cumplirlos.
- Teclado: <recorrido completo>
- Anuncios: <qué se anuncia y cuándo>

Objetivo: WCAG 2.1 AA, según la sección de accesibilidad de la constitución del
proyecto.

## Componentes
Reutilizados: … · Nuevos: …

## Datos que condicionan la API
Qué necesita cada pantalla que hoy no está en ningún contrato.
