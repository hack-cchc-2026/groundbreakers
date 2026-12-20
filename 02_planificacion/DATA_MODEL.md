# Modelo de datos — MVP

En la versión actual, la API de Providencia mantiene el estado en memoria. La capa local de datos implementa `versiones` y `documentos_index` en SQLite, conservando el proyecto, revisión, fuente, ubicación, fecha y estado del dato. El archivo local de base queda fuera de Git.

El diseño objetivo de abajo plantea PostgreSQL con pgvector y migraciones con Alembic (DATA-01). Los modelos de intercambio se describen en [Contratos](API_CONTRACTS.md).

## 1. De 16 entidades a 12 tablas

El brief propone 16 entidades. Para un fin de semana conviene un modelo más simple que no pierda trazabilidad:

| Entidad propuesta | En el MVP | Por qué |
|---|---|---|
| Project | `projects` | — |
| ProjectVersion | `project_versions` (ficha completa en JSONB) | El diff se calcula entre fichas |
| HistoricalProject | `projects` con `is_historical = true` | Mismo esquema: el Match compara fichas con fichas |
| Document + DocumentVersion | `documents` (`doc_key` + `version_no` + `sha256`) | Una fila por versión basta |
| ProjectMatch | `matches` | — |
| AgentRun | `agent_runs` | — |
| Finding, Risk, Recommendation, ImpactAssessment | `findings` con `kind` | Comparten forma (título, severidad, evidencia, impacto); separar cuadruplica endpoints |
| ChangeEvent + ExternalEvent | `events` con `type` y `source` | El monitor los trata igual |
| RegulatorySource | `regulatory_rules` | Regla + cita en la misma fila |
| Evidence | JSONB `evidence[]` dentro de `findings` | Siempre se lee junto al hallazgo |
| HumanReview | `human_reviews` | — |
| *(nueva)* Evaluation | `evaluations` | Agrupa una corrida completa y su estado |
| *(nueva)* Alternative | `alternatives` | Escenarios comparables |
| *(nueva)* KnowledgeChunk | `knowledge_chunks` | Texto indexado para búsqueda |

Resultado: **12 tablas** (`projects`, `project_versions`, `documents`, `knowledge_chunks`, `regulatory_rules`, `events`, `evaluations`, `agent_runs`, `findings`, `matches`, `alternatives`, `human_reviews`). Si el producto crece, `findings.kind` se puede partir en tablas sin cambiar la API.

## 2. Diagrama

```mermaid
erDiagram
  projects ||--o{ project_versions : tiene
  projects ||--o{ documents : tiene
  projects ||--o{ events : recibe
  projects ||--o{ evaluations : tiene
  documents ||--o{ knowledge_chunks : se_indexa_en
  project_versions ||--o{ evaluations : evalua
  evaluations ||--o{ agent_runs : ejecuta
  evaluations ||--o{ findings : produce
  evaluations ||--o{ matches : usa
  evaluations ||--o{ alternatives : propone
  evaluations ||--o{ human_reviews : revisa
  agent_runs ||--o{ findings : genera
  alternatives ||--o{ human_reviews : decide
  projects ||--o{ matches : es_similar
  regulatory_rules }o--o{ findings : citada_en

  projects {
    text id PK
    text name
    bool is_historical
    text typology
    text comuna
    text zona_prc
    text status
    text data_origin
    timestamptz created_at
  }
  project_versions {
    text id PK
    text project_id FK
    int version_no
    jsonb sheet
    text created_by
    text reason
    timestamptz created_at
  }
  documents {
    text id PK
    text project_id FK
    text doc_key
    int version_no
    text sha256
    text filename
    text mime
    text storage_path
    jsonb extracted
    timestamptz created_at
  }
  knowledge_chunks {
    text id PK
    text document_id FK
    text project_id FK
    text kind
    text content
    tsvector tsv
    vector embedding
  }
  regulatory_rules {
    text id PK
    text comuna
    text zona
    text param
    text operator
    text value
    text unit
    text article
    text source_url
    text quote
    bool verified
    date valid_from
  }
  events {
    text id PK
    text project_id FK
    text type
    text source
    jsonb payload
    bool relevant
    text relevance_reason
    timestamptz created_at
    timestamptz handled_at
  }
  evaluations {
    text id PK
    text project_id FK
    text version_id FK
    text previous_evaluation_id
    text status
    text status_reason
    jsonb totals
    jsonb impact_plan
    timestamptz created_at
    timestamptz finished_at
  }
  agent_runs {
    text id PK
    text evaluation_id FK
    text agent
    text activation_reason
    text model
    bool replay
    text input_hash
    jsonb input
    jsonb output
    int tokens_in
    int tokens_out
    int latency_ms
    text status
    text error
  }
  findings {
    text id PK
    text evaluation_id FK
    text agent_run_id FK
    text agent
    text kind
    text severity
    text title
    text detail
    text target
    text compliance
    jsonb impact
    jsonb evidence
    text data_origin
    real confidence
    bool requires_human
    text resolution
  }
  matches {
    text id PK
    text evaluation_id FK
    text project_id FK
    text historical_project_id FK
    real score
    jsonb breakdown
    real text_score
    jsonb differences
    text explanation
  }
  alternatives {
    text id PK
    text evaluation_id FK
    text title
    jsonb changes
    jsonb impact
    jsonb compliance
    jsonb risks
    bool selected
  }
  human_reviews {
    text id PK
    text evaluation_id FK
    text alternative_id FK
    text reviewer
    text decision
    text comment
    timestamptz created_at
  }
```

