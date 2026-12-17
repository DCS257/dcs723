# Verificación: SPEC-<NNN>

## Ejecución <AAAA-MM-DD>

- **Veredicto:** CONFORME | NO CONFORME
- **Comandos ejecutados:** `<comando>` → <resultado real>

### Matriz de cobertura

| CA | Resultado esperado | Prueba | Observado | Estado |
|---|---|---|---|---|
| CA-1 | <observable> | `ruta::nombre` | <observado> | pasa / falla / sin cobertura |

### Criterios sin cobertura
Lista explícita, o «ninguno». Un `CA` sin prueba es `NO CONFORME`.

### Seguridad
Las categorías se comprueban contra las **ediciones vigentes** de OWASP Top 10
(web) y OWASP API Security Top 10 en la fecha del informe; la fecha se cita.

| Requisito | OWASP declarado | Verificado |
|---|---|---|
| REQ-003 | A07:2025 | sí / no |

### Conformidad visual (si la Puerta 3b aplica)
- Tokens del CSS frente a `docs/design/prototypes/system.md`: <coinciden / discrepancias>
- Pares de contraste medidos: <par → ratio>
- Accesibilidad visual: foco visible, objetivos ≥44×44 px, reflow a 320 px
- Capturas de evidencia: <rutas> (320 px y escritorio)

### Desviaciones declaradas
| Id | Norma | Estado en esta ejecución |
|---|---|---|
| D-1 | <norma> | abierta / cerrada |

### Fallos
Qué falló, con evidencia, y a qué `TASK` afecta.

### Conclusión
Pruebas en verde, cobertura de requisitos y cumplimiento real son tres cosas
distintas. La conclusión dice cuál de las tres se demostró.

## Puerta 5 — Entrega

- **Aprobado por:** <nombre> · **Fecha:** <AAAA-MM-DD>
