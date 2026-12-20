<!-- Archivo generado por scripts/build.mjs desde 02_planificacion/tasks.json. No editar a mano: edita la fuente y ejecuta `node scripts/build.mjs`. -->

# Tareas del equipo — GroundZero

> Inteligencia operativa para oficinas técnicas: cada cambio de diseño, traducido a normativa, costo y plazo en minutos.

Fuente única de verdad: `02_planificacion/tasks.json`. El centro de operaciones (`02_planificacion/ops-center/index.html`) lee estos mismos datos. Horas relativas desde el inicio (H0); no hay horario oficial cargado.

## Resumen

| Prioridad | Significado | Tareas | Horas |
|---|---|---|---|
| P0 | Imprescindible | 68 | 88,25 h |
| P1 | Importante | 11 | 12 h |
| P2 | Deseable | 4 | 5,25 h |
| P3 | Visión | 4 | 36 h |

Alcance comprometido (P0): termina en **H27,25** con capacidad de 28 h por persona. Si se agrega todo P1 (stretch): H27,25, con P1 después del feature freeze; por eso P1 se toma solo con holgura real.

> Horas relativas desde el inicio (H0); no hay horario oficial cargado. Alcance comprometido = P0. P1 es stretch: tomarla solo si tu siguiente P0 está bloqueada o vas adelantado, y nunca después del feature freeze (M4).

| Integrante | Rol | Horas P0 | Termina | Holgura |
|---|---|---|---|---|
| Lucho | Frontend y orquestación | 21,25 h (16 tareas) | H21,75 | 6,25 h |
| Camilo | Conocimiento y agentes de dominio | 22 h (16 tareas) | H25,75 | 2,25 h |
| Vicho | API e integración técnica | 23,75 h (18 tareas) | H25,25 | 2,75 h |
| Javi | Investigación, negocio y pitch | 21,25 h (18 tareas) | H27,25 | 0,75 h |

### Cadena crítica

`CORE-01` → `CORE-03` → `CORE-04` → `FE-04` → `AGT-06` → `AGT-04` → `AGT-05` → `FE-05` → `FE-03` → `FE-02` → `FE-12` → `AGT-10` → `AGT-11` → `FE-08` → `INT-03` → `INT-04` → `INT-05` → `DEMO-03` → `PITCH-05` → `PITCH-06`

Atrasar cualquiera de estas tareas atrasa el pitch. Revisar en cada stand-up.

### Tareas que más bloquean

| Tarea | Responsable | Plan | Desbloquea |
|---|---|---|---|
| CORE-03 Definir contratos compartidos (Pydantic) y exportar JSON Schema | Vicho | H0,75–H2,25 | CORE-04, AGT-01, AGT-04, AGT-06, DATA-01, DATA-04, DATA-05, NORM-01, API-01 |
| AGT-07 Consolidación: deduplicar, contradicciones, prioridad y estado | Vicho | H10,5–H12,5 | AGT-10, AGT-15, AGT-17, AGT-19, FE-07, API-06, INT-02, VIS-02 |
| CORE-01 Kickoff: congelar alcance P0, caso demo y roles | Lucho | H0–H0,75 | CORE-02, CORE-03, FE-01, RES-01, RES-03, RES-07, RES-08 |
| AGT-06 Orquestador v1: plan, ejecución paralela y agentes stub | Lucho | H5,25–H7,25 | AGT-07, AGT-08, NORM-02, COST-01, AGT-09, API-03, INT-01 |
| DATA-02 Repositorios de datos y versionamiento documental | Camilo | H3,75–H4,75 | AGT-03, AGT-13, DATA-06, DATA-07, API-02, INT-01 |
| AGT-01 Runtime LLM con structured outputs y modelo por agente | Vicho | H2,5–H4,5 | AGT-02, AGT-03, AGT-06, DATA-06, MATCH-02 |
| AGT-13 Monitor de eventos y reevaluación | Vicho | H19,25–H20,75 | AGT-16, EXT-01, NORM-03, FE-09, INT-05 |
| FE-01 Scaffold web: Vite + React + TypeScript + Tailwind + shadcn/ui | Lucho | H0,75–H1,75 | CORE-04, FE-02, FE-03, FE-04, FE-05 |
| FE-05 Vista Evaluación: estado, hallazgos y evidencias | Lucho | H10,25–H12,25 | FE-12, FE-06, FE-07, FE-09, INT-02 |
| CORE-02 Crear monorepo, estructura de carpetas y comandos make | Camilo | H0,75–H1,75 | CORE-05, CORE-06, CORE-07, API-01 |

### Dependencias entre integrantes

| Entrega → recibe | Cantidad | Ejemplos |
|---|---|---|
| Vicho → Lucho | 17 | CORE-03→CORE-04, CORE-03→AGT-04, AGT-01→AGT-06, CORE-03→AGT-06, AGT-07→AGT-10 |
| Lucho → Vicho | 14 | CORE-01→CORE-03, AGT-06→AGT-07, AGT-06→AGT-08, AGT-05→AGT-08, AGT-10→AGT-11 |
| Vicho → Camilo | 12 | AGT-01→AGT-02, AGT-07→AGT-15, CORE-03→DATA-01, CORE-03→DATA-04, AGT-01→DATA-06 |
| Camilo → Vicho | 11 | CORE-02→CORE-07, DATA-02→AGT-03, COST-01→AGT-11, NORM-02→AGT-11, DATA-02→AGT-13 |
| Lucho → Camilo | 8 | CORE-01→CORE-02, AGT-05→AGT-15, AGT-06→NORM-02, AGT-06→COST-01, AGT-05→COST-01 |
| Vicho → Javi | 5 | CORE-03→DATA-05, CORE-03→NORM-01, INT-03→DEMO-01, INT-05→DEMO-02, DEMO-03→PITCH-05 |
| Lucho → Javi | 5 | CORE-01→RES-01, CORE-01→RES-03, CORE-01→RES-07, CORE-01→RES-08, AGT-04→RES-02 |
| Javi → Camilo | 4 | RES-03→DATA-04, DATA-05→DATA-06, NORM-01→NORM-02, DEMO-02→DEMO-04 |
| Camilo → Javi | 2 | INT-02→PITCH-02, DEMO-04→PITCH-06 |
| Javi → Vicho | 1 | DATA-05→API-05 |
| Camilo → Lucho | 1 | EXT-01→FE-10 |

### Puntos de integración

| Tarea | Responsable | Plan | Verificación |
|---|---|---|---|
| INT-01 Integración M1: esqueleto E2E con agentes stub | Vicho | H9,5–H10,5 | Flujo completo con stubs en las 3 máquinas; Bugs de contrato registrados como tareas |
| INT-02 Integración M2: evaluación inicial real con datos demo | Camilo | H19,25–H20,25 | Las 3 fallas plantadas aparecen; Match ordena como se espera; Tiempo de evaluación < 90 s con red |
| INT-03 Integración M3: ciclo completo +2 pisos | Vicho | H20,75–H21,75 | Paso 3 de la demo pasa con A–D, revisión y fuentes |
| INT-04 Prueba E2E automatizada y replay offline verificado | Vicho | H21,75–H23,25 | make e2e pasa con red y replay sin red; Verifica 17.850 UF de costo máximo, 50 UF de holgura, fechas sin cruce y versión aprobada intacta |
| INT-05 Feature freeze y bug bash | Vicho | H23,25–H24,25 | 0 bugs P0 abiertos |

### Contingencias por tarea

| Tarea | Plan B |
|---|---|
| CORE-05 Docker Compose con PostgreSQL + pgvector y fallback SQLite | SQLite + búsqueda full-text simple (sin vectores) si Postgres falla. |
| AGT-01 Runtime LLM con structured outputs y modelo por agente | Si la API falla durante el desarrollo, los agentes devuelven fixtures y se sigue integrando. |
| AGT-11 Generador de alternativas y comparación de escenarios | Usar las cuatro plantillas de mock_data.json y calcular sus resultados en el flujo normal. |
| DATA-06 Ingesta: PDF y Excel a texto, tablas y ficha estructurada | INGEST_FALLBACK=1 carga la ficha de referencia y deja la extracción como paso visible. |
| EXT-01 Conectores de obras reales (stretch fuera de P0) | Evento externo simulado y etiquetado, inyectado desde la UI. |
| API-03 Endpoints de evaluación y stream SSE de progreso | Polling a GET /evaluations/{id} si SSE falla. |
| RES-01 Comuna demo: verificar parámetros reales de una zona del PRC | Si no se verifica a tiempo: usar parámetros sintéticos marcados verified=false y decirlo en la demo. |

## Hitos

| Hito | Nombre | Meta | Fin según plan | Verificación |
|---|---|---|---|---|
| M0 | Contratos congelados | H4 | H3 | Camilo, Lucho y Vicho aprueban ProjectVersion, AgentInput y MatchOutput; fixture común exportable a tipos. |
| M1 | Esqueleto E2E con stubs | H10,5 | H10,5 | Click en 'Evaluar' muestra los nodos de agentes cambiando de estado y un consolidado persistido. |
| M2 | Evaluación inicial real | H20,5 | H20,25 | Proyecto demo recibe estado preliminar con hallazgos reales, evidencias y origen de datos. |
| M3 | Ciclo de modificación +2 pisos | H22,5 | H22,25 | A–D calculadas con objetivos y límites; B queda en revisión con evidencia pendiente. |
| M4 | Feature freeze | H24,5 | H24,25 | E2E con red y replay offline: cierre relevante, control sin cruce y frontera 300/350/400 UF. |
| M5 | Demo ensayada y respaldada | H26 | H25,75 | Demo corre 2 veces seguidas sin intervención; video grabado. |
| M6 | Pitch final | H27,5 | H27,25 | 3 ensayos cronometrados dentro del tiempo; entregables subidos. |
| VIS | Visión de producto | — | — | Aparece en la diapositiva de visión. |

## Tareas por integrante

