# Arquitectura técnica — GroundZero

Contratos exactos en `API_CONTRACTS.md`; tablas en `DATA_MODEL.md`; decisiones en `DECISIONS.md`. El centro de operaciones (vista *Arquitectura*) muestra el mismo diagrama, con dueños y avance por componente.

## Implementación disponible

- La interfaz de Providencia lee versiones desde la API, sigue evaluaciones por SSE y recupera el resultado por HTTP. La API opera sobre fixtures en memoria y calcula alternativas e impacto vial de forma determinista.
- El agente (`03_backend/domino/agent`) resume evaluaciones, interpreta solicitudes y avisos escritos, propone la alternativa y responde a un cierre vial. Las tareas simples van a Mistral y las complejas a OpenRouter, cada una con respaldo. El modelo pide herramientas que llaman a los agentes de dominio de `03_backend/data/`; el código valida la respuesta, la contrasta con las herramientas y rechaza cifras que no salgan de ellas. Las tareas complejas corren en segundo plano y se consultan en `/api/agent/jobs/{id}`. Ver el [README del agente](../03_backend/domino/agent/README.md).
- La app de cartera (`/#/proyectos`) usa el espacio de trabajo vivo (`/api/workspace`): el agente revisa los casos de cada obra (`revisar_caso`), lee los avisos que llegan a una bandeja simulada (`clasificar_aviso`) y publica su actividad por SSE. El costo y el plazo de Providencia los calcula Costos y plazos. Sin API, la interfaz usa su simulación local. Ver el contrato en [API_CONTRACTS.md](API_CONTRACTS.md).
- La capa `03_backend/data/` procesa archivos y conserva registros trazables, versiones y comparables en flujos locales. La API recibe XLSX y PDF digitales para alimentar la ficha base y mantiene las revisiones y correcciones en el estado de la demo.
- El servidor MCP de correo arma el resumen desde la API o el caso local. La herramienta de envío requiere confirmación. El despachador automático de D-015 está implementado y apagado por defecto (`MAIL_AUTO=0`).

El diseño de las secciones siguientes describe la arquitectura objetivo y sus integraciones previstas.

## 1. Principios

1. **Código para lo calculable, LLM para lo lingüístico.** Propagación de cambios, costos, plazos, reglas normativas y estado del proyecto son deterministas. El LLM extrae la ficha desde documentos, detecta inconsistencias en texto, explica hallazgos y propone alternativas dentro de operadores válidos (D-003).
2. **Un contrato para todos los agentes.** `Agent.run(AgentInput) -> AgentOutput`, con `watches` (parámetros que lo despiertan). Sumar un agente es un módulo más, no un cambio del orquestador.
3. **Todo hallazgo tiene evidencia y origen.** `data_origin ∈ {real, histórico, simulado, sintético}` y `evidence[]` con documento, página o regla citada.
4. **Nunca declarar cumplimiento sin antecedentes.** Una regla sin dato devuelve `no_verificable`, no `cumple`.
5. **Reproducible offline.** Cada llamada al LLM se puede grabar y reproducir (`DEMO_REPLAY=1`).
6. **Simple antes que distribuido.** Un proceso FastAPI, un Postgres, asyncio; sin colas ni microservicios.

## 2. Vista general

