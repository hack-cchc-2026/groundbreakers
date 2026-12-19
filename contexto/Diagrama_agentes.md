# Revisión continua del proyecto

**Track 01 · Desarrollo del proyecto**

El agente de match compara el proyecto actual con casos anteriores. El orquestador usa esas recomendaciones para coordinar cuatro revisiones en paralelo y vuelve a activar el análisis cuando cambia la información.

## Diagrama de agentes

```mermaid
flowchart TD
    A["Proyecto actual"] --> M["Agente de match"]
    H["Proyectos anteriores"] --> M
    M -->|Similitudes y recomendaciones| O["Agente orquestador"]
    O --> AR["Arquitectura"]
    O --> IN["Ingeniería"]
    O --> CP["Costos y plazos"]
    O --> NO["Normativa"]
    AR --> R["El orquestador consolida los hallazgos"]
    IN --> R
    CP --> R
    NO --> R
    R --> D{"¿Quedan observaciones o faltan datos?"}
    D -->|Sí| C["Solicitar datos y proponer ajustes"]
    D -->|No| V["Validación del equipo técnico"]
    V -->|Pide ajustes| C
    C -->|Versión corregida| A
    V -->|Aprueba| T["Monitoreo continuo"]
    C -->|Mientras se corrige| T
    T --> E{"¿Hay cambios relevantes?"}
    E -->|No| T
    E -->|Sí| U["Actualizar el expediente"]
    U --> A
```

## 1. Comparación con proyectos anteriores

- **Proyecto actual.** El equipo incorpora la última versión de los planos, las especificaciones, el presupuesto y el calendario.
- **Proyectos anteriores.** El equipo aporta diseños similares, problemas detectados, soluciones aplicadas y resultados.
- **Agente de match.** Identifica similitudes, explica por qué cada antecedente es relevante y recomienda qué revisar.

## 2. Revisión por especialidad

El agente orquestador distribuye las verificaciones entre cuatro especialistas que trabajan sobre la misma versión del proyecto.

| Agente | Qué revisa |
| --- | --- |
| Arquitectura | Compara planos y ubica los cambios por recinto y piso. |
| Ingeniería | Detecta cruces con estructuras, redes y otras obras. |
| Costos y plazos | Estima cómo cambian las cantidades, los precios y las fechas. |
| Normativa | Verifica requisitos e identifica la norma que respalda cada observación. |

## 3. Correcciones y validación

El orquestador reúne las observaciones, su impacto y las correcciones sugeridas.

- **Si quedan pendientes**, solicita los datos faltantes y propone ajustes al responsable. Cuando el equipo sube la versión corregida, se reinicia la revisión.
- **Si no quedan pendientes**, el equipo técnico revisa el informe y decide si aprueba el proyecto o solicita otro ajuste.

## 4. Monitoreo continuo

El orquestador sigue activo incluso mientras el equipo corrige observaciones.

| Qué vigila | Qué puede activar una nueva revisión |
| --- | --- |
| Diseño | Nuevos planos o modificaciones del proyecto. |
| Factores externos | Cambios normativos o del entorno. |
| Otras obras | Cruces de trazado o de fechas con otros proyectos. |
| Revisión periódica | Información relevante que aparece en una búsqueda programada. |

Ante un cambio relevante, el orquestador actualiza el expediente y vuelve a activar al agente de match. **La aprobación final corresponde al equipo técnico.**