[Lucho](#lucho) · [Camilo](#camilo) · [Vicho](#vicho) · [Javi](#javi)

### Lucho

**Frontend y orquestación.** Frontend (React), visualización del flujo de agentes, comparación de versiones y alternativas, orquestador y grafo de dependencias (efecto dominó).

**Módulos:** Motor de impacto (DDG), Agente Orquestador, Frontend

| Tarea | Prioridad | Hito | Horas | Plan |
|---|---|---|---|---|
| [CORE-01](#core-01) · Kickoff: congelar alcance P0, caso demo y roles | P0 | M0 | 0,75 | H0–H0,75 |
| [FE-01](#fe-01) · Scaffold web: Vite + React + TypeScript + Tailwind + shadcn/ui | P0 | M0 | 1 | H0,75–H1,75 |
| [CORE-04](#core-04) · Generar tipos TypeScript y fixtures mock para el frontend | P0 | M0 | 0,5 | H2,25–H2,75 |
| [FE-04](#fe-04) · Vista Agentes en vivo (grafo + SSE) | P0 | M1 | 2,5 | H2,75–H5,25 |
| [AGT-06](#agt-06) · Orquestador v1: plan, ejecución paralela y agentes stub | P0 | M1 | 2 | H5,25–H7,25 |
| [AGT-04](#agt-04) · Grafo de dependencias de diseño (DDG) en YAML | P0 | M2 | 1,5 | H7,25–H8,75 |
| [AGT-05](#agt-05) · Motor de propagación de cambios (efecto dominó) | P0 | M2 | 1,5 | H8,75–H10,25 |
| [FE-05](#fe-05) · Vista Evaluación: estado, hallazgos y evidencias | P0 | M2 | 2 | H10,25–H12,25 |
| [FE-03](#fe-03) · Vista Match: ranking con desglose explicable | P0 | M2 | 1,5 | H12,25–H13,75 |
| [FE-02](#fe-02) · Vista Proyecto: carga de documentos y ficha extraída | P0 | M2 | 1,5 | H13,75–H15,25 |
| [FE-12](#fe-12) · Etiquetas de origen de datos y avisos de validación humana | P0 | M2 | 0,5 | H15,25–H15,75 |
| [AGT-10](#agt-10) · Activación selectiva de agentes por impacto | P0 | M3 | 1 | H15,75–H16,75 |
| [FE-07](#fe-07) · Comparación de versiones y de evaluaciones | P0 | M3 | 1,5 | H16,75–H18,25 |
| [FE-06](#fe-06) · Solicitud del mandante (+2 pisos) y efecto dominó | P0 | M3 | 1 | H18,25–H19,25 |
| [FE-08](#fe-08) · Comparador de alternativas y envío a revisión profesional | P0 | M3 | 1,5 | H19,25–H20,75 |
| [FE-09](#fe-09) · Timeline de monitoreo y estado del proyecto | P0 | M4 | 1 | H20,75–H21,75 |
| [AGT-16](#agt-16) · Revisión periódica programada | P1 | M4 | 0,75 | fuera del plan |
| [AGT-17](#agt-17) · Borradores de solicitudes de información (RFI) | P1 | M4 | 1 | fuera del plan |
| [AGT-19](#agt-19) · Verificador de correcciones sobre hallazgos abiertos | P1 | M4 | 1 | fuera del plan |
| [API-06](#api-06) · Exportar informe de evaluación (Markdown/PDF) | P1 | M4 | 1 | fuera del plan |
| [FE-11](#fe-11) · Modo presentación y pulido visual | P1 | M4 | 1,5 | fuera del plan |
| [AGT-18](#agt-18) · Observabilidad externa de agentes (Langfuse u OpenTelemetry) | P2 | M4 | 1 | fuera del plan |
| [FE-10](#fe-10) · Mapa con proyecto y externalidades | P2 | M4 | 1,5 | fuera del plan |
| [VIS-02](#vis-02) · Aprendizaje organizacional: decisiones validadas como conocimiento histórico | P3 | VIS | 6 | fuera del plan |

#### CORE-01

**Kickoff: congelar alcance P0, caso demo y roles**

- **Responsable:** Lucho (colabora: Camilo, Vicho, Javi)
- **Hito:** M0 · Contratos congelados
- **Prioridad:** P0 · **Estimación:** 0,75 h · **Estado:** Listo · **Plan:** H0–H0,75 · **cadena crítica**
- **Depende de:** — · **Desbloquea:** CORE-02, CORE-03, FE-01, RES-01, RES-03, RES-07, RES-08
- **Descripción:** En los primeros 30 minutos, Lucho, Camilo y Vicho acuerdan el JSON de ficha y versión, entrada del orquestador y salida de Match con el fixture de Providencia. Javi confirma objetivo, límites y procedencia. Usar el resto del kickoff para aceptar decisiones P0 e hitos de integración.
- **Objetivo:** Que los cuatro trabajen en paralelo sin ambigüedad desde la primera hora.
- **Entradas:** 02_planificacion/API_CONTRACTS.md; 02_planificacion/contracts/mock_data.json; 02_planificacion/PROJECT_CONTEXT.md
- **Entregable:** Acuerdo de interfaces registrado por los tres devs, alcance P0 y ventanas de integración.
- **Criterios de aceptación:**
  - [ ] Camilo, Lucho y Vicho revisan el mismo fixture y acuerdan campos, unidades, valores faltantes y quién publica cada payload
  - [ ] Decisiones de alcance aceptadas o rechazadas con responsable
  - [ ] Horas de integración M1–M4 acordadas
- **Riesgos:** Discusión larga de stack: máximo 10 minutos por tema, decide el dueño del módulo
- **Archivos/módulos:** `02_planificacion/data/decisions.json`

#### FE-01

**Scaffold web: Vite + React + TypeScript + Tailwind + shadcn/ui**

- **Responsable:** Lucho
- **Hito:** M0 · Contratos congelados
- **Prioridad:** P0 · **Estimación:** 1 h · **Estado:** Backlog · **Plan:** H0,75–H1,75
- **Depende de:** CORE-01 · **Desbloquea:** CORE-04, FE-02, FE-03, FE-04, FE-05
- **Descripción:** Layout con navegación (Proyecto, Match, Agentes, Evaluación, Cambios, Alternativas, Monitoreo), cliente API tipado con modo fixtures (VITE_USE_FIXTURES=1) y tema claro/oscuro.
- **Objetivo:** UI navegable desde la hora 2, sin esperar backend.
- **Entregable:** web/ funcionando con npm run dev.
- **Criterios de aceptación:**
  - [ ] Navegación entre vistas vacías
  - [ ] Modo fixtures activable
- **Archivos/módulos:** `web/`

#### CORE-04

**Generar tipos TypeScript y fixtures mock para el frontend**

- **Responsable:** Lucho
- **Hito:** M0 · Contratos congelados
- **Prioridad:** P0 · **Estimación:** 0,5 h · **Estado:** Backlog · **Plan:** H2,25–H2,75 · **cadena crítica**
- **Depende de:** CORE-03, FE-01 · **Desbloquea:** FE-02, FE-03, FE-04, FE-05
- **Descripción:** Script npm que convierte los JSON Schema en tipos TypeScript (json-schema-to-typescript) y carga la fixture de evaluación completa para desarrollar la UI sin backend.
- **Objetivo:** Desacoplar el frontend del avance del backend.
- **Entradas:** 03_backend/domino/contracts/schema/*.json; 05_datos/demo/fixtures/*.json
- **Entregable:** web/src/types/contracts.ts generado y modo VITE_USE_FIXTURES=1.
- **Criterios de aceptación:**
  - [ ] npm run gen:types regenera los tipos
  - [ ] Fixture de evaluación renderiza en la UI
  - [ ] npm run typecheck sin errores
- **Archivos/módulos:** `web/scripts/gen-types.mjs`, `web/src/types/contracts.ts`, `web/src/api/fixtures.ts`

#### FE-04

**Vista Agentes en vivo (grafo + SSE)**

- **Responsable:** Lucho (colabora: Vicho)
- **Hito:** M1 · Esqueleto E2E con stubs
- **Prioridad:** P0 · **Estimación:** 2,5 h · **Estado:** Backlog · **Plan:** H2,75–H5,25 · **cadena crítica**
- **Depende de:** FE-01, CORE-04 · **Desbloquea:** INT-01
- **Descripción:** Grafo Match → Orquestador → 4 agentes → Consolidación con React Flow; estados pending, running, done, failed y skipped por SSE; motivo de activación u omisión; click en nodo abre la traza del AgentRun (modelo, tokens, latencia, evidencias, replay).
- **Objetivo:** Pasos 3 y 6 de la demo: ver el trabajo real de los agentes.
- **Entradas:** Fixtures de eventos SSE; API-03
- **Entregable:** Vista Agentes.
- **Criterios de aceptación:**
  - [ ] Reproduce una secuencia de eventos de fixture
  - [ ] Con API real refleja estados en menos de 1 s
  - [ ] Nodos omitidos muestran el motivo
- **Riesgos:** Animación que distrae: estados claros y sobrios
- **Archivos/módulos:** `web/src/views/Agents.tsx`

#### AGT-06

**Orquestador v1: plan, ejecución paralela y agentes stub**

- **Responsable:** Lucho
- **Hito:** M1 · Esqueleto E2E con stubs
- **Prioridad:** P0 · **Estimación:** 2 h · **Estado:** Backlog · **Plan:** H5,25–H7,25 · **cadena crítica**
- **Depende de:** AGT-01, CORE-03 · **Desbloquea:** AGT-07, AGT-08, NORM-02, COST-01, AGT-09, API-03, INT-01
- **Descripción:** Cargar una versión inmutable por project_id/version → Match → planificar → ejecutar especialistas en paralelo → consolidar. Inyectar MatchOutput.matches como match_context y añadir sus findings al consolidado. Probar stubs con los mismos contratos y caso sin comparables.
- **Objetivo:** Tener temprano el esqueleto que todos completan.
- **Entradas:** Contratos v1; AGT-01
- **Entregable:** 03_backend/domino/orchestrator/{pipeline,planner,registry}.py.
- **Criterios de aceptación:**
  - [ ] Cuatro agentes de dominio y Match comparten project_id/version y la evaluación se persiste
  - [ ] Sin comparables se ejecutan las revisiones respaldadas y queda pendiente lo que depende del histórico
  - [ ] Un agente fallido deja salida parcial trazable; los demás siguen
- **Riesgos:** Bloquear el event loop con llamadas síncronas: usar cliente async
- **Archivos/módulos:** `03_backend/domino/orchestrator/`, `03_backend/domino/agents/base.py`

#### AGT-04

**Grafo de dependencias de diseño (DDG) en YAML**

- **Responsable:** Lucho (colabora: Javi)
- **Hito:** M2 · Evaluación inicial real
- **Prioridad:** P0 · **Estimación:** 1,5 h · **Estado:** Backlog · **Plan:** H7,25–H8,75 · **cadena crítica**
- **Depende de:** CORE-03 · **Desbloquea:** AGT-05, RES-02
- **Descripción:** Definir 20–30 parámetros (n_pisos, altura_m, sup_construida_m2, sup_util_m2, n_unidades, densidad_hab_ha, estacionamientos_req, carga_sismica_rel, dotacion_agua, n_ascensores, presupuesto_uf, plazo_dias…) y aristas con fórmula o regla y disciplina afectada. Ej.: n_pisos → altura_m → cumplimiento de altura; n_pisos → sup_construida → presupuesto (UF/m²) → plazo (días/piso); n_unidades → estacionamientos exigidos.
- **Objetivo:** Hacer explícito y calculable el efecto dominó: el diferenciador central.
- **Entradas:** ARCHITECTURE.md › Motor de impacto; RES-03 (rangos)
- **Entregable:** 03_backend/domino/impact/ddg.yaml + README de supuestos.
- **Criterios de aceptación:**
  - [ ] ≥20 nodos y ≥30 aristas con unidad y disciplina
  - [ ] Cada arista indica su fuente: fórmula, regla PRC/OGUC o ratio histórico
  - [ ] Supuestos documentados
- **Riesgos:** Reglas simplistas: validar con un profesional (RES-02)
- **Archivos/módulos:** `03_backend/domino/impact/ddg.yaml`, `03_backend/domino/impact/README.md`

#### AGT-05

**Motor de propagación de cambios (efecto dominó)**

- **Responsable:** Lucho
- **Hito:** M2 · Evaluación inicial real
- **Prioridad:** P0 · **Estimación:** 1,5 h · **Estado:** Backlog · **Plan:** H8,75–H10,25 · **cadena crítica**
- **Depende de:** AGT-04 · **Desbloquea:** AGT-08, AGT-10, AGT-15, COST-01
- **Descripción:** Dado un ChangeSet (p. ej. n_pisos 10→12) recorrer el DDG con NetworkX, recalcular parámetros derivados y devolver un ImpactPlan: parámetros afectados con antes/después, disciplinas, agentes a activar, documentos a actualizar y cadena causal explicable.
- **Objetivo:** Decidir qué evaluar y explicar por qué, sin depender del LLM.
- **Entradas:** AGT-04
- **Entregable:** 03_backend/domino/impact/propagate.py.
- **Criterios de aceptación:**
  - [ ] +2 pisos produce una cadena causal con ≥6 efectos
  - [ ] Determinista: misma entrada, misma salida
  - [ ] Cubierto por AGT-15
- **Riesgos:** Ciclos en el grafo: validar DAG al cargar
- **Archivos/módulos:** `03_backend/domino/impact/propagate.py`

#### FE-05

**Vista Evaluación: estado, hallazgos y evidencias**

- **Responsable:** Lucho
- **Hito:** M2 · Evaluación inicial real
- **Prioridad:** P0 · **Estimación:** 2 h · **Estado:** Backlog · **Plan:** H10,25–H12,25 · **cadena crítica**
- **Depende de:** FE-01, CORE-04 · **Desbloquea:** FE-12, FE-06, FE-07, FE-09, INT-02
- **Descripción:** Estado general con semáforo, viabilidad preliminar, hallazgos filtrables por disciplina y severidad, impactos de costo y plazo con rango, evidencia expandible y acciones pendientes.
- **Objetivo:** Paso 4 de la demo.
- **Entradas:** Fixtures; AGT-07
- **Entregable:** Vista Evaluación.
- **Criterios de aceptación:**
  - [ ] Estado y top 5 riesgos visibles sin scroll en 1080p
  - [ ] Evidencia accesible en 1 click
- **Archivos/módulos:** `web/src/views/Evaluation.tsx`

#### FE-03

**Vista Match: ranking con desglose explicable**

- **Responsable:** Lucho
- **Hito:** M2 · Evaluación inicial real
- **Prioridad:** P0 · **Estimación:** 1,5 h · **Estado:** Backlog · **Plan:** H12,25–H13,75 · **cadena crítica**
- **Depende de:** FE-01, CORE-04 · **Desbloquea:** INT-02
- **Descripción:** Mostrar ranking top 3 con desglose, más denominador y siete referencias del agregado histórico simulado. Mostrar exclusión razonada y caso sin comparables.
- **Objetivo:** Paso 2 de la demo: inteligencia histórica visible.
- **Entradas:** Fixtures; MATCH-02
- **Entregable:** Vista Match.
- **Criterios de aceptación:**
  - [ ] Desglose por atributo legible en proyector
  - [ ] Cada recomendación enlaza a su proyecto o lección
- **Archivos/módulos:** `web/src/views/Match.tsx`

#### FE-02

**Vista Proyecto: carga de documentos y ficha extraída**

- **Responsable:** Lucho
- **Hito:** M2 · Evaluación inicial real
- **Prioridad:** P0 · **Estimación:** 1,5 h · **Estado:** Backlog · **Plan:** H13,75–H15,25 · **cadena crítica**
- **Depende de:** FE-01, CORE-04 · **Desbloquea:** —
- **Descripción:** Arrastrar documentos, ver extracción en curso, ficha paramétrica resultante, documentos presentes y faltantes, versión actual.
- **Objetivo:** Paso 1 de la demo.
- **Entradas:** Fixtures; API-02
- **Entregable:** Vista Proyecto.
- **Criterios de aceptación:**
  - [ ] Funciona con fixtures y con API real
  - [ ] Documentos faltantes destacados
- **Archivos/módulos:** `web/src/views/Project.tsx`

#### FE-12

**Etiquetas de origen de datos y avisos de validación humana**

- **Responsable:** Lucho
- **Hito:** M2 · Evaluación inicial real
- **Prioridad:** P0 · **Estimación:** 0,5 h · **Estado:** Backlog · **Plan:** H15,25–H15,75 · **cadena crítica**
- **Depende de:** FE-05 · **Desbloquea:** —
- **Descripción:** Badges real, histórico, simulado y sintético en cada cifra; banner 'Datos sintéticos de demostración'; texto fijo: el sistema no reemplaza la aprobación de profesionales ni de la DOM.
- **Objetivo:** Honestidad visible frente al jurado.
- **Entregable:** Componentes DataOriginBadge y Disclaimer.
- **Criterios de aceptación:**
  - [ ] Ninguna cifra sin badge de origen
- **Archivos/módulos:** `web/src/components/`

#### AGT-10

**Activación selectiva de agentes por impacto**

- **Responsable:** Lucho
- **Hito:** M3 · Ciclo de modificación +2 pisos
- **Prioridad:** P0 · **Estimación:** 1 h · **Estado:** Backlog · **Plan:** H15,75–H16,75 · **cadena crítica**
- **Depende de:** AGT-05, AGT-07 · **Desbloquea:** AGT-11, AGT-13
- **Descripción:** Cada agente declara los parámetros que vigila (watches). Ante un ChangeSet el orquestador ejecuta solo los agentes cuyo watch intersecta el ImpactPlan y registra por qué activó u omitió cada uno (visible en la UI).
- **Objetivo:** No correr todo ante cualquier cambio: evaluación continua barata y explicable.
- **Entradas:** AGT-05; AGT-07
- **Entregable:** Planner selectivo + motivo persistido.
- **Criterios de aceptación:**
  - [ ] Cambio de terminaciones no activa al Normativo
  - [ ] +2 pisos activa 4 agentes y re-match
  - [ ] Motivo de activación u omisión persistido
- **Archivos/módulos:** `03_backend/domino/orchestrator/planner.py`

#### FE-07

**Comparación de versiones y de evaluaciones**

- **Responsable:** Lucho
- **Hito:** M3 · Ciclo de modificación +2 pisos
- **Prioridad:** P0 · **Estimación:** 1,5 h · **Estado:** Backlog · **Plan:** H16,75–H18,25
- **Depende de:** FE-05, AGT-07 · **Desbloquea:** FE-08, VIS-04
- **Descripción:** Diff de ficha (antes/después), hallazgos nuevos, resueltos y agravados, delta de costo y plazo con rango.
- **Objetivo:** Paso 7 de la demo.
- **Entradas:** AGT-07
- **Entregable:** Vista Comparar.
- **Criterios de aceptación:**
  - [ ] Delta de costo, plazo y normativa en la primera pantalla
- **Archivos/módulos:** `web/src/views/Compare.tsx`

#### FE-06

**Solicitud del mandante (+2 pisos) y efecto dominó**

- **Responsable:** Lucho
- **Hito:** M3 · Ciclo de modificación +2 pisos
- **Prioridad:** P0 · **Estimación:** 1 h · **Estado:** Backlog · **Plan:** H18,25–H19,25
- **Depende de:** FE-05, API-04 · **Desbloquea:** INT-03
- **Descripción:** Modal con cambios estructurados (pisos, superficie, materialidad, distribución) o texto libre; muestra la cadena causal del ImpactPlan antes de reevaluar.
- **Objetivo:** Paso 5 de la demo.
- **Entradas:** API-04
- **Entregable:** ChangeRequestModal.
- **Criterios de aceptación:**
  - [ ] La cadena causal se ve antes de que los agentes terminen
- **Archivos/módulos:** `web/src/views/ChangeRequest.tsx`

#### FE-08

**Comparador de alternativas y envío a revisión profesional**

- **Responsable:** Lucho
- **Hito:** M3 · Ciclo de modificación +2 pisos
- **Prioridad:** P0 · **Estimación:** 1,5 h · **Estado:** Backlog · **Plan:** H19,25–H20,75 · **cadena crítica**
- **Depende de:** FE-07, API-04, AGT-11 · **Desbloquea:** FE-11, INT-03
- **Descripción:** Mostrar A–D con m², costo, días, margen, restricción y fuentes. Separar escenarios descartados y candidatos pendientes. Selección abre revisión profesional.
- **Objetivo:** Pasos 8 y 9 de la demo.
- **Entradas:** AGT-11; API-04
- **Entregable:** Vista Alternativas.
- **Criterios de aceptación:**
  - [ ] Comparación legible en 10 segundos
  - [ ] Selección deja estado pendiente de validación humana
- **Archivos/módulos:** `web/src/views/Alternatives.tsx`

#### FE-09

**Timeline de monitoreo y estado del proyecto**

- **Responsable:** Lucho
- **Hito:** M4 · Feature freeze
- **Prioridad:** P0 · **Estimación:** 1 h · **Estado:** Backlog · **Plan:** H20,75–H21,75
- **Depende de:** FE-05, AGT-13 · **Desbloquea:** FE-10, INT-04, INT-05
- **Descripción:** Mostrar timeline y fuente; cargar aviso simulado, editar plazo del cierre o costo de acopio y comparar informe previo/nuevo. El detalle se concentra en el recorrido de 90 s. Vicho consume los límites, valores de acopio y trazas del mock compartido para probar el slider antes de conectar la API.
- **Objetivo:** Paso 10 de la demo: el sistema sigue vigilando.
- **Entradas:** AGT-13
- **Entregable:** Vista Monitoreo.
- **Criterios de aceptación:**
  - [ ] Evento sin cruce y evento relevante tienen motivo visible
  - [ ] El cambio de 300 a 400 UF reactiva el cálculo y muestra la consulta
- **Archivos/módulos:** `web/src/views/Monitoring.tsx`

#### AGT-16

**Revisión periódica programada**

- **Responsable:** Lucho
- **Hito:** M4 · Feature freeze
- **Prioridad:** P1 · **Estimación:** 0,75 h · **Estado:** Backlog · **Plan:** fuera del plan
- **Depende de:** AGT-13 · **Desbloquea:** —
- **Descripción:** APScheduler (o tarea asyncio) que emite periodic_check cada N minutos en demo y diario en producción; endpoint POST /monitor/tick para forzarlo en vivo.
- **Objetivo:** Mostrar proactividad sin intervención del usuario.
- **Entregable:** monitor/scheduler.py.
- **Criterios de aceptación:**
  - [ ] tick manual y programado generan evento visible en el timeline
- **Archivos/módulos:** `03_backend/domino/monitor/scheduler.py`

#### AGT-17

**Borradores de solicitudes de información (RFI)**

- **Responsable:** Lucho
- **Hito:** M4 · Feature freeze
- **Prioridad:** P1 · **Estimación:** 1 h · **Estado:** Backlog · **Plan:** fuera del plan
- **Depende de:** AGT-07 · **Desbloquea:** —
- **Descripción:** Para cada hallazgo de información faltante o inconsistencia, generar una solicitud (destinatario, pregunta, documento, plazo sugerido) exportable a Markdown o Excel: se integra al flujo actual por correo y planillas.
- **Objetivo:** Entregar trabajo listo para enviar, no solo alertas.
- **Entradas:** AGT-07
- **Entregable:** Endpoint de exportación de RFIs.
- **Criterios de aceptación:**
  - [ ] Las 3 fallas plantadas generan RFIs legibles
- **Archivos/módulos:** `03_backend/domino/orchestrator/rfi.py`

#### AGT-19

**Verificador de correcciones sobre hallazgos abiertos**

- **Responsable:** Lucho
- **Hito:** M4 · Feature freeze
- **Prioridad:** P1 · **Estimación:** 1 h · **Estado:** Backlog · **Plan:** fuera del plan
- **Depende de:** AGT-07 · **Desbloquea:** —
- **Descripción:** Cuando llega una versión corregida, contrastarla con los hallazgos abiertos y marcarlos resueltos, persistentes o agravados con evidencia.
- **Objetivo:** Cerrar el ciclo de la Propuesta 2: verificar que las correcciones se hicieron.
- **Entregable:** Estado de hallazgos actualizado por versión.
- **Criterios de aceptación:**
  - [ ] Subir documento faltante resuelve el hallazgo correspondiente
- **Archivos/módulos:** `03_backend/domino/orchestrator/consolidate.py`

#### API-06

**Exportar informe de evaluación (Markdown/PDF)**

- **Responsable:** Lucho (colabora: Vicho)
- **Hito:** M4 · Feature freeze
- **Prioridad:** P1 · **Estimación:** 1 h · **Estado:** Backlog · **Plan:** fuera del plan
- **Depende de:** API-03, AGT-07 · **Desbloquea:** —
- **Descripción:** GET /evaluations/{id}/report.md con estado, riesgos, alternativas y evidencias; PDF vía impresión del navegador.
- **Objetivo:** Integración con el flujo actual: un documento que se adjunta a un correo.
- **Entregable:** Endpoint de informe.
- **Criterios de aceptación:**
  - [ ] Informe abre bien en Word/Google Docs
- **Archivos/módulos:** `03_backend/domino/api/routers/reports.py`

#### FE-11

**Modo presentación y pulido visual**

- **Responsable:** Lucho (colabora: Javi)
- **Hito:** M4 · Feature freeze
- **Prioridad:** P1 · **Estimación:** 1,5 h · **Estado:** Backlog · **Plan:** fuera del plan
- **Depende de:** FE-08 · **Desbloquea:** —
- **Descripción:** Tipografía grande para proyector, atajos de teclado por paso de la demo, estados vacíos y de error cuidados.
- **Objetivo:** Demo fluida y legible desde el fondo de la sala.
- **Entregable:** Modo ?present=1.
- **Criterios de aceptación:**
  - [ ] Toda la demo navegable con teclado
- **Archivos/módulos:** `web/src/`

#### AGT-18

**Observabilidad externa de agentes (Langfuse u OpenTelemetry)**

- **Responsable:** Lucho
- **Hito:** M4 · Feature freeze
- **Prioridad:** P2 · **Estimación:** 1 h · **Estado:** Backlog · **Plan:** fuera del plan
- **Depende de:** AGT-03 · **Desbloquea:** —
- **Descripción:** Exportar trazas de AgentRun a una herramienta de observabilidad self-hosted o con plan gratuito. Solo si sobra tiempo: la traza propia en la UI ya cubre la demo.
- **Objetivo:** Depuración y métricas de costo por evaluación.
- **Entregable:** Trazas visibles en la herramienta elegida.
- **Criterios de aceptación:**
  - [ ] Una evaluación aparece como traza con spans por agente
- **Riesgos:** Tiempo de setup: no vale la pena antes de M3
- **Archivos/módulos:** `03_backend/domino/runtime/tracing.py`

#### FE-10

**Mapa con proyecto y externalidades**

- **Responsable:** Lucho
- **Hito:** M4 · Feature freeze
- **Prioridad:** P2 · **Estimación:** 1,5 h · **Estado:** Backlog · **Plan:** fuera del plan
- **Depende de:** EXT-01, FE-09 · **Desbloquea:** —
- **Descripción:** MapLibre con el terreno del proyecto, radio de influencia y obras cercanas coloreadas por relevancia.
- **Objetivo:** Contexto territorial visual.
- **Entradas:** EXT-01
- **Entregable:** Componente ProjectMap.
- **Criterios de aceptación:**
  - [ ] Obra cercana clickeable abre el evento
- **Riesgos:** Tiles externos bloqueados: usar estilo OSM con atribución
- **Archivos/módulos:** `web/src/components/ProjectMap.tsx`

#### VIS-02

**Aprendizaje organizacional: decisiones validadas como conocimiento histórico**

- **Responsable:** Lucho
- **Hito:** VIS · Visión de producto
- **Prioridad:** P3 · **Estimación:** 6 h · **Estado:** Backlog · **Plan:** fuera del plan
- **Depende de:** AGT-07 · **Desbloquea:** —
- **Descripción:** Cada corrección y alternativa aprobada por un profesional se guarda como lección validada y mejora el Match y los ratios.
- **Objetivo:** El sistema mejora con cada proyecto de la empresa.
- **Entregable:** Visión en el pitch.
- **Criterios de aceptación:**
  - [ ] Mencionado en la diapositiva de visión

### Camilo

**Conocimiento y agentes de dominio.** Base de datos, ingesta, datasets, Match, agentes Normativo, Costos y Plazos, e Ingeniería.

**Módulos:** Ingesta y extracción, Base de conocimiento, Externalidades, Agente Match, Técnico e Ingeniería, Costos y Plazos, Normativo

| Tarea | Prioridad | Hito | Horas | Plan |
|---|---|---|---|---|
| [CORE-02](#core-02) · Crear monorepo, estructura de carpetas y comandos make | P0 | M0 | 1 | H0,75–H1,75 |
| [CORE-05](#core-05) · Docker Compose con PostgreSQL + pgvector y fallback SQLite | P0 | M0 | 0,5 | H1,75–H2,25 |
| [DATA-01](#data-01) · Esquema de base de datos y migración inicial | P0 | M1 | 1,5 | H2,25–H3,75 |
| [DATA-02](#data-02) · Repositorios de datos y versionamiento documental | P0 | M1 | 1 | H3,75–H4,75 |
| [DATA-04](#data-04) · Dataset sintético de 10 comparables y un descarte | P0 | M2 | 2 | H4,75–H6,75 |
| [DATA-07](#data-07) · Indexación full-text de EETT y lecciones | P0 | M2 | 1 | H6,75–H7,75 |
| [MATCH-01](#match-01) · Agente Match: similitud híbrida explicable | P0 | M2 | 2 | H7,75–H9,75 |
| [NORM-02](#norm-02) · Agente Normativo: motor de reglas y explicación con citas | P0 | M2 | 2 | H9,75–H11,75 |
| [COST-01](#cost-01) · Agente Costos y Plazos | P0 | M2 | 2,5 | H11,75–H14,25 |
| [DATA-06](#data-06) · Ingesta: PDF y Excel a texto, tablas y ficha estructurada | P0 | M2 | 2,5 | H14,25–H16,75 |
| [AGT-09](#agt-09) · Agente Técnico e Ingeniería | P0 | M2 | 1,5 | H16,75–H18,25 |
| [MATCH-02](#match-02) · Explicación del match, riesgos recurrentes y estimación preliminar | P0 | M2 | 1 | H18,25–H19,25 |
| [INT-02](#int-02) · Integración M2: evaluación inicial real con datos demo | P0 | M2 | 1 | H19,25–H20,25 |
| [AGT-02](#agt-02) · Caché de replay para demo sin red | P0 | M3 | 1 | H20,25–H21,25 |
| [AGT-15](#agt-15) · Tests de propagación, reglas de estado y orquestación | P0 | M3 | 1 | H21,25–H22,25 |
| [DEMO-04](#demo-04) · Kit de contingencia: video, capturas, replay y laptop B | P0 | M5 | 0,5 | H25,25–H25,75 |
| [CORE-06](#core-06) · Checks locales: lint, typecheck y tests en make check | P1 | M1 | 0,5 | fuera del plan |
| [COST-02](#cost-02) · Detección de partidas omitidas frente a proyectos similares | P1 | M3 | 1 | fuera del plan |
| [DATA-08](#data-08) · Embeddings multilingües y búsqueda híbrida (RRF) | P1 | M3 | 1,5 | fuera del plan |
| [EXT-01](#ext-01) · Conectores de obras reales (stretch fuera de P0) | P2 | M4 | 2 | fuera del plan |
| [NORM-03](#norm-03) · Evento de actualización normativa simulada | P2 | M4 | 0,75 | fuera del plan |
| [VIS-01](#vis-01) · Conectores con Presto, ERP y planillas de la constructora | P3 | VIS | 8 | fuera del plan |
| [VIS-03](#vis-03) · Normativa multi-comuna y lectura asistida del CIP | P3 | VIS | 12 | fuera del plan |

#### CORE-02

**Crear monorepo, estructura de carpetas y comandos make**

- **Responsable:** Camilo
- **Hito:** M0 · Contratos congelados
- **Prioridad:** P0 · **Estimación:** 1 h · **Estado:** Backlog · **Plan:** H0,75–H1,75
- **Depende de:** CORE-01 · **Desbloquea:** CORE-05, CORE-06, CORE-07, API-01
- **Descripción:** git init y repo remoto; estructura 03_backend/ (paquete domino), web/, 05_datos/, tests/, research/, pitch/; pyproject con uv; .gitignore; .env.example; Makefile con dev, test, seed, e2e; CODEOWNERS por carpeta según TEAM_RESPONSIBILITIES.md.
- **Objetivo:** Base común donde los tres devs integren sin pisarse.
- **Entradas:** ARCHITECTURE.md › Estructura del repositorio
- **Entregable:** Repositorio con estructura, README de arranque y make dev funcionando.
- **Criterios de aceptación:**
  - [ ] Clonar + make dev funciona en las 3 máquinas
  - [ ] .env.example sin secretos
  - [ ] CODEOWNERS refleja la propiedad de módulos
- **Riesgos:** Versiones distintas de Python/Node: fijar Python 3.12 y Node 22 LTS en README
- **Archivos/módulos:** `Makefile`, `03_backend/pyproject.toml`, `web/package.json`, `.env.example`, `CODEOWNERS`, `README.md`

#### CORE-05

**Docker Compose con PostgreSQL + pgvector y fallback SQLite**

- **Responsable:** Camilo
- **Hito:** M0 · Contratos congelados
- **Prioridad:** P0 · **Estimación:** 0,5 h · **Estado:** Backlog · **Plan:** H1,75–H2,25
- **Depende de:** CORE-02 · **Desbloquea:** DATA-01
- **Descripción:** Servicio db con imagen pgvector, healthcheck e init SQL que crea la extensión vector. DATABASE_URL permite cambiar a SQLite local sin Docker.
- **Objetivo:** Base de datos idéntica en las 3 máquinas en minutos.
- **Entradas:** TECH_STACK.md
- **Entregable:** docker-compose.yml + infra/db/init.sql.
- **Criterios de aceptación:**
  - [ ] docker compose up db queda healthy
  - [ ] DATABASE_URL=sqlite:///domino.db funciona en modo degradado
  - [ ] Extensión vector creada al iniciar
- **Riesgos:** Docker no disponible en una máquina: usar Neon free tier o SQLite
- **Archivos/módulos:** `docker-compose.yml`, `infra/db/init.sql`
- **Contingencia:** SQLite + búsqueda full-text simple (sin vectores) si Postgres falla.

#### DATA-01

**Esquema de base de datos y migración inicial**

- **Responsable:** Camilo
- **Hito:** M1 · Esqueleto E2E con stubs
- **Prioridad:** P0 · **Estimación:** 1,5 h · **Estado:** Backlog · **Plan:** H2,25–H3,75
- **Depende de:** CORE-03, CORE-05 · **Desbloquea:** DATA-02
- **Descripción:** SQLModel/SQLAlchemy + Alembic con las 12 tablas de DATA_MODEL.md. JSONB para fichas y payloads; columna data_origin en projects y findings; índices GIN (tsvector) y vectorial.
- **Objetivo:** Persistencia única para relacional, texto y vectores.
- **Entradas:** 02_planificacion/DATA_MODEL.md
- **Entregable:** 03_backend/domino/data/db/models.py + migración.
- **Criterios de aceptación:**
  - [ ] make migrate crea el esquema en Postgres y en SQLite
  - [ ] data_origin presente
  - [ ] Índices creados
- **Riesgos:** Diferencias JSONB/SQLite: usar tipo JSON genérico de SQLAlchemy
- **Archivos/módulos:** `03_backend/domino/data/db/models.py`, `03_backend/migrations/`

#### DATA-02

**Repositorios de datos y versionamiento documental**

- **Responsable:** Camilo
- **Hito:** M1 · Esqueleto E2E con stubs
- **Prioridad:** P0 · **Estimación:** 1 h · **Estado:** Backlog · **Plan:** H3,75–H4,75
- **Depende de:** DATA-01 · **Desbloquea:** AGT-03, AGT-13, DATA-06, DATA-07, API-02, INT-01
- **Descripción:** Funciones de acceso: create_version, add_document (sha256 + version_no incremental), get_latest, save_agent_run, save_findings, add_event. Archivos en storage/ por hash, nunca se sobrescriben.
- **Objetivo:** Versionar todo para poder comparar y trazar.
- **Entradas:** DATA-01
- **Entregable:** 03_backend/domino/data/repositories/.
- **Criterios de aceptación:**
  - [ ] Subir el mismo archivo dos veces no duplica
  - [ ] Nueva versión conserva la anterior
  - [ ] Tests de repositorio pasan
- **Archivos/módulos:** `03_backend/domino/data/repositories/`

#### DATA-04

**Dataset sintético de 10 comparables y un descarte**

- **Responsable:** Camilo (colabora: Javi)
- **Hito:** M2 · Evaluación inicial real
- **Prioridad:** P0 · **Estimación:** 2 h · **Estado:** Backlog · **Plan:** H4,75–H6,75
- **Depende de:** CORE-03, RES-03 · **Desbloquea:** DATA-07, MATCH-01, API-05
- **Descripción:** Generar por plantilla diez fichas residenciales H01–H10 y una de tipología distinta. Registrar en siete comparables el ajuste sanitario simulado con media 850 UF; guardar plano, revisión y partida por antecedente. Mantener la muestra etiquetada como sintética.
- **Objetivo:** Memoria histórica creíble para el Match y para Costos y Plazos.
- **Entradas:** RES-03; Contratos v1
- **Entregable:** 05_datos/historical/*.json + README.
- **Criterios de aceptación:**
  - [ ] 10 comparables y un descarte validan contra ProjectSheet
  - [ ] 7 de 10 registran ajuste sanitario y su costo medio es 850 UF
  - [ ] El histórico queda diferenciado de cantidades y precios vigentes
- **Riesgos:** Datos poco creíbles: revisar con un profesional en RES-05
- **Archivos/módulos:** `05_datos/historical/`

#### DATA-07

**Indexación full-text de EETT y lecciones**

- **Responsable:** Camilo
- **Hito:** M2 · Evaluación inicial real
- **Prioridad:** P0 · **Estimación:** 1 h · **Estado:** Backlog · **Plan:** H6,75–H7,75
- **Depende de:** DATA-02, DATA-04 · **Desbloquea:** DATA-08, MATCH-01
- **Descripción:** Chunking por sección; tsvector con configuración 'spanish' e índice GIN; ranking con ts_rank para recuperar lecciones y especificaciones de proyectos similares.
- **Objetivo:** Recuperación textual explicable sin depender de embeddings.
- **Entradas:** DATA-04
- **Entregable:** knowledge_chunks poblada + función search_text().
- **Criterios de aceptación:**
  - [ ] Consulta 'muros hormigón' devuelve chunks pertinentes de similares
- **Archivos/módulos:** `03_backend/domino/data/retrieval.py`

#### MATCH-01

**Agente Match: similitud híbrida explicable**

- **Responsable:** Camilo
- **Hito:** M2 · Evaluación inicial real
- **Prioridad:** P0 · **Estimación:** 2 h · **Estado:** Backlog · **Plan:** H7,75–H9,75
- **Depende de:** DATA-04, DATA-07 · **Desbloquea:** MATCH-02, COST-01
- **Descripción:** Excluir otra tipología con razón. Ordenar comparables por m², pisos, material, sistema y especialidades, con desglose 0–1 y texto de EETT. Mostrar top 3 y calcular agregados sobre los diez comparables elegibles.
- **Objetivo:** Aprovechar la memoria histórica con un puntaje que se pueda explicar.
- **Entradas:** DATA-04; DATA-07
- **Entregable:** 03_backend/domino/agents/matching/score.py.
- **Criterios de aceptación:**
  - [ ] Score y confianza en 0–1; UI convierte a porcentaje
  - [ ] La tipología incompatible se excluye con motivo; ranking estable
  - [ ] El agregado conserva denominador 10 y 7 antecedentes trazables
- **Riesgos:** Pesos arbitrarios: documentarlos y exponerlos en la UI
- **Archivos/módulos:** `03_backend/domino/agents/matching/`

#### NORM-02

**Agente Normativo: motor de reglas y explicación con citas**

- **Responsable:** Camilo
- **Hito:** M2 · Evaluación inicial real
- **Prioridad:** P0 · **Estimación:** 2 h · **Estado:** Backlog · **Plan:** H9,75–H11,75
- **Depende de:** NORM-01, AGT-06 · **Desbloquea:** AGT-11, NORM-03, INT-02, VIS-03
- **Descripción:** Reglas deterministas: ficha vs parámetros de zona → cumple, no cumple o no verificable (dato faltante). El LLM solo redacta explicación y recomendación citando la regla. Nunca afirma cumplimiento global; siempre 'sujeto a revisión profesional y de la DOM'.
- **Objetivo:** Viabilidad normativa por comuna en minutos, con respaldo.
- **Entradas:** NORM-01; AGT-06
- **Entregable:** 03_backend/domino/agents/regulatory/.
- **Criterios de aceptación:**
  - [ ] A: seis pisos y 18 m incumplen los límites base citados
  - [ ] B: cinco pisos y 15 m pasan solo el control de altura; las otras revisiones quedan no verificables
  - [ ] Cada hallazgo enlaza la regla y conserva evidencia
- **Riesgos:** Interpretación normativa compleja (rasantes): declarar fuera de alcance y marcar no verificable
- **Archivos/módulos:** `03_backend/domino/agents/regulatory/`

#### COST-01

**Agente Costos y Plazos**

- **Responsable:** Camilo
- **Hito:** M2 · Evaluación inicial real
- **Prioridad:** P0 · **Estimación:** 2,5 h · **Estado:** Backlog · **Plan:** H11,75–H14,25
- **Depende de:** MATCH-01, AGT-06, AGT-05 · **Desbloquea:** AGT-11, COST-02, INT-02
- **Descripción:** Calcular UF y días a partir de partidas y supuestos trazables. En el fixture P0, el costo es incremental al cambio; calcular margen sobre venta fija e impactos del desvío y acopio. Usar rangos solo con datos suficientes.
- **Objetivo:** Traducir riesgos técnicos a plata y tiempo.
- **Entradas:** MATCH-01; AGT-05; DATA-04
- **Entregable:** 03_backend/domino/agents/cost_schedule/.
- **Criterios de aceptación:**
  - [ ] A–D exponen costos y días incrementales; precio 21.000 UF y costo tope 17.850 UF
  - [ ] Acopio 300/350/400 UF → 15,24% / 15,00% / 14,76%; comparar sin redondear
  - [ ] Cada cifra lleva método y origen; sin valor faltante inventado
- **Riesgos:** Precisión discutible: mostrar rango y método, no un número único
- **Archivos/módulos:** `03_backend/domino/agents/cost_schedule/`

#### DATA-06

**Ingesta: PDF y Excel a texto, tablas y ficha estructurada**

- **Responsable:** Camilo
- **Hito:** M2 · Evaluación inicial real
- **Prioridad:** P0 · **Estimación:** 2,5 h · **Estado:** Backlog · **Plan:** H14,25–H16,75
- **Depende de:** AGT-01, DATA-02, DATA-05 · **Desbloquea:** AGT-09, COST-02, INT-02, VIS-01
- **Descripción:** Extraer PDF nacido digital y Excel a ProjectSheet. Guardar documento, revisión y página o celda para parámetros críticos. Una corrección crea versión; un dato ausente queda null con consulta. Fallback: ficha pre-extraída con fuentes.
- **Objetivo:** Que el paso 1 de la demo sea real: subir documentos y obtener la ficha.
- **Entradas:** DATA-05; AGT-01
- **Entregable:** 03_backend/domino/data/ingestion/.
- **Criterios de aceptación:**
  - [ ] Excel → ≥12 partidas normalizadas
  - [ ] EETT → ficha con ≥80% de campos correctos vs referencia
  - [ ] Fallback activable por flag
- **Riesgos:** PDF escaneado: OCR fuera de P0
- **Archivos/módulos:** `03_backend/domino/data/ingestion/`
- **Contingencia:** INGEST_FALLBACK=1 carga la ficha de referencia y deja la extracción como paso visible.

#### AGT-09

**Agente Técnico e Ingeniería**

- **Responsable:** Camilo
- **Hito:** M2 · Evaluación inicial real
- **Prioridad:** P0 · **Estimación:** 1,5 h · **Estado:** Backlog · **Plan:** H16,75–H18,25
- **Depende de:** AGT-06, DATA-06 · **Desbloquea:** INT-02
- **Descripción:** Checklist de antecedentes requeridos por etapa (mecánica de suelos, cálculo estructural, factibilidades sanitaria y eléctrica, CIP) → información faltante; disparadores de revisión por especialista (pisos/cargas → estructural; unidades → sanitaria, eléctrica, ascensores); inconsistencias EETT vs presupuesto (reglas + LLM sobre fragmentos).
- **Objetivo:** Detectar lo que falta o no calza antes de avanzar de etapa.
- **Entradas:** DATA-06; AGT-06
- **Entregable:** 03_backend/domino/agents/engineering/.
- **Criterios de aceptación:**
  - [ ] Detecta las 3 fallas plantadas de DATA-05
  - [ ] +2 pisos recomienda revisión estructural con motivo
  - [ ] Hallazgos con evidencia (documento + fragmento)
- **Archivos/módulos:** `03_backend/domino/agents/engineering/`

#### MATCH-02

**Explicación del match, riesgos recurrentes y estimación preliminar**

- **Responsable:** Camilo
- **Hito:** M2 · Evaluación inicial real
- **Prioridad:** P0 · **Estimación:** 1 h · **Estado:** Backlog · **Plan:** H18,25–H19,25
- **Depende de:** MATCH-01, AGT-01 · **Desbloquea:** INT-02
- **Descripción:** Devolver MatchOutput con matches ordenados, resumen 7/10 y 850 UF de media histórica simulada, exclusiones razonadas y hallazgo sanitario con fuente. El antecedente abre una revisión; el costo actual solo cambia con evidencia vigente.
- **Objetivo:** Que el usuario entienda por qué un proyecto histórico importa.
- **Entradas:** MATCH-01
- **Entregable:** AgentOutput del Match con findings y matches.
- **Criterios de aceptación:**
  - [ ] El orquestador puede deserializar MatchOutput y usar matches como match_context
  - [ ] Caso sin comparables: [] y estimación null, con motivo
  - [ ] Cada recomendación cita documento/revisión/localizador
  - [ ] Los siete antecedentes incluyen fecha, revisión y página o celda; la consulta a proveedores queda como borrador.
- **Archivos/módulos:** `03_backend/domino/agents/matching/agent.py`

#### INT-02

**Integración M2: evaluación inicial real con datos demo**

- **Responsable:** Camilo (colabora: Lucho, Vicho)
- **Hito:** M2 · Evaluación inicial real
- **Prioridad:** P0 · **Estimación:** 1 h · **Estado:** Backlog · **Plan:** H19,25–H20,25
- **Depende de:** MATCH-02, NORM-02, COST-01, AGT-09, AGT-08, AGT-07, DATA-06, FE-03, FE-05, API-05 · **Desbloquea:** INT-03, PITCH-02
- **Descripción:** Reemplazar stubs por agentes reales; correr seed → ingesta → match → evaluación; revisar calidad de hallazgos con Javi.
- **Objetivo:** Primera evaluación real de punta a punta.
- **Entregable:** Tag v0.2-m2.
- **Criterios de aceptación:**
  - [ ] Las 3 fallas plantadas aparecen
  - [ ] Match ordena como se espera
  - [ ] Tiempo de evaluación < 90 s con red

#### AGT-02

**Caché de replay para demo sin red**

- **Responsable:** Camilo (colabora: Lucho)
- **Hito:** M3 · Ciclo de modificación +2 pisos
- **Prioridad:** P0 · **Estimación:** 1 h · **Estado:** Backlog · **Plan:** H20,25–H21,25
- **Depende de:** AGT-01 · **Desbloquea:** INT-04
- **Descripción:** Guardar cada respuesta LLM por hash de (modelo, system, entrada, schema) en 05_datos/demo/replay/. Con DEMO_REPLAY=1 se sirve desde la caché y la UI lo marca. Son respuestas producidas por los agentes en ensayos reales, no texto escrito a mano.
- **Objetivo:** Demo robusta ante caída de red o de la API, sin mentir sobre lo que hace el sistema.
- **Entradas:** AGT-01
- **Entregable:** Modo DEMO_REPLAY documentado.
- **Criterios de aceptación:**
  - [ ] Con la red apagada y DEMO_REPLAY=1 corre la demo completa
  - [ ] Cada AgentRun indica replayed
  - [ ] Hash estable (JSON con claves ordenadas)
- **Riesgos:** Cambio de prompt invalida la caché: regenerar en el ensayo técnico
- **Archivos/módulos:** `03_backend/domino/runtime/replay.py`, `05_datos/demo/replay/`

#### AGT-15

**Tests de propagación, reglas de estado y orquestación**

- **Responsable:** Camilo (colabora: Lucho)
- **Hito:** M3 · Ciclo de modificación +2 pisos
- **Prioridad:** P0 · **Estimación:** 1 h · **Estado:** Backlog · **Plan:** H21,25–H22,25
- **Depende de:** AGT-05, AGT-07 · **Desbloquea:** —
- **Descripción:** pytest: propagación +2 pisos, cambio irrelevante, agente que falla, reglas de estado y diff entre evaluaciones.
- **Objetivo:** Que el corazón del sistema no se rompa en las últimas horas.
- **Entregable:** tests/unit/test_impact.py, tests/unit/test_consolidate.py.
- **Criterios de aceptación:**
  - [ ] ≥8 tests pasan en make check
- **Archivos/módulos:** `tests/unit/`

#### DEMO-04

**Kit de contingencia: video, capturas, replay y laptop B**

- **Responsable:** Camilo (colabora: Javi)
- **Hito:** M5 · Demo ensayada y respaldada
- **Prioridad:** P0 · **Estimación:** 0,5 h · **Estado:** Backlog · **Plan:** H25,25–H25,75
- **Depende de:** DEMO-03, DEMO-02 · **Desbloquea:** PITCH-06
- **Descripción:** Video de respaldo en 2 dispositivos, capturas por paso, segunda laptop con el repo, seed y caché de replay, hotspot del celular configurado.
- **Objetivo:** Poder mostrar la solución aunque falle todo lo demás.
- **Entradas:** DEMO-02
- **Entregable:** Carpeta pitch/backup/.
- **Criterios de aceptación:**
  - [ ] Laptop B corre la demo en replay
  - [ ] Video accesible sin internet
- **Archivos/módulos:** `pitch/backup/`

#### CORE-06

**Checks locales: lint, typecheck y tests en make check**

- **Responsable:** Camilo
- **Hito:** M1 · Esqueleto E2E con stubs
- **Prioridad:** P1 · **Estimación:** 0,5 h · **Estado:** Backlog · **Plan:** fuera del plan
- **Depende de:** CORE-02 · **Desbloquea:** —
- **Descripción:** ruff + pytest en backend; tsc + vitest en web; un solo comando make check que se corre antes de cada merge a main.
- **Objetivo:** Evitar que main se rompa en las integraciones.
- **Entregable:** make check.
- **Criterios de aceptación:**
  - [ ] make check corre en menos de 1 minuto
  - [ ] Documentado en el procedimiento de integración
- **Archivos/módulos:** `Makefile`, `03_backend/pyproject.toml`, `web/package.json`

#### COST-02

**Detección de partidas omitidas frente a proyectos similares**

- **Responsable:** Camilo
- **Hito:** M3 · Ciclo de modificación +2 pisos
- **Prioridad:** P1 · **Estimación:** 1 h · **Estado:** Backlog · **Plan:** fuera del plan
- **Depende de:** COST-01, DATA-06 · **Desbloquea:** —
- **Descripción:** Comparar las partidas del presupuesto con las típicas de los proyectos similares y con lo exigido en las EETT; reportar omisiones con su costo estimado.
- **Objetivo:** Reforzar la Propuesta 2 con impacto económico.
- **Entregable:** Hallazgos de partidas omitidas con UF estimadas.
- **Criterios de aceptación:**
  - [ ] Detecta la partida omitida plantada con su costo
- **Archivos/módulos:** `03_backend/domino/agents/cost_schedule/`

#### DATA-08

**Embeddings multilingües y búsqueda híbrida (RRF)**

- **Responsable:** Camilo
- **Hito:** M3 · Ciclo de modificación +2 pisos
- **Prioridad:** P1 · **Estimación:** 1,5 h · **Estado:** Backlog · **Plan:** fuera del plan
- **Depende de:** DATA-07 · **Desbloquea:** —
- **Descripción:** Embeddings multilingües (ver TECH_STACK.md) en pgvector y fusión con full-text por Reciprocal Rank Fusion.
- **Objetivo:** Mejor recall en textos de especificaciones con vocabulario variable.
- **Entradas:** DATA-07
- **Entregable:** search_hybrid().
- **Criterios de aceptación:**
  - [ ] Mejora visible en 3 consultas de prueba documentadas
- **Riesgos:** Descarga del modelo lenta: precalcular y guardar vectores en el dataset
- **Archivos/módulos:** `03_backend/domino/data/retrieval.py`

#### EXT-01

**Conectores de obras reales (stretch fuera de P0)**

- **Responsable:** Camilo (colabora: Javi)
- **Hito:** M4 · Feature freeze
- **Prioridad:** P2 · **Estimación:** 2 h · **Estado:** Backlog · **Plan:** fuera del plan
- **Depende de:** AGT-13 · **Desbloquea:** FE-10
- **Descripción:** Probar fuentes públicas de obras y mapas sobre el contrato ExternalClosure. El demo P0 usa avisos sintéticos gestionados por AGT-13.
- **Objetivo:** Mostrar la Propuesta 3 sin comprometer el MVP.
- **Entradas:** 02_planificacion/data/sources.json; AGT-13
- **Entregable:** 03_backend/domino/data/integrations/ + 05_datos/external/.
- **Criterios de aceptación:**
  - [ ] Inyectar una obra cercana dispara evaluación acotada con hallazgo
- **Riesgos:** Fuente sin API o con términos de uso restrictivos: usar descarga manual o simular
- **Archivos/módulos:** `03_backend/domino/data/integrations/`
- **Contingencia:** Evento externo simulado y etiquetado, inyectado desde la UI.

#### NORM-03

**Evento de actualización normativa simulada**

- **Responsable:** Camilo
- **Hito:** M4 · Feature freeze
- **Prioridad:** P2 · **Estimación:** 0,75 h · **Estado:** Backlog · **Plan:** fuera del plan
- **Depende de:** NORM-02, AGT-13 · **Desbloquea:** —
- **Descripción:** Cambiar una regla de zona (nueva versión con fecha) y emitir regulatory_update: reevaluar solo el Normativo y Costos si cambia la factibilidad.
- **Objetivo:** Monitoreo de cambios normativos.
- **Entregable:** Evento + reevaluación selectiva.
- **Criterios de aceptación:**
  - [ ] El timeline muestra el cambio de regla y la reevaluación
- **Archivos/módulos:** `03_backend/domino/agents/regulatory/`

#### VIS-01

**Conectores con Presto, ERP y planillas de la constructora**

- **Responsable:** Camilo (colabora: Javi)
- **Hito:** VIS · Visión de producto
- **Prioridad:** P3 · **Estimación:** 8 h · **Estado:** Backlog · **Plan:** fuera del plan
- **Depende de:** DATA-06 · **Desbloquea:** —
- **Descripción:** Importar presupuestos y proyectos históricos desde las herramientas existentes en vez de reemplazarlas.
- **Objetivo:** Complementar el ecosistema actual (recomendación del mentor).
- **Entregable:** Visión en el pitch.
- **Criterios de aceptación:**
  - [ ] Mencionado en la diapositiva de visión

#### VIS-03

**Normativa multi-comuna y lectura asistida del CIP**

- **Responsable:** Camilo (colabora: Javi)
- **Hito:** VIS · Visión de producto
- **Prioridad:** P3 · **Estimación:** 12 h · **Estado:** Backlog · **Plan:** fuera del plan
- **Depende de:** NORM-02 · **Desbloquea:** —
- **Descripción:** Base de reglas por comuna y zona, actualizada desde fuentes oficiales, y extracción de parámetros desde el Certificado de Informaciones Previas.
- **Objetivo:** Escalar más allá de la comuna demo.
- **Entregable:** Visión en el pitch.
- **Criterios de aceptación:**
  - [ ] Mencionado en la diapositiva de visión

### Vicho

**API e integración técnica.** API FastAPI + SSE, contratos compartidos, integración y E2E, runtime LLM, trazas, consolidación, agente de Arquitectura, alternativas, monitoreo, correo del proyecto y ensayo técnico.

**Módulos:** Runtime LLM y trazas, Arquitectura, Alternativas, Monitoreo continuo, Validación humana, API + SSE, Contratos compartidos

| Tarea | Prioridad | Hito | Horas | Plan |
|---|---|---|---|---|
| [CORE-03](#core-03) · Definir contratos compartidos (Pydantic) y exportar JSON Schema | P0 | M0 | 1,5 | H0,75–H2,25 |
| [CORE-07](#core-07) · Manejo de secretos y credenciales del LLM | P0 | M0 | 0,25 | H2,25–H2,5 |
| [AGT-01](#agt-01) · Runtime LLM con structured outputs y modelo por agente | P0 | M1 | 2 | H2,5–H4,5 |
| [API-01](#api-01) · Esqueleto FastAPI: routers, CORS, health y OpenAPI | P0 | M1 | 1 | H4,5–H5,5 |
| [AGT-03](#agt-03) · Trazabilidad de AgentRun y eventos de progreso | P0 | M1 | 1 | H5,5–H6,5 |
| [API-02](#api-02) · Endpoints de proyectos, documentos y versiones | P0 | M1 | 1,5 | H6,5–H8 |
| [API-03](#api-03) · Endpoints de evaluación y stream SSE de progreso | P0 | M1 | 1,5 | H8–H9,5 |
| [INT-01](#int-01) · Integración M1: esqueleto E2E con agentes stub | P0 | M1 | 1 | H9,5–H10,5 |
| [AGT-07](#agt-07) · Consolidación: deduplicar, contradicciones, prioridad y estado | P0 | M2 | 2 | H10,5–H12,5 |
| [AGT-08](#agt-08) · Agente de Arquitectura | P0 | M2 | 1,5 | H12,5–H14 |
| [API-05](#api-05) · Seed y reset de la demo en un comando | P0 | M2 | 0,5 | H14–H14,5 |
| [API-04](#api-04) · Endpoints de cambios, alternativas, revisión humana y eventos | P0 | M3 | 1,5 | H14,5–H16 |
| [AGT-11](#agt-11) · Generador de alternativas y comparación de escenarios | P0 | M3 | 2,5 | H16,75–H19,25 |
| [AGT-13](#agt-13) · Monitor de eventos y reevaluación | P0 | M4 | 1,5 | H19,25–H20,75 |
| [INT-03](#int-03) · Integración M3: ciclo completo +2 pisos | P0 | M3 | 1 | H20,75–H21,75 |
| [INT-04](#int-04) · Prueba E2E automatizada y replay offline verificado | P0 | M4 | 1,5 | H21,75–H23,25 |
| [INT-05](#int-05) · Feature freeze y bug bash | P0 | M4 | 1 | H23,25–H24,25 |
| [DEMO-03](#demo-03) · Ensayo técnico en la máquina de presentación (con y sin red) | P0 | M5 | 1 | H24,25–H25,25 |
| [VIS-04](#vis-04) · Visor BIM/IFC con elementos afectados por el cambio | P3 | VIS | 10 | fuera del plan |

#### CORE-03

**Definir contratos compartidos (Pydantic) y exportar JSON Schema**

- **Responsable:** Vicho (colabora: Camilo, Lucho)
- **Hito:** M0 · Contratos congelados
- **Prioridad:** P0 · **Estimación:** 1,5 h · **Estado:** Backlog · **Plan:** H0,75–H2,25 · **cadena crítica**
- **Depende de:** CORE-01 · **Desbloquea:** CORE-04, AGT-01, AGT-04, AGT-06, DATA-01, DATA-04, DATA-05, NORM-01, API-01
- **Descripción:** Vicho implementa modelos compartidos y exporta JSON Schema Draft 2020-12; Camilo valida ProjectVersion y MatchOutput; Lucho consume el mismo fixture y exporta tipos en CORE-04. Usar primero el recorrido válido y variantes sin comparables y con evidencia pendiente.
- **Objetivo:** Que agentes, API y frontend hablen el mismo idioma desde la hora 2.
- **Entradas:** 02_planificacion/API_CONTRACTS.md; 02_planificacion/contracts/schema_demo.json; 02_planificacion/contracts/mock_data.json
- **Entregable:** Paquete domino.contracts + contracts/schema/*.json + 05_datos/demo/fixtures/*.json.
- **Criterios de aceptación:**
  - [ ] Los modelos del producto validan los payloads del fixture y rechazan versión cruzada, unidades incorrectas y calificadores fuera de 0–1
  - [ ] Match devuelve matches, findings y evidencia usando el sobre AgentOutput
  - [ ] Camilo, Lucho y Vicho aprueban v1 antes de integrar sus módulos; nuevos campos compatibles requieren revisión
- **Riesgos:** Contrato demasiado grande: partir con campos mínimos y extender con campos opcionales
- **Archivos/módulos:** `03_backend/domino/contracts/`, `03_backend/domino/contracts/schema/`, `05_datos/demo/fixtures/`

#### CORE-07

**Manejo de secretos y credenciales del LLM**

- **Responsable:** Vicho
- **Hito:** M0 · Contratos congelados
- **Prioridad:** P0 · **Estimación:** 0,25 h · **Estado:** Backlog · **Plan:** H2,25–H2,5
- **Depende de:** CORE-02 · **Desbloquea:** —
- **Descripción:** Credenciales solo en el entorno local (MISTRAL_API_KEY u OPENROUTER_API_KEY en .env no versionado). .env en .gitignore, variables documentadas en .env.example, logs sin claves ni documentos completos.
- **Objetivo:** Cero secretos en el repo y demo sin sustos.
- **Entradas:** ARCHITECTURE.md › Seguridad y secretos
- **Entregable:** .env.example completo y regla en README.
- **Criterios de aceptación:**
  - [ ] git grep de claves no encuentra nada
  - [ ] Cada dev puede llamar al LLM desde su máquina
- **Riesgos:** Clave compartida por chat: rotarla después de la hackathon
- **Archivos/módulos:** `.env.example`, `.gitignore`, `README.md`

#### AGT-01

**Runtime LLM con structured outputs y modelo por agente**

- **Responsable:** Vicho
- **Hito:** M1 · Esqueleto E2E con stubs
- **Prioridad:** P0 · **Estimación:** 2 h · **Estado:** Backlog · **Plan:** H2,5–H4,5
- **Depende de:** CORE-03 · **Desbloquea:** AGT-02, AGT-03, AGT-06, DATA-06, MATCH-02
- **Descripción:** Ampliar el adaptador de Mistral AI y OpenRouter con call_structured(agent, system, payload, schema), validación Pydantic y modelo configurable por agente. Registrar latencia, tokens y respuestas incompletas. Acotar los reintentos y los tiempos de espera.
- **Objetivo:** Que todos los agentes llamen al LLM igual, con salida validada y trazable.
- **Entradas:** Contratos v1; TECH_STACK.md › LLM
- **Entregable:** 03_backend/domino/runtime/llm.py + tests.
- **Criterios de aceptación:**
  - [ ] Test con schema simple devuelve objeto Pydantic válido
  - [ ] Errores del proveedor manejados y trazados
  - [ ] Modelo por agente configurable en .env
- **Riesgos:** Latencia alta en la demo: replay (AGT-02) y esfuerzo bajo para agentes simples
- **Archivos/módulos:** `03_backend/domino/runtime/llm.py`, `03_backend/domino/runtime/config.py`
- **Contingencia:** Si la API falla durante el desarrollo, los agentes devuelven fixtures y se sigue integrando.

#### API-01

**Esqueleto FastAPI: routers, CORS, health y OpenAPI**

- **Responsable:** Vicho
- **Hito:** M1 · Esqueleto E2E con stubs
- **Prioridad:** P0 · **Estimación:** 1 h · **Estado:** Backlog · **Plan:** H4,5–H5,5
- **Depende de:** CORE-02, CORE-03 · **Desbloquea:** API-02, API-03, API-05
- **Descripción:** App FastAPI con routers vacíos según API_CONTRACTS.md, CORS para web, GET /health, OpenAPI publicado en /docs.
- **Objetivo:** Contrato HTTP visible para todos.
- **Entradas:** API_CONTRACTS.md
- **Entregable:** 03_backend/domino/api/main.py + routers.
- **Criterios de aceptación:**
  - [ ] /docs lista todos los endpoints P0
  - [ ] /health responde con versión y modo replay
- **Archivos/módulos:** `03_backend/domino/api/`

#### AGT-03

**Trazabilidad de AgentRun y eventos de progreso**

- **Responsable:** Vicho (colabora: Lucho)
- **Hito:** M1 · Esqueleto E2E con stubs
- **Prioridad:** P0 · **Estimación:** 1 h · **Estado:** Backlog · **Plan:** H5,5–H6,5
- **Depende de:** AGT-01, DATA-02 · **Desbloquea:** AGT-18, API-03
- **Descripción:** Persistir AgentRun (agente, input_hash, referencias de entrada, salida, modelo, tokens, latencia, estado, error, replayed) y publicar eventos agent.started, agent.finished, agent.failed, agent.skipped y finding.created en un bus asyncio que API-03 expone por SSE.
- **Objetivo:** Que cada recomendación pueda rastrearse hasta su agente, datos y evidencia.
- **Entradas:** DATA-02; API_CONTRACTS.md › Eventos SSE
- **Entregable:** 03_backend/domino/runtime/tracing.py + bus de eventos.
- **Criterios de aceptación:**
  - [ ] Cada hallazgo referencia agent_run_id
  - [ ] Un evento SSE por cada cambio de estado de agente
  - [ ] GET /agent-runs/{id} devuelve la traza completa
- **Archivos/módulos:** `03_backend/domino/runtime/tracing.py`, `03_backend/domino/runtime/bus.py`

#### API-02

**Endpoints de proyectos, documentos y versiones**

- **Responsable:** Vicho (colabora: Camilo)
- **Hito:** M1 · Esqueleto E2E con stubs
- **Prioridad:** P0 · **Estimación:** 1,5 h · **Estado:** Backlog · **Plan:** H6,5–H8
- **Depende de:** API-01, DATA-02 · **Desbloquea:** —
- **Descripción:** POST/GET /projects, POST /projects/{id}/documents (multipart), POST /projects/{id}/ingest, GET /projects/{id}/versions y GET /projects/{id}/versions/{a}/diff/{b}.
- **Objetivo:** Cargar y versionar proyectos desde la UI.
- **Entradas:** DATA-02
- **Entregable:** Routers projects y documents.
- **Criterios de aceptación:**
  - [ ] Subida de archivo crea Document versionado
  - [ ] Diff entre versiones devuelve cambios por campo
- **Archivos/módulos:** `03_backend/domino/api/routers/projects.py`

#### API-03

**Endpoints de evaluación y stream SSE de progreso**

- **Responsable:** Vicho (colabora: Lucho)
- **Hito:** M1 · Esqueleto E2E con stubs
- **Prioridad:** P0 · **Estimación:** 1,5 h · **Estado:** Backlog · **Plan:** H8–H9,5
- **Depende de:** API-01, AGT-06, AGT-03 · **Desbloquea:** API-04, API-06, INT-01
- **Descripción:** POST /projects/{id}/evaluations (202 + evaluation_id), GET /evaluations/{id}, GET /evaluations/{id}/stream (SSE con id de evento y reconexión por Last-Event-ID), GET /agent-runs/{id}.
- **Objetivo:** Ver a los agentes trabajar en vivo.
- **Entradas:** AGT-03; AGT-06
- **Entregable:** Router evaluations + sse.py.
- **Criterios de aceptación:**
  - [ ] 202 con evaluation_id
  - [ ] Eventos en orden y reconexión sin pérdida
  - [ ] Consolidado disponible al terminar
- **Riesgos:** Proxies que bufferizan SSE: probar en la red de la hackathon; fallback polling cada 1 s
- **Archivos/módulos:** `03_backend/domino/api/routers/evaluations.py`, `03_backend/domino/api/sse.py`
- **Contingencia:** Polling a GET /evaluations/{id} si SSE falla.

#### INT-01

**Integración M1: esqueleto E2E con agentes stub**

- **Responsable:** Vicho (colabora: Lucho, Camilo)
- **Hito:** M1 · Esqueleto E2E con stubs
- **Prioridad:** P0 · **Estimación:** 1 h · **Estado:** Backlog · **Plan:** H9,5–H10,5
- **Depende de:** API-03, FE-04, AGT-06, DATA-02 · **Desbloquea:** —
- **Descripción:** Sesión de integración de los 3 devs: merge a main, levantar todo con make dev y recorrer Evaluar → grafo en vivo → consolidado persistido.
- **Objetivo:** Detectar temprano problemas de contrato.
- **Entregable:** Tag v0.1-m1 en main.
- **Criterios de aceptación:**
  - [ ] Flujo completo con stubs en las 3 máquinas
  - [ ] Bugs de contrato registrados como tareas
- **Riesgos:** Integración tardía: es el hito que más protege el camino crítico

#### AGT-07

**Consolidación: deduplicar, contradicciones, prioridad y estado**

- **Responsable:** Vicho
- **Hito:** M2 · Evaluación inicial real
- **Prioridad:** P0 · **Estimación:** 2 h · **Estado:** Backlog · **Plan:** H10,5–H12,5
- **Depende de:** AGT-06 · **Desbloquea:** AGT-10, AGT-15, AGT-17, AGT-19, FE-07, API-06, INT-02, VIS-02
- **Descripción:** Unir hallazgos; deduplicar por (disciplina, parámetro, tipo); detectar contradicciones entre agentes; prioridad = severidad × impacto × confianza; estado por reglas (riesgo crítico, información insuficiente, requiere correcciones, listo para revisión); diff contra la evaluación anterior (nuevos, resueltos, agravados); resumen ejecutivo LLM que cita IDs de hallazgos.
- **Objetivo:** Una sola respuesta clara y priorizada para la oficina técnica.
- **Entradas:** AGT-06; ARCHITECTURE.md › Reglas de estado
- **Entregable:** 03_backend/domino/orchestrator/consolidate.py.
- **Criterios de aceptación:**
  - [ ] El estado lo calculan reglas documentadas, no el LLM
  - [ ] Diff con la evaluación anterior disponible
  - [ ] El resumen cita IDs de hallazgos existentes
- **Riesgos:** Resumen que inventa: validar que cada ID citado exista
- **Archivos/módulos:** `03_backend/domino/orchestrator/consolidate.py`

#### AGT-08

**Agente de Arquitectura**

- **Responsable:** Vicho
- **Hito:** M2 · Evaluación inicial real
- **Prioridad:** P0 · **Estimación:** 1,5 h · **Estado:** Backlog · **Plan:** H12,5–H14
- **Depende de:** AGT-06, AGT-05 · **Desbloquea:** INT-02
- **Descripción:** Compara versiones de la ficha (diff), ubica cambios por piso y recinto, recalcula superficies y mix de unidades, lista planos y láminas a actualizar y recomienda ajustes de distribución.
- **Objetivo:** Traducir el cambio a su consecuencia arquitectónica concreta.
- **Entradas:** ImpactPlan; ProjectSheet antes/después
- **Entregable:** 03_backend/domino/agents/architecture/.
- **Criterios de aceptación:**
  - [ ] Para +2 pisos lista superficies nuevas, unidades y láminas afectadas
  - [ ] Cada hallazgo trae evidencia (diff de versión)
- **Archivos/módulos:** `03_backend/domino/agents/architecture/`

#### API-05

**Seed y reset de la demo en un comando**

- **Responsable:** Vicho (colabora: Camilo)
- **Hito:** M2 · Evaluación inicial real
- **Prioridad:** P0 · **Estimación:** 0,5 h · **Estado:** Backlog · **Plan:** H14–H14,5
- **Depende de:** DATA-04, DATA-05, API-01 · **Desbloquea:** INT-02
- **Descripción:** make seed y POST /demo/reset: borra el estado, carga históricos, proyecto actual y normativa, y deja el proyecto listo para el paso 1.
- **Objetivo:** Repetir la demo idéntica cuantas veces haga falta.
- **Entradas:** DATA-04; DATA-05
- **Entregable:** 03_backend/domino/api/routers/demo.py + script.
- **Criterios de aceptación:**
  - [ ] Reset en menos de 10 s
  - [ ] Dos resets seguidos dejan el mismo estado
- **Archivos/módulos:** `03_backend/domino/api/routers/demo.py`

#### API-04

**Endpoints de cambios, alternativas, revisión humana y eventos**

- **Responsable:** Vicho (colabora: Lucho)
- **Hito:** M3 · Ciclo de modificación +2 pisos
- **Prioridad:** P0 · **Estimación:** 1,5 h · **Estado:** Backlog · **Plan:** H14,5–H16
- **Depende de:** API-03 · **Desbloquea:** FE-06, FE-08, INT-03
- **Descripción:** Recibir solicitud estructurada con objetivo comercial → ImpactPlan + nueva versión + reevaluación. Exponer alternativas, revisiones, timeline y POST /events/external para el aviso simulado. El tick programado se implementa en AGT-16 (P1).
- **Objetivo:** Cerrar el ciclo cambio → decisión → monitoreo.
- **Entradas:** AGT-10; AGT-11; AGT-13
- **Entregable:** Routers changes, alternatives, reviews, events.
- **Criterios de aceptación:**
  - [ ] Cambio devuelve ImpactPlan y versión candidata
  - [ ] Seleccionar alternativa abre revisión y conserva la última versión aprobada
  - [ ] Evento externo simulado con tramo y fechas aparece en el timeline
- **Archivos/módulos:** `03_backend/domino/api/routers/`

#### AGT-11

**Generador de alternativas y comparación de escenarios**

- **Responsable:** Vicho (colabora: Camilo)
- **Hito:** M3 · Ciclo de modificación +2 pisos
- **Prioridad:** P0 · **Estimación:** 2,5 h · **Estado:** Backlog · **Plan:** H16,75–H19,25 · **cadena crítica**
- **Depende de:** AGT-10, COST-01, NORM-02 · **Desbloquea:** FE-08, INT-03
- **Descripción:** Evaluar cuatro plantillas de ChangeSet del caso canónico A–D. Separar incumple, pendiente de evidencia y apta para revisión con fuentes. Filtrar superficie, plazo, margen y restricciones verificadas; ordenar admisibles por margen descendente y plazo ascendente.
- **Objetivo:** Pasar de detectar problemas a proponer decisiones.
- **Entradas:** COST-01; NORM-02; AGT-10
- **Entregable:** 03_backend/domino/orchestrator/alternatives.py.
- **Criterios de aceptación:**
  - [ ] A se descarta por altura, C por superficie y D por plazo; B queda pendiente
  - [ ] La comparación de escenarios se calcula desde entradas; la selección no aprueba ni sustituye la versión validada
  - [ ] Sin alternativa admisible, devolver restricciones y consultas pendientes
- **Riesgos:** Alternativas absurdas del LLM: restringir a operadores válidos del DDG
- **Archivos/módulos:** `03_backend/domino/orchestrator/alternatives.py`
- **Contingencia:** Usar las cuatro plantillas de mock_data.json y calcular sus resultados en el flujo normal.

#### AGT-13

**Monitor de eventos y reevaluación**

- **Responsable:** Vicho
- **Hito:** M4 · Feature freeze
- **Prioridad:** P0 · **Estimación:** 1,5 h · **Estado:** Backlog · **Plan:** H19,25–H20,75
- **Depende de:** AGT-10, DATA-02 · **Desbloquea:** AGT-16, EXT-01, NORM-03, FE-09, INT-05
- **Descripción:** Procesar el aviso vial simulado con tramo y fechas. Exigir coincidencia de tramo y solapamiento entre cierre y entregas; si falta ubicación, abrir consulta sin modificar estimación. Activar Costos y Plazos para comparar espera y acopio. Ante un aviso corregido sin cruce, retirar la alerta y recuperar el cálculo base. Registrar fuente, versión y motivo.
- **Objetivo:** Evaluación continua y proactiva, no una auditoría estática.
- **Entradas:** AGT-10; DATA-02
- **Entregable:** 03_backend/domino/monitor/.
- **Criterios de aceptación:**
  - [ ] Cierre semanas 3–4 sobre entregas 3–4 → reevaluación acotada
  - [ ] Cierre semanas 7–8 o tramo distinto → sin impacto; conserva trazas
  - [ ] Un aviso sin tramo verificable abre consulta y no altera el costo
- **Archivos/módulos:** `03_backend/domino/monitor/`

#### INT-03

**Integración M3: ciclo completo +2 pisos**

- **Responsable:** Vicho (colabora: Lucho, Camilo)
- **Hito:** M3 · Ciclo de modificación +2 pisos
- **Prioridad:** P0 · **Estimación:** 1 h · **Estado:** Backlog · **Plan:** H20,75–H21,75 · **cadena crítica**
- **Depende de:** AGT-11, FE-06, FE-08, API-04, INT-02 · **Desbloquea:** INT-04, DEMO-01
- **Descripción:** Probar que +2 pisos excede altura y A–D calculan sus límites; B queda pendiente. Verificar que seleccionar B conserva la versión aprobada.
- **Objetivo:** El corazón de la demo funcionando.
- **Entregable:** Tag v0.3-m3 + respuestas grabadas en la caché de replay.
- **Criterios de aceptación:**
  - [ ] Paso 3 de la demo pasa con A–D, revisión y fuentes

#### INT-04

**Prueba E2E automatizada y replay offline verificado**

- **Responsable:** Vicho (colabora: Lucho)
- **Hito:** M4 · Feature freeze
- **Prioridad:** P0 · **Estimación:** 1,5 h · **Estado:** Backlog · **Plan:** H21,75–H23,25 · **cadena crítica**
- **Depende de:** INT-03, AGT-02, FE-09 · **Desbloquea:** INT-05
- **Descripción:** E2E local y replay offline: reset → ingesta → Match → +2 pisos → A–D → aviso relevante/no relevante → margen con 300/350/400 UF → revisión humana.
- **Objetivo:** Saber en 1 minuto si la demo está sana.
- **Entregable:** make e2e.
- **Criterios de aceptación:**
  - [ ] make e2e pasa con red y replay sin red
  - [ ] Verifica 17.850 UF de costo máximo, 50 UF de holgura, fechas sin cruce y versión aprobada intacta
- **Archivos/módulos:** `tests/e2e/`

#### INT-05

**Feature freeze y bug bash**

- **Responsable:** Vicho (colabora: Lucho, Camilo, Javi)
- **Hito:** M4 · Feature freeze
- **Prioridad:** P0 · **Estimación:** 1 h · **Estado:** Backlog · **Plan:** H23,25–H24,25 · **cadena crítica**
- **Depende de:** INT-04, AGT-13, FE-09 · **Desbloquea:** DEMO-03, DEMO-02
- **Descripción:** Desde aquí solo se corrigen bugs. Los 4 recorren la demo buscando fallas; cada bug con dueño y prioridad.
- **Objetivo:** Estabilidad sobre novedades.
- **Entregable:** Tag v1.0-demo.
- **Criterios de aceptación:**
  - [ ] 0 bugs P0 abiertos

#### DEMO-03

**Ensayo técnico en la máquina de presentación (con y sin red)**

- **Responsable:** Vicho (colabora: Lucho, Camilo, Javi)
- **Hito:** M5 · Demo ensayada y respaldada
- **Prioridad:** P0 · **Estimación:** 1 h · **Estado:** Backlog · **Plan:** H24,25–H25,25 · **cadena crítica**
- **Depende de:** INT-05 · **Desbloquea:** DEMO-04, PITCH-05
- **Descripción:** Correr la demo completa 2 veces en el computador y la resolución del evento: con red y con DEMO_REPLAY=1. Ajustar zoom, fuentes y tiempos.
- **Objetivo:** Cero sorpresas el día del pitch.
- **Entradas:** DEMO_SCRIPT.md
- **Entregable:** Checklist final de demo marcado.
- **Criterios de aceptación:**
  - [ ] 2 corridas seguidas sin intervención
  - [ ] Duración dentro del bloque de demo del pitch
- **Archivos/módulos:** `02_planificacion/DEMO_SCRIPT.md`

#### VIS-04

**Visor BIM/IFC con elementos afectados por el cambio**

- **Responsable:** Vicho
- **Hito:** VIS · Visión de producto
- **Prioridad:** P3 · **Estimación:** 10 h · **Estado:** Backlog · **Plan:** fuera del plan
- **Depende de:** FE-07 · **Desbloquea:** —
- **Descripción:** Cargar un IFC, extraer cantidades y resaltar en 3D los elementos afectados por la cadena causal.
- **Objetivo:** Integración con flujos BIM.
- **Entregable:** Visión en el pitch.
- **Criterios de aceptación:**
  - [ ] Mencionado en la diapositiva de visión

### Javi

**Investigación, negocio y pitch.** Normativa real de la comuna demo, rangos para datos, entrevistas, evidencia, competencia, modelo de negocio, pitch y narrativa de demo.

**Módulos:** Fuentes públicas, Negocio y pitch

| Tarea | Prioridad | Hito | Horas | Plan |
|---|---|---|---|---|
| [RES-04](#res-04) · Guion de entrevistas y lista de contactos | P0 | M0 | 0,75 | H0–H0,75 |
| [RES-03](#res-03) · Rangos realistas para el dataset histórico | P0 | M0 | 1,5 | H0,75–H2,25 |
| [RES-01](#res-01) · Comuna demo: verificar parámetros reales de una zona del PRC | P0 | M0 | 0,75 | H2,25–H3 |
| [DATA-05](#data-05) · Proyecto actual de la demo con antecedentes y fallas plantadas | P0 | M2 | 2 | H3–H5 |
| [NORM-01](#norm-01) · Base normativa de la comuna demo y OGUC | P0 | M2 | 1 | H5–H6 |
| [RES-11](#res-11) · Usuario, comprador y personas de la oficina técnica | P0 | M2 | 1 | H6–H7 |
| [RES-07](#res-07) · Verificar evidencia chilena (E1–E9) y redacción segura | P0 | M2 | 0,75 | H7–H7,75 |
| [RES-05](#res-05) · Entrevistas a profesionales (3–5) | P0 | M2 | 3 | H7,75–H10,75 |
| [RES-08](#res-08) · Matriz competitiva verificada y referente internacional | P0 | M2 | 0,75 | H10,75–H11,5 |
| [PITCH-01](#pitch-01) · Storyline y estructura del pitch | P0 | M3 | 1 | H11,5–H12,5 |
| [RES-06](#res-06) · Síntesis de entrevistas y estado de hipótesis | P0 | M3 | 1 | H12,5–H13,5 |
| [PITCH-03](#pitch-03) · Guiones de 60 segundos, 3 minutos y 5 minutos | P0 | M4 | 1 | H13,5–H14,5 |
| [PITCH-04](#pitch-04) · Preguntas difíciles del jurado y respuestas | P0 | M4 | 1 | H14,5–H15,5 |
| [PITCH-02](#pitch-02) · Deck v1 con capturas reales del producto | P0 | M4 | 2 | H20,25–H22,25 |
| [DEMO-01](#demo-01) · Narrativa y guion de clicks de la demo | P0 | M4 | 1 | H22,25–H23,25 |
| [DEMO-02](#demo-02) · Grabar video de respaldo de la demo | P0 | M5 | 0,75 | H24,25–H25 |
| [PITCH-05](#pitch-05) · Ensayos cronometrados (×3) con feedback | P0 | M6 | 1,5 | H25,25–H26,75 |
| [PITCH-06](#pitch-06) · Entrega final: deck, video, repositorio y README | P0 | M6 | 0,5 | H26,75–H27,25 |
| [RES-02](#res-02) · Validar el grafo de dependencias con un profesional | P1 | M3 | 0,75 | fuera del plan |
| [RES-09](#res-09) · Mercado: TAM, SAM y SOM con método explícito | P1 | M3 | 1,5 | fuera del plan |
| [RES-10](#res-10) · Modelo de negocio, precios y ROI para el cliente | P1 | M3 | 1,5 | fuera del plan |

#### RES-04

**Guion de entrevistas y lista de contactos**

- **Responsable:** Javi
- **Hito:** M0 · Contratos congelados
- **Prioridad:** P0 · **Estimación:** 0,75 h · **Estado:** Listo · **Plan:** H0–H0,75
- **Depende de:** — · **Desbloquea:** RES-05, RES-11
- **Descripción:** Adaptar el guion de RESEARCH_PLAN.md a entrevistas de 15 minutos; lista de 8–10 contactos: mentores, jurado técnico, profesionales de oficina técnica, conocidos en constructoras e inmobiliarias.
- **Objetivo:** Validar el problema desde la primera hora.
- **Entradas:** 02_planificacion/RESEARCH_PLAN.md
- **Entregable:** research/entrevistas/guion.md + lista de contactos.
- **Criterios de aceptación:**
  - [ ] Guion de ≤12 preguntas
  - [ ] ≥8 contactos con canal y horario
- **Archivos/módulos:** `research/entrevistas/`

#### RES-03

**Rangos realistas para el dataset histórico**

- **Responsable:** Javi (colabora: Camilo)
- **Hito:** M0 · Contratos congelados
- **Prioridad:** P0 · **Estimación:** 1,5 h · **Estado:** Backlog · **Plan:** H0,75–H2,25
- **Depende de:** CORE-01 · **Desbloquea:** DATA-04, DATA-05
- **Descripción:** UF/m² por tipología, duración típica por piso, desviaciones de costo y plazo, partidas principales y su peso, problemas típicos. Cada valor marcado verificado, estimación o hipótesis, con fuente.
- **Objetivo:** Que los datos sintéticos sean creíbles para un profesional.
- **Entradas:** 02_planificacion/data/competitors.json › market; entrevistas
- **Entregable:** research/datos/rangos_historicos.md.
- **Criterios de aceptación:**
  - [ ] ≥10 rangos con fuente o etiqueta de hipótesis
- **Riesgos:** Sin fuente pública: preguntar a mentores y marcar como estimación
- **Archivos/módulos:** `research/datos/`

#### RES-01

**Comuna demo: verificar parámetros reales de una zona del PRC**

- **Responsable:** Javi (colabora: Camilo)
- **Hito:** M0 · Contratos congelados
- **Prioridad:** P0 · **Estimación:** 0,75 h · **Estado:** Backlog · **Plan:** H2,25–H3
- **Depende de:** CORE-01 · **Desbloquea:** DATA-05, NORM-01
- **Descripción:** Usar el art. 4.3.11, cuadro 16, p. 49 del PRC de Providencia enlazado en sources.json. Registrar la referencia de 5 pisos y 16 m y el supuesto EA5 del predio ficticio. Para un predio real, verificar normativa aplicable, plano oficial y CIP antes de cotizar.
- **Objetivo:** Desbloquear la base normativa (NORM-01) y el proyecto demo (DATA-05).
- **Entradas:** 02_planificacion/data/sources.json
- **Entregable:** research/normativa/comuna_demo.md con tabla de parámetros verificados.
- **Criterios de aceptación:**
  - [ ] Altura y pisos con artículo, cuadro, página, URL y fecha
  - [ ] EA5 del predio ficticio rotulada como supuesto
  - [ ] Ocupación, distanciamiento y constructibilidad de B quedan pendientes de comprobación
- **Riesgos:** Ordenanza ambigua o desactualizada: elegir otra zona o comuna en 30 min, no más
- **Archivos/módulos:** `research/normativa/`
- **Contingencia:** Si no se verifica a tiempo: usar parámetros sintéticos marcados verified=false y decirlo en la demo.

#### DATA-05

**Proyecto actual de la demo con antecedentes y fallas plantadas**

- **Responsable:** Javi (colabora: Camilo)
- **Hito:** M2 · Evaluación inicial real
- **Prioridad:** P0 · **Estimación:** 2 h · **Estado:** Backlog · **Plan:** H3–H5
- **Depende de:** CORE-03, RES-01, RES-03 · **Desbloquea:** DATA-06, API-05
- **Descripción:** Preparar expediente ficticio de Providencia EA5: 4 × 400 m², 3 m por piso, solicitud de 800 m² construidos, planos, EETT, presupuesto, entregas por tramo y CIP de ejemplo. Plantar una partida omitida, una contradicción y un detalle sanitario ausente. Incluir alternativas y aviso simulado desde el contrato compartido.
- **Objetivo:** Un caso que muestre las tres propuestas en una sola historia.
- **Entradas:** RES-01; RES-03; 02_planificacion/data/demo.json; 02_planificacion/contracts/mock_data.json
- **Entregable:** 05_datos/current/ + README de fallas plantadas (uso interno).
- **Criterios de aceptación:**
  - [ ] Expediente y caso de prueba reproducibles; 4 pisos, 1.600 m² y 12 m de diseño base
  - [ ] Tres fallas plantadas con referencia de origen
  - [ ] Fecha, revisión, locator y origen disponibles para los datos de la demo
- **Riesgos:** Que el jurado lo vea como guionado: ver D-009 y la regla de no hardcodear resultados
- **Archivos/módulos:** `05_datos/current/`

#### NORM-01

**Base normativa de la comuna demo y OGUC**

- **Responsable:** Javi (colabora: Camilo)
- **Hito:** M2 · Evaluación inicial real
- **Prioridad:** P0 · **Estimación:** 1 h · **Estado:** Backlog · **Plan:** H5–H6
- **Depende de:** RES-01, CORE-03 · **Desbloquea:** NORM-02
- **Descripción:** Empaquetar los dos parámetros base EA5 con cita y vigencia de referencia. Mantener separado el CIP simulado y cualquier condición predial que no esté acreditada.
- **Objetivo:** Normativa con respaldo, nunca inventada.
- **Entradas:** RES-01; 02_planificacion/data/sources.json
- **Entregable:** 05_datos/regulatory/<comuna>.json + seed.
- **Criterios de aceptación:**
  - [ ] Cada regla con URL y artículo
  - [ ] Reglas no verificadas marcadas verified=false y mostradas así
- **Riesgos:** PRC con modificaciones o seccionales: registrar vigencia
- **Archivos/módulos:** `05_datos/regulatory/`

#### RES-11

**Usuario, comprador y personas de la oficina técnica**

- **Responsable:** Javi
- **Hito:** M2 · Evaluación inicial real
- **Prioridad:** P0 · **Estimación:** 1 h · **Estado:** Backlog · **Plan:** H6–H7
- **Depende de:** RES-04 · **Desbloquea:** PITCH-01
- **Descripción:** Definir 2–3 personas (jefe de oficina técnica, profesional de estudio de propuestas, gerente técnico o de desarrollo), quién usa y quién compra, y qué haría el usuario al día siguiente con la herramienta (pide el track).
- **Objetivo:** Responder la indicación del track: etapa concreta y quién la usa al día siguiente.
- **Entradas:** Transcripción de la mentoría; RES-05
- **Entregable:** research/personas.md.
- **Criterios de aceptación:**
  - [ ] Usuario y comprador diferenciados
  - [ ] Un día de trabajo antes y después descrito
- **Archivos/módulos:** `research/personas.md`

#### RES-07

**Verificar evidencia chilena (E1–E9) y redacción segura**

- **Responsable:** Javi
- **Hito:** M2 · Evaluación inicial real
- **Prioridad:** P0 · **Estimación:** 0,75 h · **Estado:** Backlog · **Plan:** H7–H7,75
- **Depende de:** CORE-01 · **Desbloquea:** PITCH-01
- **Descripción:** Partir de 02_planificacion/data/evidence.json (verificación previa: E1–E5 y E7 verificadas, E8 parcial, E6 sin fuente; E9 es material descriptivo de GPR). Revisar cada cita en la fuente original, ajustar la redacción segura y retirar del pitch lo no verificado. No atribuir todos los sobrecostos a cambios de diseño ni presentar pérdidas del sector como ahorro del producto.
- **Objetivo:** Cifras defendibles ante el jurado.
- **Entradas:** 02_planificacion/data/evidence.json
- **Entregable:** evidence.json actualizado + diapositiva de evidencia.
- **Criterios de aceptación:**
  - [ ] Cada cifra del pitch con fuente, año y página
  - [ ] Ninguna pérdida documentada presentada como ahorro nuestro
- **Archivos/módulos:** `02_planificacion/data/evidence.json`

#### RES-05

**Entrevistas a profesionales (3–5)**

- **Responsable:** Javi
- **Hito:** M2 · Evaluación inicial real
- **Prioridad:** P0 · **Estimación:** 3 h · **Estado:** Backlog · **Plan:** H7,75–H10,75
- **Depende de:** RES-04 · **Desbloquea:** RES-06, RES-02
- **Descripción:** Mentores, jurado técnico disponible y profesionales de oficina técnica (presencial o llamada). Registrar cada una en Investigación › Entrevistas de este centro de operaciones.
- **Objetivo:** Evidencia primaria del dolor, del usuario y de la disposición a pagar.
- **Entradas:** RES-04
- **Entregable:** ≥3 entrevistas registradas con citas textuales.
- **Criterios de aceptación:**
  - [ ] ≥3 entrevistas con rol, empresa (o tipo) y hallazgos
  - [ ] ≥2 citas utilizables en el pitch con permiso
- **Riesgos:** Poca disponibilidad: priorizar mentores presentes en la hackathon
- **Archivos/módulos:** `research/entrevistas/`

#### RES-08

**Matriz competitiva verificada y referente internacional**

- **Responsable:** Javi
- **Hito:** M2 · Evaluación inicial real
- **Prioridad:** P0 · **Estimación:** 0,75 h · **Estado:** Backlog · **Plan:** H10,75–H11,5
- **Depende de:** CORE-01 · **Desbloquea:** RES-09, PITCH-04
- **Descripción:** Partir de 02_planificacion/data/competitors.json (18 productos y datos de mercado con fuente). Revisar las 5 amenazas principales (Trunk Tools, Procore, Autodesk, Bluebeam/Firmus, OneEstimate), confirmar diferenciación y preparar la diapositiva de competencia con REVI como aliado y Trunk Tools/Archistar como referentes.
- **Objetivo:** Responder '¿esto ya existe?' con seguridad.
- **Entradas:** 02_planificacion/data/competitors.json
- **Entregable:** COMPETITIVE_ANALYSIS.md revisado + diapositiva de competencia.
- **Criterios de aceptación:**
  - [ ] ≥10 competidores con funcionalidades verificadas
  - [ ] Referente elegido con fuente
- **Archivos/módulos:** `02_planificacion/COMPETITIVE_ANALYSIS.md`

#### PITCH-01

**Storyline y estructura del pitch**

- **Responsable:** Javi
- **Hito:** M3 · Ciclo de modificación +2 pisos
- **Prioridad:** P0 · **Estimación:** 1 h · **Estado:** Backlog · **Plan:** H11,5–H12,5
- **Depende de:** RES-07, RES-11 · **Desbloquea:** PITCH-02, PITCH-03, PITCH-04, DEMO-01
- **Descripción:** Unificar historia del PDF: objetivo de 800 m², rechazo por altura, consulta sanitaria, cierre vial y frontera de 50 UF; evidencia chilena e hipótesis de piloto.
- **Objetivo:** Una historia, no una lista de features.
- **Entradas:** 02_planificacion/PITCH.md
- **Entregable:** Storyline aprobado por el equipo.
- **Criterios de aceptación:**
  - [ ] Cada sección con mensaje clave de 1 frase
  - [ ] Responde las 3 indicaciones del track
- **Archivos/módulos:** `02_planificacion/data/pitch.json`

#### RES-06

**Síntesis de entrevistas y estado de hipótesis**

- **Responsable:** Javi
- **Hito:** M3 · Ciclo de modificación +2 pisos
- **Prioridad:** P0 · **Estimación:** 1 h · **Estado:** Backlog · **Plan:** H12,5–H13,5
- **Depende de:** RES-05 · **Desbloquea:** RES-10
- **Descripción:** Actualizar el estado de H1–H9 (validada, refutada, en validación) con evidencia; métricas: tiempo de evaluación, frecuencia de cambios, profesionales involucrados.
- **Objetivo:** Pitch basado en evidencia, no en supuestos.
- **Entradas:** RES-05
- **Entregable:** Hipótesis actualizadas + research/entrevistas/sintesis.md.
- **Criterios de aceptación:**
  - [ ] Cada hipótesis con estado y evidencia
- **Archivos/módulos:** `research/entrevistas/sintesis.md`

#### PITCH-03

**Guiones de 60 segundos, 3 minutos y 5 minutos**

- **Responsable:** Javi
- **Hito:** M4 · Feature freeze
- **Prioridad:** P0 · **Estimación:** 1 h · **Estado:** Backlog · **Plan:** H13,5–H14,5
- **Depende de:** PITCH-01 · **Desbloquea:** PITCH-05
- **Descripción:** Adaptar los guiones base de PITCH.md al storyline final y cronometrarlos.
- **Objetivo:** Estar listos para cualquier formato.
- **Entradas:** 02_planificacion/PITCH.md
- **Entregable:** Guiones en pitch.json.
- **Criterios de aceptación:**
  - [ ] Cada guion dentro de ±10% de su duración
- **Archivos/módulos:** `02_planificacion/data/pitch.json`

#### PITCH-04

**Preguntas difíciles del jurado y respuestas**

- **Responsable:** Javi (colabora: Lucho, Camilo, Vicho)
- **Hito:** M4 · Feature freeze
- **Prioridad:** P0 · **Estimación:** 1 h · **Estado:** Backlog · **Plan:** H14,5–H15,5
- **Depende de:** RES-08, PITCH-01 · **Desbloquea:** —
- **Descripción:** Completar el banco de PITCH.md; cada dev responde las técnicas de su módulo en ≤30 segundos.
- **Objetivo:** No improvisar respuestas críticas.
- **Entradas:** 02_planificacion/PITCH.md
- **Entregable:** Banco de preguntas con responsable.
- **Criterios de aceptación:**
  - [ ] ≥15 preguntas con respuesta y responsable
- **Archivos/módulos:** `02_planificacion/data/pitch.json`

#### PITCH-02

**Deck v1 con capturas reales del producto**

- **Responsable:** Javi (colabora: Vicho)
- **Hito:** M4 · Feature freeze
- **Prioridad:** P0 · **Estimación:** 2 h · **Estado:** Backlog · **Plan:** H20,25–H22,25
- **Depende de:** PITCH-01, INT-02 · **Desbloquea:** PITCH-05
- **Descripción:** 10–12 diapositivas siguiendo el storyline, con capturas de la evaluación real (no mockups).
- **Objetivo:** Soporte visual del pitch.
- **Entradas:** PITCH-01; INT-02
- **Entregable:** pitch/deck.
- **Criterios de aceptación:**
  - [ ] ≤12 diapositivas
  - [ ] Cada cifra con fuente en nota al pie
- **Archivos/módulos:** `pitch/`

#### DEMO-01

**Narrativa y guion de clicks de la demo**

- **Responsable:** Javi (colabora: Vicho)
- **Hito:** M4 · Feature freeze
- **Prioridad:** P0 · **Estimación:** 1 h · **Estado:** Backlog · **Plan:** H22,25–H23,25
- **Depende de:** PITCH-01, INT-03 · **Desbloquea:** DEMO-02
- **Descripción:** Ensayar recorrido de 90 s y corte de 60 s, manteniendo explicables la altura, el cierre y la frontera de margen. Coordinar clics con Lucho y usar datos precargados si falla la ingesta en vivo.
- **Objetivo:** Demo como historia del jefe de oficina técnica.
- **Entradas:** 02_planificacion/DEMO_SCRIPT.md
- **Entregable:** Guion de demo final.
- **Criterios de aceptación:**
  - [ ] Demo cabe en el bloque asignado del pitch
- **Archivos/módulos:** `02_planificacion/data/demo.json`

#### DEMO-02

**Grabar video de respaldo de la demo**

- **Responsable:** Javi (colabora: Vicho)
- **Hito:** M5 · Demo ensayada y respaldada
- **Prioridad:** P0 · **Estimación:** 0,75 h · **Estado:** Backlog · **Plan:** H24,25–H25
- **Depende de:** INT-05, DEMO-01 · **Desbloquea:** DEMO-04
- **Descripción:** Grabar la demo completa con voz siguiendo el guion; exportar MP4 y guardarlo offline.
- **Objetivo:** Plan B si falla el vivo.
- **Entradas:** DEMO-01
- **Entregable:** pitch/backup/demo.mp4.
- **Criterios de aceptación:**
  - [ ] Video ≤ duración del bloque de demo
  - [ ] Disponible sin internet
- **Archivos/módulos:** `pitch/backup/`

#### PITCH-05

**Ensayos cronometrados (×3) con feedback**

- **Responsable:** Javi (colabora: Lucho, Camilo, Vicho)
- **Hito:** M6 · Pitch final
- **Prioridad:** P0 · **Estimación:** 1,5 h · **Estado:** Backlog · **Plan:** H25,25–H26,75 · **cadena crítica**
- **Depende de:** PITCH-02, PITCH-03, DEMO-03 · **Desbloquea:** PITCH-06
- **Descripción:** Tres ensayos completos con demo en vivo, cronómetro y una ronda de preguntas del banco.
- **Objetivo:** Pitch fluido y dentro del tiempo.
- **Entregable:** Notas de mejora aplicadas.
- **Criterios de aceptación:**
  - [ ] Último ensayo dentro del tiempo
  - [ ] Transiciones demo ↔ deck sin silencios

#### PITCH-06

**Entrega final: deck, video, repositorio y README**

- **Responsable:** Javi (colabora: Lucho, Camilo, Vicho)
- **Hito:** M6 · Pitch final
- **Prioridad:** P0 · **Estimación:** 0,5 h · **Estado:** Backlog · **Plan:** H26,75–H27,25 · **cadena crítica**
- **Depende de:** PITCH-05, DEMO-04 · **Desbloquea:** —
- **Descripción:** Subir los entregables que pida la organización; revisar que el README explique cómo correr la demo.
- **Objetivo:** Cumplir requisitos de entrega.
- **Entregable:** Entregables enviados.
- **Criterios de aceptación:**
  - [ ] Confirmación de recepción
- **Riesgos:** Formato de entrega desconocido: preguntar a la organización temprano

#### RES-02

**Validar el grafo de dependencias con un profesional**

- **Responsable:** Javi (colabora: Lucho)
- **Hito:** M3 · Ciclo de modificación +2 pisos
- **Prioridad:** P1 · **Estimación:** 0,75 h · **Estado:** Backlog · **Plan:** fuera del plan
- **Depende de:** AGT-04, RES-05 · **Desbloquea:** —
- **Descripción:** Mostrar la cadena causal de +2 pisos a un profesional (mentor o entrevistado) y registrar correcciones.
- **Objetivo:** Credibilidad técnica del efecto dominó.
- **Entradas:** AGT-04
- **Entregable:** Lista de correcciones al DDG.
- **Criterios de aceptación:**
  - [ ] ≥1 profesional revisó la cadena causal
- **Archivos/módulos:** `research/entrevistas/`

#### RES-09

**Mercado: TAM, SAM y SOM con método explícito**

- **Responsable:** Javi
- **Hito:** M3 · Ciclo de modificación +2 pisos
- **Prioridad:** P1 · **Estimación:** 1,5 h · **Estado:** Backlog · **Plan:** fuera del plan
- **Depende de:** RES-08 · **Desbloquea:** RES-10
- **Descripción:** Estimación bottom-up (constructoras con oficina técnica × precio anual) con datos verificados de competitors.json › market y supuestos rotulados. Nunca mezclar cifras verificadas con hipótesis sin marcarlas.
- **Objetivo:** Tamaño de oportunidad defendible.
- **Entradas:** 02_planificacion/data/competitors.json
- **Entregable:** Diapositiva de mercado + cálculo en research/mercado.md.
- **Criterios de aceptación:**
  - [ ] Cada número marcado verificado, estimación o hipótesis
- **Archivos/módulos:** `research/mercado.md`

#### RES-10

**Modelo de negocio, precios y ROI para el cliente**

- **Responsable:** Javi
- **Hito:** M3 · Ciclo de modificación +2 pisos
- **Prioridad:** P1 · **Estimación:** 1,5 h · **Estado:** Backlog · **Plan:** fuera del plan
- **Depende de:** RES-06, RES-09 · **Desbloquea:** —
- **Descripción:** Suscripción por oficina técnica o por proyecto evaluado; piloto; ROI = horas de evaluación ahorradas × costo hora + oportunidades adicionales evaluadas. Separar pérdidas documentadas del sector de ahorros hipotéticos nuestros.
- **Objetivo:** Responder '¿cómo ganan plata?'.
- **Entradas:** RES-06; RES-09
- **Entregable:** Diapositiva de modelo de negocio.
- **Criterios de aceptación:**
  - [ ] Precio hipotético con comparables públicos
  - [ ] ROI con supuestos explícitos
- **Archivos/módulos:** `research/negocio.md`