```mermaid
flowchart LR
  subgraph Fuentes
    CUR[Proyecto actual<br/>EETT, presupuesto, cronograma, CIP]
    HIST[Proyectos históricos<br/>sintéticos etiquetados]
    PUB[Normativa pública<br/>PRC Providencia, OGUC/BCN, MINVU]
  end
  subgraph Conocimiento[Ingesta y conocimiento · Camilo]
    ING[Ingesta PDF/Excel → ProjectSheet]
    KB[(PostgreSQL<br/>relacional + full-text + pgvector)]
  end
  subgraph Inteligencia[Inteligencia · Lucho]
    MATCH[Agente Match · Camilo]
    DDG[Motor de impacto DDG]
    ORCH[Orquestador]
    RT[Runtime LLM + trazas + replay]
  end
  subgraph Dominio[Agentes de dominio]
    ARQ[Arquitectura · Vicho]
    ING2[Técnico e Ingeniería · Camilo]
    COST[Costos y Plazos · Camilo]
    NORM[Normativo · Camilo]
  end
  subgraph Decision[Decisión]
    CONS[Consolidación y estado]
    ALT[Alternativas]
    MON[Monitor de eventos]
    HR[Validación humana]
  end
  subgraph UX[Experiencia · API Vicho, web Lucho]
    API[FastAPI REST + SSE]
    WEB[React: agentes en vivo, comparación, alternativas]
  end
  CUR --> ING
  HIST --> ING
  PUB --> KB
  ING --> KB
  KB --> MATCH --> ORCH
  ORCH --> ARQ & ING2 & COST & NORM
  ARQ & ING2 & COST & NORM --> CONS
  RT -.-> ARQ & ING2 & COST & NORM & MATCH & ING
  CONS --> ALT --> HR
  CONS --> MON
  MON -- evento relevante --> DDG --> ORCH
  CONS & ALT & MON --> API --> WEB
  WEB -- solicitud de cambio --> API --> MON
```

## 3. Arquitectura multiagente

| Agente | Tipo | Lee | Produce | Vigila (`watches`) |
|---|---|---|---|---|
| Match | Híbrido: puntaje determinista + explicación LLM | ProjectSheet, históricos, KB | MatchOutput con ranking, exclusiones, evidencia e histórico agregado | tipología, superficie, pisos, materialidad, comuna |
| Arquitectura | Reglas + LLM | ficha, diff de versiones | superficies, distribución, unidades, láminas afectadas | pisos, superficie, programa, unidades |
| Técnico e Ingeniería | Reglas + LLM | ficha, EETT, mecánica de suelos | compatibilidad entre especialidades, documentos técnicos faltantes, revisiones por especialista | pisos, estructura, suelo, instalaciones |
| Costos y Plazos | Determinista + explicación | partidas, históricos, ratios | delta UF con rango p10–p90, delta días, partidas omitidas, escenarios | cantidades, materialidad, pisos, superficie |
| Normativo | Motor de reglas con citas + LLM para redactar | ficha, reglas de zona, OGUC | cumple / no cumple / no verificable con artículo y página | altura, pisos, constructibilidad, ocupación, densidad, estacionamientos, uso |

**Evaluación temporal:** capacidad, no agente (D-007). Costos y Plazos calcula el plazo; cualquier hallazgo puede declarar `impact.schedule_days`.

**Orquestador** (código, no prompt libre):

1. Fija `ProjectVersion`, arma `AgentInput` y ejecuta Match cuando corresponde. Entrega sus resultados a los agentes y sus hallazgos al consolidado. Planifica evaluación completa inicial y selectiva en las siguientes.
2. Ejecuta en paralelo con `asyncio.gather`, timeout por agente (60 s), un reintento y degradación a `status=failed` sin tumbar la evaluación.
3. `consolidate(outputs)` → deduplica hallazgos por (`kind`, `target`), detecta contradicciones entre agentes (p. ej., Arquitectura declara 48 unidades y Costos usa 36), prioriza por severidad × impacto, fija el estado con reglas.
4. Evalúa A–D con los límites compartidos. Separa opciones que incumplen, pendientes de evidencia y aptas para revisión. Ordena las admisibles por margen y plazo. Conserva la última versión aprobada hasta la decisión humana.

### Reglas de estado (deterministas)

| Condición (en orden) | Estado |
|---|---|
| Algún hallazgo `severity=critical` verificado | Riesgo crítico detectado |
| Falta un antecedente obligatorio (p. ej., mecánica de suelos, CIP) | Información insuficiente |
| Hay inconsistencias o incumplimientos corregibles | Requiere correcciones |
| Se eligió una alternativa o hay contradicción entre agentes | Pendiente de validación humana |
| Sin hallazgos bloqueantes | Listo para revisión profesional |

## 4. Efecto dominó: grafo de dependencias de diseño (DDG)

Archivo `03_backend/domino/impact/ddg.yaml`, cargado con NetworkX. Nodos = parámetros de la ficha y magnitudes derivadas; aristas = "si cambia A, revisar B", con la regla de cálculo y el agente responsable.

