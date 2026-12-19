# Responsabilidades del equipo

## División recomendada: por capas, con dueño de contrato

| Integrante | Rol | Es dueño de | No hace |
|---|---|---|---|
| **Lucho** | Cerebro del sistema | Contratos, runtime LLM, trazas, orquestador, consolidación y estado, grafo de dependencias y propagación (efecto dominó), alternativas, monitoreo, agente de Arquitectura | Frontend, ingesta |
| **Camilo** | Conocimiento y agentes de dominio | Base de datos, versionamiento, ingesta, indexación, Match, agentes Normativo, Costos y Plazos e Ingeniería, caché de replay, tests de lógica | API, UI |
| **Vicho** | Experiencia y API | FastAPI + SSE, seed/reset, frontend completo (agentes en vivo, evaluación, cambio, comparación, alternativas, monitoreo), prueba E2E, ensayo técnico | Lógica de agentes |
| **Javi** | Investigación, negocio y pitch | Normativa real de la zona demo, proyecto demo con fallas plantadas, rangos para el dataset, entrevistas, evidencia, competencia, mercado, modelo de negocio, deck, guiones, preguntas del jurado, video de respaldo | Código de producción |

### Por qué esta división y no la hipótesis inicial

| Alternativa | Problema | Resultado |
|---|---|---|
| Hipótesis inicial (Lucho: todo lo multiagente; Vicho: frontend; Camilo: datos y API) | Simulada con el mismo backlog: Lucho ~30 h de P0, Vicho 17 h esperando API, plan termina en ~H34 (capacidad 28 h) | Descartada |
| Slices verticales por propuesta (cada dev una propuesta de punta a punta) | Tres implementaciones de ingesta, orquestación y UI; integración en la hora 20 | Descartada |
| **Capas con dueño de contrato** (recomendada) | Requiere contratos estables en H2 y disciplina de PR | ~22–23 h P0 por persona; Javi desbloquea a Camilo con datos de dominio |

Claves:

1. **Vicho es dueño de la API** además del frontend: así no espera a nadie para avanzar, y los mocks generados desde los contratos (CORE-04) le permiten construir la UI desde H3.
2. **Los agentes de dominio son de Camilo**, que ya tiene los datos que esos agentes leen (ficha, históricos, reglas). Lucho se queda con lo transversal (orquestación, efecto dominó) y con un agente (Arquitectura) para probar la interfaz.
3. **Javi produce insumos técnicos reales**: la base normativa con cita (NORM-01) y el proyecto demo con fallas plantadas (DATA-05) no son tareas de "negocio" sino de dominio, y son las que más desbloquean.

## Entregables de Javi que desbloquean tareas técnicas

| Entregable de Javi | Desbloquea | Para cuándo (plan) |
|---|---|---|
| RES-03 Rangos realistas para el dataset | DATA-04 (históricos), COST-01 | ≈H2,3 |
| RES-01 Referencia EA5 documentada | NORM-01, DATA-05, D-010 | ≈H3 |
| DATA-05 Proyecto demo con fallas plantadas | DATA-06 (ingesta), agentes, INT-02 | ≈H5 |
| NORM-01 Reglas de zona + OGUC con cita | NORM-02 (Agente Normativo) | ≈H6 |
| RES-07 Evidencia revisada | PITCH-01 | ≈H7,8 |
| RES-02 Validación del grafo con un profesional (P1) | Ajustes a `ddg.yaml` | tras entrevistas |

## Integraciones entre personas

| Punto | Quiénes | Qué se verifica |
|---|---|---|
| CORE-03 contratos (M0) | Lucho + Camilo + Vicho | Aprobación de ProjectVersion, AgentInput y MatchOutput con el mismo mock; tipos en CORE-04 |
| INT-01 (M1) | Lucho + Vicho + Camilo | Esqueleto E2E con stubs y SSE |
| INT-02 (M2) | Camilo + Lucho + Vicho | Evaluación real con las 3 fallas plantadas |
| INT-03 (M3) | Lucho + Vicho + Camilo | Ciclo +2 pisos completo |
| INT-04/05 (M4) | Vicho + Lucho + todos | E2E con y sin red, cierre relevante, control negativo y frontera de margen |
| DEMO-01/03 (M5) | Javi + Vicho | Narrativa = clicks reales |

## Tareas

[Todas las tareas del equipo por integrante](TASKS.md#tareas-por-integrante).
