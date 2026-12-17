# Diseño UX/UI (Puerta 3b)

Procedimiento para convertir los prototipos que produce y aprueba el propietario
en referencia normativa. La norma está en `AGENTS.md` (Puertas 3a/3b) y en
R-13 de `docs/gobernanza.md`.

## Cuándo se ejecuta

Después de la Puerta 3a y antes de la Puerta 4. La Puerta 3b solo aplica a
módulos con interfaz; si el módulo no tiene pantallas, se registra «no aplica»
en el plan y no se solicita.

## 1. Inventario y alcance

    ls docs/design/prototypes/
    grep -n 'href=' docs/design/prototypes/*.html

Verificación: cada archivo HTML está listado; los nombres son inglés
`kebab-case`; los enlaces internos apuntan a archivos que existen; ninguno
apunta a recursos externos ni contiene secretos.

## 2. Abrir los prototipos en local

    python3 -m http.server 8000 --directory docs/design/prototypes

Abre `http://localhost:8000/<pantalla>.html`. Los prototipos son autocontenidos y
no se sirven desde la aplicación.

## 3. Revisión de conformidad del designer

El designer audita los prototipos contra `docs/design/MOD-<NNN>-<slug>.md` y
emite `conforme` u observaciones `F-n` con severidad (`bloqueante`, `mayor`,
`menor`). No corrige los prototipos ni elige la dirección.

| Área | Qué se comprueba |
|---|---|
| Contenido | Todos los textos literales del diseño funcional están; no hay textos nuevos ni contradicciones con un `CA` |
| Estados | Cada estado del diseño funcional (inicial, carga, error por campo, alerta general, éxito, resultado) tiene representación visual |
| Accesibilidad | Etiquetas y `aria-describedby`, orden de tabulación, foco visible, error no solo por color, objetivos ≥44×44 px, reflow a 320 px |
| Contraste | Pares de texto/fondo, ayuda, error, éxito, foco y botón declarados con ratio ≥4,5:1 (texto normal) y ≥3:1 (interfaz); el tema oscuro no hereda pares del tema claro |
| Sistema | Paleta, tipografía, espaciado, radios y componentes volcados en `system.md`; sin valores sueltos sin token |
| Alcance | Cada pantalla está mapeada a un módulo/`SPEC` o marcada `fuera de alcance` |
| Higiene | Enlaces resueltos, sin recursos externos ni secretos, nombres en inglés `kebab-case` |
| Trazabilidad | Acta con origen, versión, aprobador y fecha; `system.md` coherente con los prototipos |

Cada observación se registra en el acta:

    F-1 · <área> · <severidad> · <descripción> · <estado: abierta / corregida / aceptada como desviación (R-6)>

Verificación: no queda ninguna `F-n` bloqueante o mayor abierta; las aceptadas
constan con motivo y riesgo residual y con la aceptación del propietario.

## 4. Sistema visual y acta

1. Rellena `docs/design/prototypes/system.md` con
   `docs/templates/sistema-visual.md`: tokens, tipografía, espaciado,
   componentes, pares de contraste con ratio, foco y versión.
2. Mantén `docs/design/prototypes/README.md` con origen, versión, aprobador y
   fecha de la Puerta 3b, mapa de alcance, resultado de la revisión,
   observaciones `F-n` y desviaciones.
3. `system.html`, si existe, es vista previa opcional y no normativa: no se
   audita como fuente de verdad.

Verificación: `system.md` y el acta existen, tienen versión y fecha, y no se
contradicen entre sí ni con el diseño funcional. Ante conflicto prevalece el
diseño funcional.

## 5. Puerta 3b

El orchestrator comprueba que la revisión es `conforme` o que las desviaciones
están aceptadas, y solicita al propietario la aprobación de la Puerta 3b. El
propietario aprueba; el designer registra aprobador y fecha en el acta (R-3).

Verificación: el acta contiene nombre y fecha del aprobador; sin ellos la puerta
sigue abierta.

## 6. Tareas de interfaz y publicación

Tras la Puerta 3b, el arquitecto añade al plan las `TASK` de interfaz que
falten. Se incluyen en el paquete de la Puerta 4 y se publican en Taiga como el
resto.

## 7. Implementación y verificación

- El implementer traduce los prototipos a componentes React y declara en el CSS
  de la app los mismos nombres de token y valores de `system.md`. No copia el DOM
  ni el CSS incrustado de los prototipos; no implementa pantallas fuera de
  alcance.
- El test-engineer comprueba la conformidad visual comprobable (tokens,
  contraste, foco, objetivos táctiles, capturas a 320 px y escritorio) y no
  evalúa estética.

## Cambios de versión del sistema

Un cambio de tokens empieza en `system.md`, sube versión y después se alinean los
prototipos y el CSS de la app. El cambio se registra en la tabla de versiones de
`system.md`; si afecta a pantallas ya aprobadas, se repite la revisión de las
pantallas afectadas.