```yaml
# extracto ilustrativo (AGT-04 define el grafo completo; RES-02 lo valida con un profesional)
nodes:
  pisos:            { kind: param }
  altura_m:         { kind: derived, formula: "pisos * altura_entrepiso_m" }
  superficie_m2:    { kind: derived, formula: "superficie_planta_m2 * pisos" }
  unidades:         { kind: derived, formula: "superficie_util_m2 / sup_media_unidad_m2" }
  constructibilidad:{ kind: derived, formula: "superficie_m2 / terreno_m2" }
  densidad_hab_ha:  { kind: derived, formula: "unidades * hab_por_vivienda / (terreno_m2 / 10000)" }
  estacionamientos: { kind: derived, rule: "zona.estacionamientos" }
  carga_estructural:{ kind: qualitative }
  costo_uf:         { kind: derived, agent: cost_schedule }
  plazo_dias:       { kind: derived, agent: cost_schedule }
edges:
  - [pisos, altura_m]
  - [pisos, superficie_m2]
  - [superficie_m2, unidades]
  - [superficie_m2, constructibilidad]
  - [unidades, densidad_hab_ha]
  - [unidades, estacionamientos]
  - [pisos, carga_estructural]
  - [superficie_m2, costo_uf]
  - [carga_estructural, costo_uf]
  - [costo_uf, plazo_dias]
watches:
  regulatory:   [altura_m, pisos, constructibilidad, densidad_hab_ha, estacionamientos]
  engineering:  [carga_estructural]
  architecture: [superficie_m2, unidades]
  cost_schedule:[superficie_m2, carga_estructural, costo_uf]
```

`propagate(changeset)` recorre el grafo desde los parámetros cambiados, recalcula derivados y devuelve un `ImpactPlan`: nodos afectados con valor antes/después, la cadena causal (`pisos → altura_m → regulatory`) y los agentes a activar con su motivo. Un cambio de terminaciones no toca `altura_m` → el Normativo no corre (prueba T4).

## 5. Secuencia: cambio del mandante (+2 pisos)

```mermaid
sequenceDiagram
  actor U as Jefe de OT
  participant W as Web (Lucho)
  participant A as API (Vicho)
  participant MON as Monitor (Vicho)
  participant DDG as Motor de impacto (Lucho)
  participant O as Orquestador (Lucho)
  participant AG as Agentes (Camilo/Vicho)
  participant DB as Postgres (Camilo)
  U->>W: "El mandante pide +2 pisos"
  W->>A: POST /projects/{id}/change-requests {pisos: +2}
  A->>DB: nueva project_version (v2) + event change_requested
  A->>MON: publish(event)
  A-->>W: 202 {evaluation_id}
  W->>A: GET /evaluations/{id}/stream (SSE)
  MON->>DDG: diff(v1, v2) → propagate()
  DDG-->>MON: ImpactPlan (cadena causal, agentes + motivo)
  MON->>O: reevaluate(v2, ImpactPlan, contexto histórico)
  par Activación selectiva
    O->>AG: Normativo (altura, constructibilidad, densidad)
    O->>AG: Ingeniería (carga estructural)
    O->>AG: Costos y Plazos (superficie, estructura)
    O->>AG: Arquitectura (unidades, láminas)
  end
  AG-->>O: AgentOutput[] (hallazgos + evidencia)
  O-->>A: progreso por agente (SSE agent_started/agent_finished)
  O->>O: consolidate() + estado por reglas + comparar con v1
  O->>AG: alternativas (p. ej., +1 piso; +2 pisos con menor superficie por planta)
  O->>DB: evaluation v2, findings, alternatives, agent_runs
  A-->>W: SSE evaluation_finished
  U->>W: elige alternativa → POST /alternatives/{id}/select
  W->>A: estado "pendiente de validación humana"
```

## 6. Flujo de datos