## 3. Índices y búsqueda

```sql
CREATE EXTENSION IF NOT EXISTS vector;
CREATE INDEX ON knowledge_chunks USING GIN (tsv);              -- to_tsvector('spanish', content)
CREATE INDEX ON knowledge_chunks USING hnsw (embedding vector_cosine_ops);  -- P1 (EMBEDDINGS=bge-m3)
CREATE UNIQUE INDEX ON documents (project_id, doc_key, sha256); -- mismo archivo = misma versión
CREATE UNIQUE INDEX ON project_versions (project_id, version_no);
CREATE INDEX ON findings (evaluation_id, severity);
CREATE INDEX ON events (project_id, handled_at);
CREATE UNIQUE INDEX ON events (project_id, type, (payload->>'version')) WHERE type IN ('version_created','change_requested');
```

`embedding` se define como `vector(1024)` (dimensión de bge-m3) y queda nulo con `EMBEDDINGS=off`.

## 4. Versionamiento

- **Documentos:** `doc_key` estable por tipo (`eett`, `presupuesto`, `cronograma`, `cip`, `mecanica_suelos`), `version_no` incremental; mismo `sha256` no crea versión.
- **Proyecto:** cada ingesta o cambio genera `project_versions.version_no + 1` con la ficha completa; nunca se edita una versión.
- **Evaluaciones:** inmutables; la reevaluación apunta a `previous_evaluation_id` para comparar.
- **Reglas normativas:** `valid_from`; un `regulatory_update` inserta una regla nueva en vez de editar.

## 5. Origen de los datos (`data_origin`)

| Valor | Significa | Ejemplo en la demo |
|---|---|---|
| `real` | Dato público verificado con cita | Límites base EA5 (art. 4.3.11, cuadro 16, Providencia) |
| `historico` | Dato de proyectos anteriores de la constructora | En la demo no hay: los históricos son sintéticos |
| `simulado` | Calculado o generado por el sistema a partir de supuestos | Rango de costo de +2 pisos |
| `sintetico` | Creado por el equipo para la demo | Diez comparables y un descarte, el proyecto actual y el CIP simulado |

La interfaz muestra una etiqueta por cada cifra (FE-12).

## 6. Datos de la demo (`05_datos/`)

| Carpeta | Contenido | Responsable |
|---|---|---|
| `historical/` | Diez comparables sintéticos y un descarte, con ficha, partidas, desviación y respaldo sanitario | Camilo con rangos de Javi (DATA-04, RES-03) |
| `current/` | Proyecto Providencia EA5: plano PDF, EETT, presupuesto XLSX, programa, solicitud y CIP simulado | Javi (DATA-05) |
| `regulatory/` | `providencia.json` con art. 4.3.11, cuadro 16, y artículos OGUC aplicables | Javi (NORM-01) |
| `demo/fixtures/` | Ejemplos de cada contrato | Vicho (CORE-03) |
| `demo/replay/` | Respuestas grabadas del LLM | Camilo (AGT-02) |
| `external/` | Avisos viales simulados, tramo y fechas | Lucho y Javi (AGT-13, DATA-05) |