```mermaid
flowchart TD
  F[PDF / Excel / JSON] -->|sha256, doc_key, version_no| D[(documents)]
  D -->|pdfplumber / pandas| T[texto + tablas]
  T -->|LLM structured output + validación Pydantic| S[ProjectSheet]
  S -->|project_versions.sheet JSONB| V[(project_versions)]
  T -->|chunks + tsvector spanish, embedding en P1| K[(knowledge_chunks)]
  V --> M[Match: atributos + full-text, RRF]
  K --> M
  M --> X[(matches)]
  V --> AG[Agentes]
  R[(regulatory_rules con cita)] --> AG
  AG --> FN[(findings + evidence)]
  AG --> RUN[(agent_runs: input, output, modelo, tokens, ms)]
  FN --> EV[(evaluations: estado, resumen)]
  EV --> ALT[(alternatives)] --> HR[(human_reviews)]
```

## 7. Ciclo de vida y máquina de estados del proyecto

```mermaid
stateDiagram-v2
  [*] --> borrador
  borrador --> ingestado: documentos procesados
  ingestado --> evaluando: evaluación solicitada
  evaluando --> riesgo_critico: hallazgo crítico
  evaluando --> info_insuficiente: falta antecedente obligatorio
  evaluando --> requiere_correcciones: inconsistencias corregibles
  evaluando --> listo_revision: sin bloqueantes
  riesgo_critico --> pendiente_validacion: alternativa elegida
  requiere_correcciones --> pendiente_validacion: alternativa elegida
  info_insuficiente --> ingestado: llegan antecedentes
  listo_revision --> monitoreo: profesional aprueba
  pendiente_validacion --> monitoreo: profesional valida
  pendiente_validacion --> requiere_correcciones: profesional rechaza
  monitoreo --> evaluando: evento relevante
```

Estados visibles al usuario (los 5 del brief): *Listo para revisión profesional*, *Requiere correcciones*, *Información insuficiente*, *Riesgo crítico detectado*, *Pendiente de validación humana*. `borrador`, `ingestado`, `evaluando` y `monitoreo` son estados técnicos.

## 8. Modelo de eventos y monitoreo continuo

Un único tipo `Event` (tabla `events`) con `type`, `source`, `payload`, `relevance` y `handled_at`.

| Evento | Origen | Cómo se decide si es relevante |
|---|---|---|
| `document_uploaded` | usuario | hash distinto + campos de la ficha que cambian |
| `version_created` | sistema | diff de ficha no vacío |
| `change_requested` | usuario (mandante) | siempre relevante; pasa por el DDG |
| `external_event` | integración o simulado | cruce del mismo tramo y días de entregas (P0 simulado). Sin tramo, abrir consulta |
| `regulatory_update` | simulado | la regla cambiada aplica a la zona del proyecto (P2) |
| `periodic_check` | APScheduler 3.x (P1) | antecedentes vencidos o hallazgos abiertos |

Ciclo de 9 pasos (brief §5, etapa 6): identificar qué cambió → determinar qué se afecta (DDG) → recuperar contexto histórico → reactivar al orquestador → ejecutar solo los agentes necesarios → comparar con la evaluación anterior → generar recomendaciones → actualizar estado → volver al monitoreo. Implementación: `asyncio.Queue` en proceso + tabla `events` como registro durable; al reiniciar se reprocesan los eventos sin `handled_at`. Idempotencia por `Event.id`. La revisión de un aviso usa id distinto y conserva la evaluación anterior.

### Entregas por correo

`03_backend/domino/notify` envía a los trabajadores registrados un resumen general del proyecto: estado, versión aprobada, versiones, alternativas A–D, cierre vial y últimos eventos. El resumen se arma desde la API, o desde los datos locales si la API no responde. Se expone como servidor MCP `groundzero-correo` (stdio) con `list_recipients`, `project_summary`, `preview_project_email` y `send_project_email`. El envío sale por Gmail SMTP desde la cuenta emisora del proyecto. También admite la API de Gmail, Resend o una bandeja local de archivos `.eml`.

Las entregas las decide el agente Orquestador con Mistral (D-015). Un despachador del backend recibe el evento, el modelo decide si se envía y redacta la nota, y el backend valida los destinatarios contra `destinatarios.json` antes de confirmar el envío. En la demo solo recibe el grupo `equipo`. Disparadores, reglas y criterios de aceptación: [AGENTE_CORREO.md](../03_backend/domino/notify/AGENTE_CORREO.md). Estado: el MCP y el envío Gmail están hechos; el despachador con Mistral está pendiente.

## 9. Recuperación de información

No se asume que los embeddings bastan.

1. **Filtro estructurado** (SQL): tipología, rango de superficie y pisos, región.
2. **Puntaje por atributos** (código): similitud por atributo con pesos explícitos (superficie, pisos, materialidad, sistema constructivo, presupuesto/m², complejidad, comuna). Es el desglose que ve el usuario.
3. **Texto** (Postgres full-text, configuración `spanish`, índice GIN) sobre EETT y lecciones aprendidas.
4. **Vectores** (P1): pgvector con bge-m3 precalculado; se combinan con full-text por Reciprocal Rank Fusion.
5. **Explicación** (LLM): redacta por qué se parecen, diferencias relevantes y riesgos recurrentes, solo a partir de los datos recuperados (citados por id).

Puntaje final = 0,7 × atributos + 0,3 × texto (pesos configurables y visibles). Confianza = cobertura de atributos presentes. El agregado sanitario usa todos los comparables elegibles; el top 3 conserva su desglose para mostrarlo.

## 10. Persistencia y versionamiento documental

- PostgreSQL 16+ con pgvector en Docker Compose (`infra/db/init.sql`). SQLite como modo degradado sin vectores (D-006).
- Documentos: `doc_key` estable (p. ej., `eett`), `version_no` incremental y `sha256`. Subir el mismo hash no crea versión. Archivos en `data/files/{sha256}` (local).
- `project_versions.sheet` (JSONB) guarda la ficha completa de cada versión; el diff se calcula entre fichas.
- Las evaluaciones nunca se sobrescriben: cada reevaluación es una fila nueva con `previous_evaluation_id`.

## 11. Manejo de errores

| Falla | Comportamiento |
|---|---|
| LLM: timeout, 429, 5xx | Reintento con backoff (SDK) y luego `agent_run.status=failed`; la evaluación sigue con los demás agentes y lo informa |
| Salida que no valida contra el esquema | Un reintento con el error de validación; si falla, hallazgo `kind=missing_info` "no se pudo evaluar" |
| Rechazo del modelo (`stop_reason=refusal`) | Se registra y se trata como falla del agente |
| Documento ilegible | Hallazgo de información faltante + `INGEST_FALLBACK=1` en la demo |
| Regla sin dato | `no_verificable`, nunca `cumple` |
| SSE caído | El cliente reconecta con `Last-Event-ID`; si no, polling a `GET /evaluations/{id}` |
| Contradicción entre agentes | Hallazgo `kind=inconsistency` y estado pendiente de validación |

## 12. Validación de resultados

- Todas las salidas del LLM pasan por modelos Pydantic (structured outputs + validación local).
- Invariantes en código: rangos de costo con p10 ≤ p50 ≤ p90; deltas de superficie coherentes con pisos; ninguna regla `cumple` sin `evidence`.
- Fixtures con fallas plantadas (DATA-05): la prueba E2E exige que se detecten las 3.
- Valores de referencia de la demo (`demo.json`) para revisar cálculos, nunca para mostrarlos.

## 13. Trazabilidad y observabilidad

- `agent_runs`: agente, motivo de activación, modelo, prompt hash, entrada y salida (JSON), tokens de entrada/salida, latencia, estado, error. Visible en la UI al hacer click en un nodo.
- Cada `finding` referencia su `agent_run_id` y su `evidence[]`.
- Logs estructurados (JSON) por request con `evaluation_id`.
- Métrica de costo: tokens × precio por modelo, acumulado por evaluación (R-09).
- Langfuse u OpenTelemetry quedan en P2 (AGT-18).

## 14. Seguridad básica y secretos

- `MISTRAL_API_KEY` y `OPENROUTER_API_KEY` solo en el entorno del backend. El archivo `.env` está ignorado y `.env.example` contiene las claves vacías. Usar `DEMO_REPLAY=1` para el ensayo local.
- Nunca commitear `.env`, credenciales ni datos reales de constructoras. Los datos de la demo son sintéticos.
- La API escucha en loopback y permite los orígenes locales de la interfaz en el puerto 5173. `DOMINO_WEB_ORIGINS` permite ajustar esos orígenes.
- La carga web admite XLSX y PDF de hasta 10 MiB. El archivo se procesa en una ruta temporal y la API conserva la ficha extraída con sus referencias por campo.
- Los documentos de usuario se tratan como datos en los prompts (delimitados), nunca como instrucciones.
- Sin autenticación de usuarios en la demo (un solo usuario local); en producción, SSO por cliente y datos aislados por empresa.

## 15. Estrategia de testing

| Nivel | Qué | Herramienta | Responsable |
|---|---|---|---|
| Unitario | DDG y propagación, reglas normativas, cálculo de costos, reglas de estado, puntaje de Match | pytest | Camilo (AGT-15), dueños de cada módulo |
| Contrato | Fixtures validan contra los modelos; tipos TS generados desde JSON Schema | pytest + tsc | Vicho, Lucho |
| Integración | Orquestador con agentes stub y con replay | pytest | Lucho |
| E2E de API | seed → evaluar → +2 pisos → alternativas → seleccionar, con y sin red | pytest + httpx | Vicho (INT-04) |
| UI | Smoke de vistas principales | Vitest (+ Playwright P1) | Lucho |
| Demo | T1–T8 de `DEMO_SCRIPT.md` | manual + checklist | todos |

## 16. Estrategia de integración y despliegue

- Hitos de integración: INT-01 (M1, stubs), INT-02 (M2, evaluación real), INT-03 (M3, ciclo +2 pisos), INT-04/05 (M4, E2E y freeze).
- `make dev` levanta Postgres, API (uvicorn `--reload`) y web (Vite). `make seed` carga la demo; `make e2e` corre la prueba completa; `make demo` arranca con `DEMO_REPLAY=1`.
- Deployment: local con Docker Compose en la laptop de presentación + laptop B. Sin despliegues externos (no autorizados y no necesarios).

## 17. Estructura del repositorio de producto

Simplificación de la estructura orientativa del brief: un solo paquete Python (`domino`) con módulos por dueño, en lugar de carpetas de primer nivel por agente; menos imports cruzados y un único `pyproject`.

```text
/
├── backend/
│   ├── pyproject.toml
│   └── domino/
│       ├── contracts/        # Vicho · modelos Pydantic + JSON Schema (congelados en M0)
│       ├── runtime/          # Vicho · llm.py, replay.py (Camilo), tracing.py, bus.py
│       ├── orchestrator/     # Lucho · planner; Vicho · consolidate, alternatives, rfi
│       ├── impact/           # Lucho · ddg.yaml, propagate.py
│       ├── monitor/          # Vicho · eventos, scheduler
│       ├── agents/
│       │   ├── base.py       # Lucho · interfaz Agent
│       │   ├── architecture/ # Vicho
│       │   ├── engineering/  # Camilo
│       │   ├── cost_schedule/# Camilo
│       │   ├── regulatory/   # Camilo
│       │   └── matching/     # Camilo
│       ├── data/             # Camilo · db, repositories, ingestion, retrieval, integrations
│       ├── api/              # Vicho · routers, sse
│       └── notify/           # Vicho · MCP de correo y entregas automáticas (D-015)
├── frontend/                 # Lucho · React + Vite + TS (el plan lo llama web/)
├── datasets/                 # Camilo + Javi · historical, current, regulatory, demo (fixtures, replay), external
├── tests/                    # unit, integration, e2e
├── research/                 # Javi · entrevistas, normativa, mercado, negocio
├── pitch/                    # Javi · deck, backup (video, capturas)
├── planning/                 # este centro de operaciones (ya existe)
├── infra/db/init.sql
├── docker-compose.yml
├── Makefile
├── .env.example
├── CODEOWNERS
└── README.md
```

### Propiedad de módulos

| Ruta | Dueño | Revisa |
|---|---|---|
| `03_backend/domino/contracts/` | Vicho | Camilo y Lucho (obligatorio) |
| `orchestrator/` (planner), `impact/`, `agents/base.py` | Lucho | Vicho |
| `runtime/`, `orchestrator/` (consolidate, alternatives), `monitor/`, `agents/architecture/` | Vicho | Lucho |
| `03_backend/data/`, `agents/{matching,regulatory,cost_schedule,engineering}/`, `runtime/replay.py`, `05_datos/` | Camilo | Lucho |
| `api/`, `notify/`, `tests/e2e/` | Vicho | Lucho |
| `04_frontend/` | Lucho | Vicho |
| `research/`, `pitch/`, `05_datos/current/`, `05_datos/regulatory/` | Javi | Camilo (datos), Vicho (deck) |

### Ramas, commits e integración

- `main` siempre demostrable. Ramas cortas `feat/<área>-<tarea>` (p. ej., `feat/agents-COST-01`), vida < 3 h.
- Commits Conventional Commits con id de tarea: `feat(agents): COST-01 rango p10-p90 desde históricos`, `fix(api): …`, `test: …`, `docs: …`, `chore(plan): …`.
- Pull request pequeño, 1 revisor (el de la tabla); contratos requieren a los 3 devs.
- Antes de integrar: `make check` (ruff, mypy básico, pytest unit, tsc, vitest) y, desde M3, `make e2e`.
- Integración continua manual: merge a `main` al menos cada 3 horas; los puntos INT-xx son obligatorios y se hacen en pareja.
- Cambios de contrato: PR propio, versión `v1.x`, campos nuevos opcionales; nunca renombrar en caliente.

### Variables de entorno (`.env.example`)

| Variable | Uso | Ejemplo |
|---|---|---|
| `MISTRAL_API_KEY` | Clave de Mistral AI (tareas simples y respaldo de las complejas) | *(vacío)* |
| `OPENROUTER_API_KEY` | Clave de OpenRouter (tareas complejas y respaldo de las simples) | *(vacío)* |
| `MISTRAL_MODEL` | Modelo de las tareas simples | `mistral-small-latest` |
| `MISTRAL_COMPLEX_MODEL` | Respaldo de las tareas complejas | `mistral-large-latest` |
| `OPENROUTER_MODEL` | Modelo de las tareas complejas | `anthropic/claude-sonnet-5.5` |
| `OPENROUTER_FALLBACKS` | Modelos alternativos que prueba OpenRouter | `openai/gpt-6.2-sol,google/gemini-4-neon` |
| `OPENROUTER_SIMPLE_MODEL` | Respaldo de las tareas simples | `mistralai/mistral-small-2603` |
| `AGENT_RECORD` | 1 = graba las respuestas en vivo para el modo replay | `0` |
| `MAIL_AUTO` | 1 = activa los correos automáticos por evento | `0` |
| `DATABASE_URL` | Postgres o SQLite | `postgresql+psycopg://domino:domino@localhost:5432/domino` |
| `DEMO_REPLAY` | 1 = ejecución de demo local; 0 = proveedor en vivo | `1` |
| `INGEST_FALLBACK` | 1 = usar ficha de referencia | `0` |
| `EMBEDDINGS` | `off` / `bge-m3` | `off` |
| `DOMINO_WEB_ORIGINS` | Orígenes permitidos | `http://localhost:5173` |
| `LOG_LEVEL` | Nivel de log | `INFO` |
| `MAIL_TRANSPORT` | Envío de correos: `outbox`, `smtp`, `api` o `resend` | `smtp` |
| `GMAIL_SENDER` | Cuenta emisora del proyecto | *(cuenta del proyecto)* |
| `GMAIL_APP_PASSWORD` | Contraseña de aplicación de esa cuenta | *(vacío; nunca en Git)* |
| `MAIL_API_URL` | API que alimenta el resumen | `http://127.0.0.1:8000` |
| `MAIL_RECIPIENTS_FILE` | Lista cerrada de destinatarios | `03_backend/domino/notify/destinatarios.json` |
| `WORKSPACE_FEED_SECONDS` | Cada cuántos segundos la bandeja del espacio de trabajo entrega un aviso al agente (0 = solo a pedido) | `45` |
| `VITE_DOMINO_API_URL` | URL de la API para el frontend | `http://127.0.0.1:8000` |

## 18. Componentes (generado desde `data/architecture.json`)

<!-- AUTOGEN:components:start -->
<!-- Sección generada por scripts/build.mjs. No editar a mano. -->

| Componente | Capa | Dueño | Tecnología | Contrato | Entradas → Salidas |
|---|---|---|---|---|---|
| Proyecto actual | Fuentes | — | Archivos | Document |  → Documentos PDF/Excel |
| Proyectos históricos | Fuentes | — | JSON/Excel | ProjectSheet |  → Fichas + partidas + lecciones |
| Fuentes públicas | Fuentes | Javi | Descarga/consulta manual, API si existe | RegulatoryRule, Event |  → Reglas con cita, Obras cercanas |
| Oficina técnica | Fuentes | — | Navegador | ChangeSet, HumanReview | Informe y alternativas → Cambios, Validación humana |
| Ingesta y extracción | Ingesta y conocimiento | Camilo | pdfplumber o Docling, pandas, salidas estructuradas del LLM | ProjectSheet, Document | Documentos → ProjectSheet, Chunks, Document versionado |
| Base de conocimiento | Ingesta y conocimiento | Camilo | PostgreSQL 16 + pgvector, SQLAlchemy/SQLModel, Alembic | DATA_MODEL.md | Fichas, Chunks, Reglas, Resultados → Consultas estructuradas, texto y vectores |
| Externalidades | Ingesta y conocimiento | Camilo | Integraciones simples o datos simulados etiquetados | Event | Fuentes públicas → external_event |
| Agente Match | Inteligencia | Camilo | SQL + Python + LLM para explicación | AgentInput → MatchOutput | ProjectSheet, Históricos → MatchResult[] + evidencia, Resumen y exclusiones, Hallazgos |
| Motor de impacto (DDG) | Inteligencia | Lucho | NetworkX, YAML, código determinista | ImpactPlan | ChangeSet, ProjectSheet → ImpactPlan con cadena causal |
| Agente Orquestador | Inteligencia | Lucho | asyncio, Pydantic, LLM para resumen | Evaluation | Versión, Matches, ImpactPlan → Evaluation |
| Runtime LLM y trazas | Inteligencia | Vicho | Mistral AI / OpenRouter, Python, Pydantic | AgentRunTrace | Prompts + schema → Objetos validados, AgentRun, Eventos |
| Arquitectura | Agentes especializados | Vicho | Python + LLM | AgentOutput | AgentInput → findings[] |
| Técnico e Ingeniería | Agentes especializados | Camilo | Reglas + LLM | AgentOutput | AgentInput, Chunks → findings[] |
| Costos y Plazos | Agentes especializados | Camilo | Python determinista + LLM para explicación | AgentOutput | AgentInput, Matches → findings[] con impacto UF y días |
| Normativo | Agentes especializados | Camilo | Reglas deterministas + LLM para explicación | AgentOutput | AgentInput, Reglas → findings[] con regulatory_rule_id |
| Alternativas | Decisión | Vicho | Python + LLM | Alternative | Conflictos, DDG → Alternative[] |
| Monitoreo continuo | Decisión | Vicho | asyncio + tabla events (+ APScheduler P1) | Event | Eventos → Nueva evaluación o 'ignorado' con motivo |
| Validación humana | Decisión | Vicho | API + UI | HumanReview | Alternativa seleccionada → HumanReview |
| API + SSE | Experiencia | Vicho | FastAPI, Uvicorn | API_CONTRACTS.md | HTTP → JSON, text/event-stream |
| Frontend | Experiencia | Lucho | React + Vite + TypeScript + Tailwind + React Flow | Tipos TS generados | API → Interfaz |
| Contratos compartidos | Experiencia | Vicho | Pydantic v2, json-schema-to-typescript | API_CONTRACTS.md |  → Schemas |
| Negocio y pitch | Experiencia | Javi | Investigación | RESEARCH_PLAN.md | Entrevistas, Fuentes → Pitch, Datos de demo verificados |

<!-- AUTOGEN:components:end -->
