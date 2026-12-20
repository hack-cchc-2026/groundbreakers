# Contratos entre componentes — v1

El contrato de la demo propuesto para **M0** se comparte como [schema_demo.json](contracts/schema_demo.json) y [mock_data.json](contracts/mock_data.json). Camilo, Lucho y Vicho revisan los mismos JSON en CORE-01. CORE-03 alinea los modelos de `03_backend/domino/contracts/` con lo acordado y exporta JSON Schema. Cualquier campo nuevo se cambia primero en el esquema y el mock compartidos, con revisión de los tres consumidores antes de integrarlo.

| Responsable | Entrega y verifica |
|---|---|
| Camilo | Alimenta la ficha versionada y `MatchOutput`. Conserva archivo, revisión, página o celda, fecha y origen de cada antecedente sanitario. |
| Lucho | Lee la misma versión en `AgentInput` desde el orquestador y comparte `matches` como contexto. En el frontend consume el mock y luego los mismos payloads por API, y verifica comparativa, trazabilidad, información pendiente y slider de acopio desde valores compartidos. |
| Vicho | Mantiene los contratos y la API. Calcula superficie, plazo y margen, y guarda consulta, estado y versión aprobada. |
| Javi | Confirma objetivos, fuentes, unidades y supuestos comerciales. |

El fixture incluye `rev_A` (4 pisos, 1.600 m²), `rev_B` (6 pisos, 2.400 m²) y `rev_C` (5 pisos, 2.400 m²). Los IDs son de revisión, independientes de los identificadores de escenarios A–D. Para `rev_C` se usan los valores del caso central del PDF, +800 m², 17.500 UF y 42 días adicionales. El adjunto de inspiración trae +400 m², 8.000 UF y cuatro semanas, valores que no alcanzan el objetivo de área del PDF.

Cerrar CORE-03 cuando los tres devs validen el fixture, el caso sin comparables y campos faltantes, y rechacen una ficha de otra versión. Exportar con `model_json_schema()` y verificar entradas con `model_validate_json()`. Usar `null` para valores desconocidos, listas vacías para ausencia de resultados y cero para una magnitud medida o calculada. Las coincidencias de IDs, la propagación de cambios y el orden de fechas se verifican con reglas de dominio.

Convenciones: ids `str` (UUID o slug legible en la demo), fechas ISO 8601 UTC, montos en **UF**, superficies en **m²**, plazos en **días corridos**. Todo lo que el usuario ve como cifra lleva `data_origin`.

## Superficie HTTP disponible

La API actual vive bajo `/api` y usa el fixture compartido. Expone proyectos y versiones, evaluaciones y SSE, comparables, cambios, alternativas, revisión humana y eventos externos. La carga del expediente alimenta la ficha base desde los registros de `03_backend/data/ingesta.py`. `GET /api/health` informa el modo de ejecución. `POST /api/demo/reset` restaura el fixture. Para ver rutas y payloads actuales, abre `/docs` en la instancia local o consulta [`main.py`](../03_backend/domino/api/main.py).

### Rutas y campos del agente

Todos los campos son opcionales y nuevos; las rutas anteriores mantienen su forma.

| Ruta | Qué hace | Respuesta |
|---|---|---|
| `GET /api/agent/status` | Modo (`replay` o `live`), modelos por nivel con sus respaldos, tareas, estado de `MAIL_AUTO` y textos de ejemplo grabados (`examples.solicitud`, `examples.aviso`) | Sin claves |
| `POST /api/agent/interpret-change` `{text}` | Mistral lee una solicitud en texto | `tipo`, `pisos`, `superficie_planta_m2`, `motivo`, `pregunta`, `changes`, `version` y `agent` |
| `POST /api/agent/interpret-notice` `{text}` | Mistral lee un aviso de cierre en texto | `segment_id`, `dia_inicio`, `dia_fin`, `fuente`, `observacion`, `closure` (listo para `/api/events/external` o `null`) y `agent` |
| `POST /api/agent/solutions` `{request?, scenario?}` | Inicia la propuesta de solución (OpenRouter) | `202` con `job_id` |
| `POST /api/agent/closure-response` `{closure, alternative?}` | Inicia la respuesta a un cierre vial (OpenRouter) | `202` con `job_id` |
| `GET /api/agent/jobs/{id}` | Estado de una tarea en segundo plano | `status` (`running`, `ok`, `fallback`, `error`), `output` y `trace` |

Campos nuevos en rutas existentes:

- `POST /api/projects/{id}/change-requests` acepta `text` en lugar de `changes`. La respuesta trae `interpretation`. Si la lectura es ambigua o no hay una versión de la demo con esos cambios, responde `422` con la pregunta o las versiones disponibles.
- `GET /api/evaluations/{id}` trae `summary` (resumen del agente), `summary_agent` (traza) y, en las reevaluaciones, `agent_jobs.solution` con el id de la propuesta.
- `POST /api/events/external` devuelve `agent_job_id` cuando el aviso es relevante o no identifica el tramo, y el evento lo guarda en su `payload`.

La traza `agent` de cada respuesta lleva `task`, `tier`, `status` (`ok` o `fallback`), `source` (`live`, `replay` o `deterministic`), `provider`, `model`, `tokens_in`, `tokens_out`, `latency_ms`, `steps` y `errors`. `fallback` significa que ningún proveedor entregó una respuesta válida y el resultado sale de un cálculo sin modelo.

### Revisión inicial de una obra (`/api/agent/project-review`)

`POST` recibe el nombre, la ubicación, el modelo confirmado, la solicitud opcional y los datos del expediente con fuente. Devuelve `options`, `cases` y `constraints`. Los casos automáticos se apoyan en la solicitud confirmada o en el aviso documentado. La ruta de Vercel también permite revisar la ficha y devuelve el resultado sin guardarlo en el servidor.

### Auditoría documental (`/api/audits`)

Al confirmar una carga, el cliente envía `project_id`, `project`, `files` y `manual_names` por multipart. El servicio guarda en Neon un resultado por archivo. Solo envía al grupo configurado un resumen con PDF si recibe `enviar_correo=true`; la app no lo pide, porque el informe consolidado (`/api/notify/informe`) ya incluye los enlaces. Cada caso usa un enlace privado que contiene la credencial de revisión en el fragmento. El cliente la presenta como `Authorization: Bearer` en `GET /api/audits/{id}/{position}`, en la aprobación `POST .../approve` con `selected` y en `GET .../download`. La confirmación guarda la selección y una copia de la versión corregida sobre el original de esa revisión.

### Control del expediente (`/api/expediente`)

`POST /api/expediente/evaluar` recibe por multipart todos los documentos vigentes (`files`), la evaluación anterior (`anterior`, JSON) y las decisiones del usuario (`decisiones`, JSON). No guarda estado. Responde:

- `estado`: `NO CUMPLE`, `REQUIERE CORRECCIÓN`, `NO VERIFICABLE` o `VÁLIDO PARA LOS CONTROLES VERIFICADOS`. Lo acompaña `aviso`, que aclara que el resultado no equivale a una aprobación municipal.
- `normativa`: la regla de la comuna y la zona del proyecto. Sale de la base de conocimiento, o del contrato de la demo si la base no responde. Cada control se informa como `CUMPLE`, `NO CUMPLE` o `NO VERIFICABLE`, con archivo, revisión, página y línea de origen, la cita de la norma y la corrección propuesta. La altura nunca se calcula a partir del número de pisos.
- `discrepancias`: una por documento afectado. Cada una indica la ubicación, el valor actual, el valor propuesto, el motivo, el documento que origina el cambio y el agente responsable. El documento que rige cada dato está definido en `FIELDS` de `domino/api/expediente.py`.
- `cambios` y `agentes`: comparan las huellas SHA-256 y los valores vigentes con `anterior`. Solo se vuelven a ejecutar los agentes cuyos datos cambiaron.
- `madurez`, `vigentes`, `documentos`, `sin_lectura` y `superpuestos`.

`POST /api/expediente/aplicar` recibe `file` y una `sugerencia` aprobada. Si la huella del archivo ya no coincide, responde 409. Si corresponde, edita el PDF sobre el original, comprueba el valor y la revisión nuevos y devuelve la revisión corregida. El navegador conserva la versión anterior en `fileVersions` y vuelve a evaluar el expediente.

Cuando el original viene de Google Drive (`projectFiles[].driveId`), la aprobación también actualiza el archivo en Drive. Esto lo hace [`writeBack.js`](../04_frontend/src/drive/writeBack.js) desde el navegador, con el token OAuth `drive.file`, que vive solo en la memoria de la pestaña. Los pasos son:

1. `files.get` comprueba que el `sha256Checksum` coincida con la huella evaluada. Si no coincide, responde con un conflicto y no escribe nada.
2. `revisions.update` con `keepForever` fija la revisión vigente como respaldo.
3. `files.update` con `uploadType=media` sube la corrección. El archivo conserva su fileId, carpeta y enlace.
4. Se verifican el mismo `id`, los mismos `parents`, el `headRevisionId` nuevo y la huella del contenido subido.

Si la verificación falla después de escribir, se vuelve a subir el original y se avisa al usuario. Cada aprobación, y cada error, queda en `expediente.registro` con esta información:

- quién aprobó, según la cuenta de Google que hizo la escritura;
- la fecha y el archivo;
- las revisiones del documento y de Drive;
- los valores antes y después;
- el enlace.

Las revisiones que escribe el agente quedan en `driveWrites`. El monitoreo de Drive las reconoce y no las vuelve a leer ni a evaluar.

#### Monitoreo de documentos de Google Drive

[`googleSync.js`](../04_frontend/src/drive/googleSync.js) y [`DriveDocuments.jsx`](../04_frontend/src/drive/DriveDocuments.jsx) mantienen al día, desde el navegador, los documentos vinculados a Drive. No requieren cambios en la API: cuando cambia un contenido, llaman a `POST /api/expediente/evaluar` una sola vez por lote, con los documentos vigentes y la evaluación anterior. Datos que guardan:

- `projectFiles[].drive`: `{fileId, name, mimeType, parents, folderId, folderName, headRevisionId, version, modifiedTime, size, md5, driveSha256, sha256, webViewLink, syncedAt, deletedAt?, previousFileId?}`. `driveId` se mantiene por compatibilidad.
- `googleDrive.folders[]`: `{folderId, name, subfolders, linkedAt}`. Si un proyecto no tiene este registro, las carpetas se deducen de `projectFiles[].drive.folderId`.
- `expediente.actual.copiaLocal`: la evaluación usó copias guardadas porque Drive no respondió.

Las notificaciones de Drive llevan `expediente: true` y no cuentan como alertas de monitoreo. El Excel del presupuesto (`driveBudget`) conserva su propia sincronización.

#### Casos generados por el control

[`expedienteCases.js`](../04_frontend/src/expedienteCases.js) convierte cada hallazgo de la evaluación en un caso del mismo apartado Casos, con `source: 'expediente'` y los datos del hallazgo en `auto`: agente, tipo, prioridad, documento, revisión, ubicación, valor encontrado, valor permitido, fuente, recomendaciones, versión, fecha de detección y `eventos` (historial). La conciliación vive en `Projects.jsx` y corre una vez por evaluación (`expediente.actual.at`, recordado en `expediente-sync`), sea al crear el proyecto, al reemplazar documentos, al sincronizar Drive o al reevaluar. También concilia los proyectos evaluados antes.

- Identidad estable: `normativa|<regla>`, `informacion|<regla>` (control `NO VERIFICABLE`, distinto de un incumplimiento) y `documental|<documento afectado>|<documento rector>`. La misma evaluación no crea ni modifica casos. Si el valor cambia y el problema sigue, se actualiza el caso y se guarda la evidencia anterior.
- Cierre automático solo con evidencia: el control pasa a `CUMPLE`, el dato faltante aparece, o ambos documentos siguen presentes y ya coinciden. Nunca se cierra si falta información, se retira un archivo, falla la evaluación o se rechaza la sugerencia.
- Si el problema reaparece, el agente reabre su caso. Un caso que cerró una persona se respeta.
- Las notificaciones (`expediente: true`, `caseId`) van ligadas al caso y no se cuentan como alertas. El informe general suma los casos abiertos a los riesgos pendientes.


Las alternativas de un caso del expediente dependen del tipo de hallazgo y las arma [`caseProposal.js`](../04_frontend/src/caseProposal.js) con los datos estructurados de la evaluación, no con palabras clave:

- **Discrepancia documental:** aplicar la corrección sugerida, revisar el documento de origen, proponer otra corrección o rechazar.
- **Incumplimiento normativo:** proponer un valor que cumpla, revisar la norma o evaluar otro diseño.
- **Información insuficiente:** indicar el dato faltante o cargar el documento que lo declara.

Estos casos nunca muestran alternativas de plazo o costo.

Una propuesta escrita por la persona se interpreta con el contexto completo del caso: hallazgo, agente, documento afectado y rector, valores actual y esperado, límite normativo del mismo dato, evidencia e historial. El código lee la cifra y su unidad (tolera errores de tipeo) y la contrasta así:

- **`apply`:** la cifra coincide con el documento rector. Se muestra una vista previa y se pide aprobación.
- **`contradicts`:** contradice el rector o supera el límite normativo.
- **`design`:** cambia el documento rector, así que se trata como un cambio de diseño.
- **`missing`:** pide solo el dato que falta.

La propuesta queda en `proposals[]` y en `auto.eventos` del mismo caso, que conserva su `auto`, su clave, su sugerencia y su evidencia. La aprobación desde el caso usa la misma lógica que Control del expediente ([`expedienteActions.js`](../04_frontend/src/study/expedienteActions.js)), incluida la actualización en Google Drive. El caso se cierra solo cuando la nueva evaluación comprueba la corrección.

`syncCases` recupera un caso que perdió su vínculo con el hallazgo, pero solo con evidencia inequívoca: un único caso sin `auto` cuya descripción o historial coincide exactamente con el hallazgo vigente. Ese caso se recupera sin duplicarse y conserva el texto del usuario como propuesta.
### Espacio de trabajo vivo (`/api/workspace`)

La app de `04_frontend/` (`/#/proyectos`) usa estas rutas. El estado vive en memoria y parte de [`05_datos/demo/workspace.json`](../05_datos/demo/workspace.json) (datos simulados). Implementación en [`api/workspace.py`](../03_backend/domino/api/workspace.py) y [`domino/workspace`](../03_backend/domino/workspace/__init__.py).

| Ruta | Qué hace | Respuesta |
|---|---|---|
| `GET /api/workspace` | Arranca el espacio de trabajo la primera vez (el agente revisa los casos y lee los avisos iniciales) y entrega el estado | `mode`, `data_origin`, `projects`, `cases` (por obra), `notices`, `documents`, `feed` (`seconds`, `waiting`, `next_at`), `activity`, `running`, `reading`, `cursor` |
| `POST /api/workspace/reset` | Vuelve al estado del dataset y avisa `reset` por SSE | Estado nuevo |
| `GET /api/workspace/projects/{id}` | Una obra | `project`, `cases`, `notices`, `documents` |
| `GET /api/workspace/notices` | Avisos ya leídos por el agente | `notices`, `processing` |
| `POST /api/workspace/monitor/check` `{project_id?}` | Libera el siguiente aviso de la bandeja (de una obra o de todas) | `released` (id o `null`), `waiting` |
| `POST /api/workspace/projects/{id}/monitor/simulate` | Libera los avisos opcionales de la obra o, si no quedan, el siguiente | `released` (lista de ids) |
| `POST /api/workspace/inbox` `{project_id, texto, origen?, canal?, asunto?, remitente?, url?}` | Agrega un aviso escrito por el usuario (20–2000 caracteres) | `202` con `id` |
| `POST /api/workspace/reviews` `{project_id, description}` | Pide al agente revisar un caso | `202` con `id` |
| `GET /api/workspace/reviews/{id}` | Estado de la revisión | `status` (`running`, `ok`, `fallback`), `report` (`status` ok/blocked/missing, `topic`, `reason`, `steps`), `options` (`title`, `detail`, `draft`, `topic`), `comparisons`, `agent` |
| `GET /api/workspace/stream` | SSE; acepta `Last-Event-ID` y `?after=<cursor>` | Eventos abajo |

Cada ficha puede incluir `references`, una lista de referencias públicas con `label`, `text` y, cuando está disponible, `url`. El contexto geográfico proviene del dataset. La normativa EA5, la muestra de mercado de Providencia y la UF a la fecha de la demo provienen de la base del agente cuando está disponible. La obra y su evaluación conservan su origen simulado.

Eventos SSE: `activity` (inicio y fin de cada tarea, con `label`, `project`, `provider`, `model`, `source`, `latency_ms`, `tools` y `subagents`), `case` (`{project, case}` cuando termina la revisión de un caso del dataset), `review`, `inbox` (aviso en lectura), `notice` (aviso leído), `document` (nuevo informe archivado) y `reset`.

Un aviso publicado trae `id`, `project`, `time`, `source`, `origin` (`{type: "web", url}` o `{type: "email", sender, subject}`), `raw` (texto original), `title`, `finding`, `impact`, `description` (caso propuesto), `category`, `priority` (`Alta` o `Media`), `weeks`, `comparisons`, `options` (tríos título, detalle y borrador), `review`, `agent` y `review_agent`. Si el agente no responde, `agent.status` es `fallback` y el aviso queda pendiente de revisión.

Los documentos automáticos se publican cuando termina una revisión de caso, de solicitud o de aviso con resultado válido. El diagnóstico de Providencia también reúne los resultados de Expediente, Match, Normativa, Ingeniería y Costos y plazos. Cada documento incluye `id`, `project`, `kind` (`case`, `review`, `notice` o `diagnosis`), `reference` (id de la fuente o revisión base), `title`, `at`, `agent`, `data_origin` y `sections` (pares `label` y `text`). El archivo de esta demo vive en la sesión de la API.

## 1. Tipos base

```python
from enum import Enum
from typing import Literal
from pydantic import BaseModel, Field

DataOrigin = Literal["real", "historico", "simulado", "sintetico"]
Severity = Literal["info", "low", "medium", "high", "critical"]
FindingKind = Literal["risk", "inconsistency", "missing_info", "impact", "recommendation", "compliance"]
ComplianceStatus = Literal["cumple", "no_cumple", "no_verificable"]
AgentName = Literal["match", "architecture", "engineering", "cost_schedule", "regulatory"]

class ProjectStatus(str, Enum):
    borrador = "borrador"
    ingestado = "ingestado"
    evaluando = "evaluando"
    riesgo_critico = "riesgo_critico"            # Riesgo crítico detectado
    info_insuficiente = "info_insuficiente"      # Información insuficiente
    requiere_correcciones = "requiere_correcciones"  # Requiere correcciones
    listo_revision = "listo_revision"            # Listo para revisión profesional
    pendiente_validacion = "pendiente_validacion"    # Pendiente de validación humana
    monitoreo = "monitoreo"

class Evidence(BaseModel):
    source_type: Literal["document", "regulation", "historical_project", "calculation", "external"]
    ref: str                      # doc_key@version, id de regla, id de proyecto histórico
    locator: str | None = None    # página, artículo, celda, fórmula
    quote: str | None = None      # cita textual breve
    url: str | None = None
    date: str | None = None       # ISO 8601, fecha del antecedente
    data_origin: DataOrigin
```

## 2. Ficha del proyecto (`ProjectSheet`)

La representación paramétrica del proyecto (D-002). La ingesta la extrae; las versiones la guardan completa.

```python
class Location(BaseModel):
    comuna: str                   # "Providencia"
    zona_prc: str | None          # "EA5"
    direccion: str | None = None  # sintética en la demo
    lat: float | None = None
    lon: float | None = None

class BudgetItem(BaseModel):
    code: str                     # "3.2.1"
    name: str                     # "Hormigón H30 losas"
    unit: str                     # "m3"
    qty: float
    unit_cost_uf: float | None
    data_origin: DataOrigin

class ProjectSheet(BaseModel):
    name: str
    typology: Literal["residencial", "oficinas", "mixto", "equipamiento"]
    location: Location
    terreno_m2: float | None
    pisos: int | None
    subterraneos: int | None = None
    altura_m: float | None
    altura_entrepiso_m: float | None = None
    superficie_planta_m2: float | None
    superficie_total_m2: float | None
    unidades: int | None
    sup_media_unidad_m2: float | None
    estacionamientos: int | None
    estructura: str | None
    materialidad: list[str]
    especialidades: list[str]     # ["arquitectura", "cálculo", "sanitario", ...]
    budget_items: list[BudgetItem] = []
    presupuesto_total_uf: float | None = None
    plazo_dias: int | None = None
    documentos_presentes: list[str]   # doc_keys: ["eett", "presupuesto", "cronograma", "cip"]
    data_origin: DataOrigin
    field_evidence: dict[str, list[Evidence]] = Field(default_factory=dict)

class ProjectVersion(BaseModel):
    project_id: str
    version: int
    version_id: str
    sheet: ProjectSheet
    created_at: str
```

## 3. Cambio e impacto

```python
class OfferConstraints(BaseModel):
    area_extra_min_m2: float
    plazo_extra_max_dias: int
    precio_venta_uf: float = Field(gt=0)
    margen_min_ratio: float = Field(ge=0, le=1)
    evidence: list[Evidence]

class ParamChange(BaseModel):
    param: str                    # "pisos"
    before: float | str | None
    after: float | str | None

class ChangeSet(BaseModel):
    project_id: str
    from_version: int
    to_version: int
    changes: list[ParamChange]
    reason: str | None = None     # "Solicitud del mandante"
    requested_by: str | None = None
    offer_constraints: OfferConstraints | None = None

class ImpactNode(BaseModel):
    node: str                     # "altura_m"
    before: float | str | None
    after: float | str | None
    path: list[str]               # ["pisos", "altura_m"]

class AgentActivation(BaseModel):
    agent: AgentName
    reason: str                   # "altura_m cambió 18 → 24 (watches regulatory)"
    watched: list[str]

class ImpactPlan(BaseModel):
    changeset: ChangeSet
    affected: list[ImpactNode]
    activations: list[AgentActivation]
    skipped: list[AgentActivation]  # agentes no activados y por qué
```

## 4. Agentes

```python
class AgentInput(BaseModel):
    evaluation_id: str
    project_id: str
    version: int
    version_id: str
    sheet: ProjectSheet
    impact_plan: ImpactPlan | None             # null = evaluación inicial completa
    match_context: list["MatchResult"]         # [] antes de ejecutar Match
    previous_findings: list["Finding"]
    offer_constraints: OfferConstraints | None = None

class Impact(BaseModel):
    cost_uf_p10: float | None = None
    cost_uf_p50: float | None = None
    cost_uf_p90: float | None = None
    schedule_days: float | None = None
    method: str | None = None     # "ratio UF/m2 de 3 similares ± desviación histórica"

class Finding(BaseModel):
    id: str
    agent: AgentName
    kind: FindingKind
    severity: Severity
    title: str
    detail: str
    target: str | None = None     # parámetro, partida, documento o regla afectada
    compliance: ComplianceStatus | None = None   # solo kind="compliance"
    impact: Impact | None = None
    evidence: list[Evidence]
    data_origin: DataOrigin
    confidence: float = Field(ge=0, le=1)
    requires_human: bool = False

class AgentOutput(BaseModel):
    agent: AgentName
    status: Literal["ok", "partial", "failed"]
    findings: list[Finding]
    summary: str
    agent_run_id: str
```

Interfaz Python (`03_backend/domino/agents/base.py`):

```python
class Agent(Protocol):
    name: AgentName
    watches: list[str]            # nodos del DDG que lo activan
    async def run(self, inp: AgentInput) -> AgentOutput: ...
```

## 5. Match

```python
class AttributeScore(BaseModel):
    attribute: str                # "superficie_total_m2"
    current: float | str | None
    historical: float | str | None
    similarity: float = Field(ge=0, le=1)
    weight: float = Field(ge=0, le=1)

class MatchResult(BaseModel):
    historical_project_id: str
    name: str
    score: float = Field(ge=0, le=1)
    breakdown: list[AttributeScore]
    text_score: float = Field(ge=0, le=1)
    differences: list[str]
    recurring_risks: list[str]    # lecciones aprendidas del histórico
    preliminary_estimate: Impact | None
    confidence: float = Field(ge=0, le=1)
    explanation: str              # LLM, solo con datos recuperados
    evidence: list[Evidence]
    data_origin: DataOrigin

class MatchHistory(BaseModel):
    eligible_count: int
    sanitary_adjustment_count: int
    mean_adjustment_uf: float | None
    evidence: list[Evidence]

class MatchExclusion(BaseModel):
    historical_project_id: str
    reason: str

class SanitaryRecord(BaseModel):
    id: str
    obra: str
    hallazgo: str
    riesgo: Literal["alto", "medio", "bajo"]
    costo_ajuste_uf: float
    evidence: Evidence

class MatchOutput(AgentOutput):
    agent: Literal["match"]
    evaluation_id: str
    project_id: str
    version: int
    version_id: str
    matches: list[MatchResult]
    history_summary: MatchHistory | None
    sanitary_records: list[SanitaryRecord]
    excluded: list[MatchExclusion]
```

El top 3 es una vista. `history_summary` usa todos los comparables elegibles y enlaza los antecedentes. Si faltan comparables, publicar `matches=[]`, `sanitary_records=[]` y `history_summary=null`, con motivo en `summary`. Los costos históricos motivan una revisión de la versión vigente.

La API calcula el ranking sobre la ficha activa o sobre la revisión indicada por `version_id` (`03_backend/data/match_proyecto.py`). Excluye las otras tipologías y pondera tipología (30%), superficie total (25%), pisos (15%), comuna (15%) y materialidad (15%). Un atributo ausente en cualquiera de las dos fichas no suma ni resta: el puntaje usa los pesos disponibles y `confidence` registra esa cobertura. Quedan fuera los proyectos bajo el umbral de similitud 0,6. Sin modelo de texto, `text_score` es igual al puntaje por atributos.

La evaluación devuelve los tres primeros comparables. La traza `GET /agent-runs/{evaluation_id}-match` guarda en `input` la ficha evaluada (con su `version_id`) y en `output.detail` el resultado de Match: comparables, exclusiones, resumen sanitario y plazos comparables.
## 6. Evaluación, alternativas, revisión y eventos

```python
class Evaluation(BaseModel):
    id: str
    project_id: str
    version: int
    previous_evaluation_id: str | None
    status: ProjectStatus
    status_reason: str            # regla que fijó el estado
    findings: list[Finding]
    matches: list[MatchResult]
    totals: Impact                # costo y plazo consolidados
    contradictions: list[str]
    created_at: str
    finished_at: str | None

class OfferMetrics(BaseModel):
    area_extra_m2: float
    costo_extra_uf: float | None
    plazo_extra_dias: int | None
    margen_ratio: float | None
    holgura_uf: float | None
    status: Literal["incumple", "pendiente", "apta_revision"]
    evidence: list[Evidence]
    data_origin: DataOrigin

class Alternative(BaseModel):
    id: str
    evaluation_id: str
    title: str                    # "+1 piso en vez de +2"
    changes: list[ParamChange]
    impact: Impact
    compliance: dict[str, ComplianceStatus]   # {"altura": "cumple", ...}
    risks: list[str]
    evaluated_by: list[AgentName]
    selected: bool = False
    offer_metrics: OfferMetrics | None = None

class HumanReview(BaseModel):
    id: str
    evaluation_id: str
    alternative_id: str | None
    reviewer: str                 # cargo, no datos personales en la demo
    decision: Literal["aprobada", "rechazada", "requiere_cambios"]
    comment: str | None

class ExternalClosure(BaseModel):
    segment_id: str | None
    start_day: int               # día >= 1 del programa, inclusivo
    end_day: int                 # >= start_day, inclusivo
    evidence: Evidence

class Event(BaseModel):
    id: str
    project_id: str
    type: Literal["document_uploaded", "version_created", "change_requested", "external_event", "regulatory_update", "periodic_check"]
    source: Literal["usuario", "sistema", "integracion", "simulado"]
    payload: dict
    relevant: bool | None = None
    relevance_reason: str | None = None
    created_at: str
    handled_at: str | None = None

class AgentRunTrace(BaseModel):
    id: str
    evaluation_id: str
    agent: AgentName
    activation_reason: str
    model: str | None
    replay: bool
    input_hash: str
    tokens_in: int | None
    tokens_out: int | None
    latency_ms: int | None
    status: Literal["running", "ok", "partial", "failed"]
    error: str | None
```

El aviso vial se envía como `ExternalClosure` en `Event.payload`. La coincidencia de tramo y solapamiento de fechas activan el recálculo. Si falta el tramo, se abre una consulta sin modificar la estimación. Una corrección usa un nuevo id de evento y conserva el informe anterior. Se preserva `approved_version_id` hasta la aprobación humana. El borrador `supplier_draft` queda pendiente de revisión del equipo.

## 7. Endpoints REST

Base `http://localhost:8000/api`. OpenAPI en `/docs`. Errores con `{"error": {"code", "message", "details"}}`.

| Método | Ruta | Cuerpo / parámetros | Respuesta | Tarea |
|---|---|---|---|---|
| GET | `/health` | — | `{status, db, llm_mode: live\|replay}` | API-01 |
| POST | `/projects` | `{name, typology, comuna}` | `Project` | API-02 |
| GET | `/projects` · `/projects/{id}` | — | lista / detalle con estado y última evaluación | API-02 |
| POST | `/projects/{id}/documents` | multipart `file`, `doc_key` | `Document` (nueva versión si cambia el hash) | API-02 |
| POST | `/projects/{id}/ingest` | — | `202 {version}`; extrae `ProjectSheet` | API-02 |
| GET | `/projects/{id}/versions` | — | `ProjectVersion[]` | API-02 |
| GET | `/projects/{id}/versions/{a}/diff/{b}` | — | `ChangeSet` | API-02 |
| GET | `/projects/{id}/matches` | `k=3`, `version_id?` | `MatchResult[]` ordenado por similitud de la ficha solicitada. Usa la ficha activa por defecto | API-02 / INT-02 |
| POST | `/projects/{id}/evaluations` | `{version?}` | `202 {evaluation_id}` | API-03 |
| GET | `/evaluations/{id}` | — | `Evaluation` | API-03 |
| GET | `/evaluations/{id}/stream` | header `Last-Event-ID` | SSE (ver §8) | API-03 |
| GET | `/agent-runs/{id}` | — | `AgentRunTrace` + entrada/salida | API-03 |
| POST | `/projects/{id}/change-requests` | `{changes: ParamChange[], reason, offer_constraints?}` | `202 {version, evaluation_id, impact_plan}` | API-04 |
| GET | `/evaluations/{id}/alternatives` | — | `Alternative[]` | API-04 |
| POST | `/alternatives/{id}/select` | `{reviewer}` | `Evaluation` en `pendiente_validacion` | API-04 |
| POST | `/evaluations/{id}/reviews` | `HumanReview` sin id; `comment` obligatorio si `decision` es `rechazada` o `requiere_cambios` (si falta, `422`) | `HumanReview` con `version_id`, `previous_approved_version_id` y `created_at` | API-04 |
| GET | `/projects/{id}/reviews` | — | `{approved_version_id, reviews: HumanReview[]}`: quién decidió qué, sobre qué versión y cuándo | API-04 |
| GET | `/projects/{id}/closure/storage` | `acopio_uf` (0–5000), `alternative_id=B` | `{metrics, reference, max_acopio_uf, verdict, action, query, inputs, formula}`. `verdict`: `revisar_con_equipo`, `limite_exacto` o `pedir_otra_alternativa`. `query` es la consulta a la oficina técnica (`null` si hay holgura). `inputs` trae cada dato con su fuente y `reference`, el cálculo con el primer acopio del caso (300 UF) para compararlo con el nuevo | Control en vivo del PDF, p. 19 |
| GET | `/projects/{id}/documents` | — | `[{id, label, present}]` (por ahora solo `plano_sanitario`) | Prueba en vivo del PDF, p. 11 |
| PUT | `/projects/{id}/documents/{doc}` | `{present: bool}` | `202 {document_id, present, evaluation_id}`. Reevalúa la última versión; sin plano, la evaluación agrega un hallazgo `missing_info` de `engineering` con `needs[]` y emite `agent_skipped` | Prueba en vivo del PDF, p. 11 |
| POST | `/projects/{id}/documents/upload` | multipart `file` (XLSX o PDF de hasta 10 MiB), `revision?` (por defecto `rev_A`), `fecha?` (ISO YYYY-MM-DD, por defecto el día UTC), `data_origin?` (por defecto `sintetico`) | `200` con la ficha versionada, faltantes, historial y `fallback`. Si falla la extracción, `fallback: true` y `aviso` explican el uso de la ficha del mock | DATA-06 |
| POST | `/projects/{id}/documents/extract` | multipart `file` (un archivo XLSX o PDF de hasta 10 MiB), `revision?`, `fecha?`, `data_origin?` (`sintetico`, `simulado` o `real`; igual para todo el expediente) | `200` con `archivo`, `estado` (`leido`, `sin_datos`, `sin_lectura` o `repetido`), `campos` extraídos del archivo con su ubicación, `partidas`, `conflictos` con archivos anteriores y `en_cola`. Se llama una vez por archivo; no cambia la ficha. `422` si se supera el máximo de 12 archivos o se mezclan orígenes | DATA-06 |
| GET | `/projects/{id}/documents/staged` | — | `200` con los archivos leídos que esperan unirse | DATA-06 |
| POST | `/projects/{id}/documents/commit` | — | `200` con la ficha versionada que une los archivos en cola (gana el primer archivo que trae cada dato; las listas se suman y las partidas se acumulan), `archivos` y `conflictos`. La versión anterior se conserva. `409` si la cola está vacía | DATA-06 |
| POST | `/projects/{id}/documents/staged/clear` | — | `200` y la cola vacía. El reinicio de la demo también la vacía | DATA-06 |
| POST | `/ingest/preview` | multipart `files` (hasta 12; se leen XLSX y PDF de hasta 10 MiB), `data_origin?` (por defecto `sintetico`; `historico` lee una obra pasada y admite `comparar_con`), `contexto?` (`creacion` o `expediente`), `proyecto?` (nombre), `otros?` (nombres de archivos no enviados a lectura) | `200` con `campos` (`{campo: {valor, fuente: {archivo, ubicacion}}}`, solo los que traen valor), `partidas_presupuesto` y `archivos` (`leido`, `sin_lectura` o `sin_datos`, cada uno con `problemas[]`: `{nivel, donde, texto, correccion}` con `nivel` `error` o `aviso`) y `correo` (`{estado: en_cola, grupo}` o `{estado: desactivado}`; ver feedback en AGENTE_CORREO.md). No guarda nada: el asistente de nuevo proyecto muestra la propuesta para validarla | DATA-06 |
| POST | `/notify/caso` | `{proyecto_id, proyecto, caso, inicio, descripcion, estado, tema?, motivo?, pasos[]?, origen}`; `estado` es `ok`, `blocked` o `missing` y `origen`, `agente` o `reglas` | `202` con `{estado: en_cola, grupo}` o `{estado: desactivado}`. Correo de feedback del caso revisado, uno por `proyecto_id`, `caso` e `inicio` (`MAIL_FEEDBACK=1`) | Correo |
| POST | `/notify/informe` | `{evento: {tipo, at, clave?, archivos[]}, proyecto: {id, nombre, comuna?, version?}, evaluacion: {completa, error?, at?, huella, estado_expediente?, madurez?, documentos, sin_lectura[], agentes[], activados[]?, verificacion_completa}, hallazgos[], casos: {abiertos[], cerrados[]}, cambios?, auditoria[], estado?}`; `tipo` es `creacion`, `drive`, `correccion`, `documentos` o `reevaluacion` | `202` con `{correo, estado, asunto, clave}`. Informe consolidado con PDF: la API recalcula `estado` con las reglas de la app y no repite el correo para la misma `clave` (`MAIL_FEEDBACK=1`) | Correo |
| GET | `/projects/{id}/sheet` | `version_id?` | `200` con la ficha vigente o la revisión indicada, `campos_faltantes[]` e `historial_correcciones[]`. `404` si la revisión indicada no existe | DATA-06 |
| POST | `/projects/{id}/sheet/corrections` | `{campo, nuevo_valor, responsable, motivo, version_id?}` | `201` con una nueva revisión de la ficha y el historial actualizado. `409` si el `version_id` enviado quedó desactualizado. `422` si el campo o valor es inválido | DATA-06 |
| POST | `/projects/{id}/deliberations` | `{costo_acopio_uf=0, estrategia=anticipar_acopio, semanas_cierre=[]}` (`null` usa el cierre conocido) | `202 {deliberation_id}`. La mesa de cinco especialistas discute A–D; ver «Deliberación entre agentes» | Deliberación |
| GET | `/deliberations/{id}` | — | `{status, escenario, result}`. `result` trae `ganadora`, `mas_cercana`, `ranking`, `reformulaciones`, `totalmente_viable`, `aplicar_sin_aprobacion`, `advertencias`, `modificaciones`, `tareas_humanas`, `borradores`, `lecciones_consideradas`, `transcripcion` y `cierre` | Deliberación |
| GET | `/deliberations/{id}/stream` | header `Last-Event-ID` | SSE: `round_started`, `turn_started`, `turn` (agente, ronda, posturas, mensaje), `closing`, `result` o `error` | Deliberación |
| POST | `/deliberations/{id}/apply` | `{responsable}` | Aplica juntos los cambios `propuesta` (opción no totalmente viable o con lección) | Deliberación |
| POST | `/deliberations/{id}/modifications/{n}/apply` | `{responsable}` | Aplica un cambio propuesto | Deliberación |
| POST | `/deliberations/{id}/modifications/{n}/report` | `{responsable, reporte, revertir=true}` | `201 {modificacion, leccion}`. El agente explica su equivocación (`equivocacion`, `causa`, `leccion`) y revierte juntos los cambios de esa mesa. `409` si el cambio no está aplicado | Mejora continua |
| GET | `/lessons` | — | Lecciones guardadas en `.groundzero/lecciones.json` (`LESSONS_FILE`), que sobreviven al reinicio | Mejora continua |
| POST | `/ag-ui/deliberacion` | `RunAgentInput` de AG-UI; `state.escenario` o `forwardedProps.escenario` con los campos del escenario | Stream AG-UI para CopilotKit: `RUN_STARTED`, un `STEP` por ronda, un `TEXT_MESSAGE_*` por intervención con `name` = especialista (y «Orquestador» al cierre), `STATE_SNAPSHOT` con el resultado y `RUN_FINISHED` | CopilotKit |
| GET | `/projects/{id}/events` | — | `Event[]` (timeline) | API-04 |
| POST | `/events/external` | `Event` sin id (simulado en la demo) | `202 {evaluation_id?}` | API-04 / EXT-01 |
| POST | `/monitor/tick` | — | fuerza `periodic_check` | AGT-16 (P1) |
| POST | `/demo/reset` | — | estado inicial determinista | API-05 |
| GET | `/evaluations/{id}/report.md` | — | informe Markdown | API-06 (P1) |

### Deliberación entre agentes

Arquitectura, Normativa, Ingeniería, Costos y Plazos revisan A–D con la misma versión (PDF pp. 12–13). Cada postura (`apoya`, `condiciona` u `objeta`) la calcula el código con los agentes de dominio. El modelo redacta cada intervención y el código la rechaza si contradice los hechos. En la segunda ronda, Arquitectura responde a las objeciones de Normativa: reformula A como B y Normativa la verifica. El orquestador aplica la regla del PDF: descarta las opciones con objeciones y elige el mayor margen y, si empatan, el menor plazo.

- **Totalmente viable.** Gana una opción sin objeciones, sin tareas bloqueantes y sin el límite exacto de margen (350 UF). Los agentes corrigen la ficha sin pedir aprobación (`pisos`, `superficie_planta_m2`, `altura_m` y `superficie_total_m2`) usando la misma corrección de la ficha, con responsable «Agente Arquitectura». La versión aprobada pasa a la nueva revisión. Cada cambio guarda `archivo`, `campo`, `valor_anterior`, `valor_nuevo`, `version_id` y `version_anterior_id`.
- **Requiere a una persona.** Lo que ningún agente puede hacer (planos, CIP, cálculo estructural, cotizaciones o programa) va en `tareas_humanas` con `archivo`, `ubicacion`, `cambio`, `responsable` y `bloqueante`. Sin ganadora, las tareas salen de `mas_cercana` y la bloqueante dice qué falta. Por ejemplo, con 375 UF: «bajar el costo en 25 UF o renegociar el precio».
- **Mejora continua.** Si una persona reporta un cambio aplicado como error, el agente explica su equivocación y la causa, revierte el grupo y guarda una lección. La próxima mesa recibe la lección y ya no aplica sola ese campo: lo deja `propuesta` con `requiere_confirmacion: true`.

### Ficha de expediente

La ficha versionada conserva los campos de `ProjectVersion` y agrega `campos_faltantes` e `historial_correcciones` fuera de `sheet`. La ficha activa se evalúa con `version: 1` y la evaluación guarda el `version_id` exacto. Cada carga o corrección nueva reemplaza la ficha activa y deja la revisión anterior disponible por su identificador original. El respaldo se activa automáticamente si el archivo no se puede procesar o se puede forzar con `INGEST_FALLBACK=1`. Las revisiones y el historial se conservan durante la sesión de la API y se borran al reiniciar o al ejecutar `POST /api/demo/reset`.

- **XLSX.** Usa encabezados con campos del contrato (`pisos`, `altura_m`, `location.zona_prc`) o filas `campo` y `valor`. Las partidas usan `code`, `name`, `unit`, `qty` y `unit_cost_uf`; también se aceptan `código`, `partida`, `unidad`, `cantidad` y `precio_unitario_uf`.
- **PDF digital.** Usa un campo por línea con `campo: valor` o `campo = valor`. Por ejemplo, `Pisos: 4` y `Altura: 12 m`. Los PDF de imagen requieren una versión con texto seleccionable.
- **Evidencia.** Cada campo extraído tiene `source_type: document`, `ref: archivo@revisión`, `locator` de página o celda y `data_origin`. La fecha de la fila prevalece si está disponible. Los parámetros escalares ausentes se entregan como `null` y se listan en `campos_faltantes`. Los datos de identificación obligatorios que falten se completan desde el mock, con referencia al fixture.
- **Correcciones.** `campo` admite claves como `altura_m`, `location.zona_prc` o `budget_items.0.unit_cost_uf`. Cada entrada del historial conserva campo, valor anterior, valor nuevo, responsable, motivo, fecha UTC y los IDs de revisión anterior y nueva. `field_evidence` conserva el documento de origen y agrega la referencia a la corrección.

## 8. Eventos SSE (`/evaluations/{id}/stream`)

Cada mensaje: `id: <secuencia>`, `event: <tipo>`, `data: <JSON>`.

| `event` | `data` |
|---|---|
| `evaluation_started` | `{evaluation_id, version, mode: "initial"\|"reevaluation"}` |
| `impact_plan` | `ImpactPlan` (solo reevaluaciones) |
| `agent_started` | `{agent, agent_run_id, reason}` |
| `agent_progress` | `{agent, message}` (opcional) |
| `agent_finished` | `{agent, agent_run_id, status, findings_count, latency_ms}` |
| `agent_skipped` | `{agent, reason}` |
| `consolidated` | `{status, status_reason, totals}` |
| `alternatives_ready` | `{count}` |
| `evaluation_finished` | `{evaluation_id, status}` |
| `error` | `{code, message, agent?}` |

El servidor guarda los eventos por evaluación para reenviar desde `Last-Event-ID`. Fallback del cliente: polling a `GET /evaluations/{id}` cada 1 s.

## 9. Contratos entre personas

| Contrato | Lo produce | Lo consume | Listo según plan P0 |
|---|---|---|---|
| `ProjectVersion`, `AgentInput` y `MatchOutput` | Vicho + Camilo + Lucho (CORE-01/03) | Agentes, API y frontend | H2,25 (M0) |
| Tipos TypeScript + mocks | Lucho (CORE-04) | Lucho (frontend) | ≈H2,8 |
| `ProjectSheet` del proyecto demo | Javi (DATA-05) | Camilo (ingesta, agentes) | ≈H5 |
| Reglas de zona con cita | Javi (NORM-01) | Camilo (NORM-02) | ≈H6 |
| `ddg.yaml` y `ImpactPlan` | Lucho (AGT-04/05) | Camilo (agentes), Lucho (cadena causal en la interfaz) | ≈H8,8 (grafo) y ≈H10,3 (propagación) |
| Endpoints + SSE | Vicho (API-01…05) | Lucho (web y orquestador) | ≈H9,5 (API-01…03) y ≈H16 (API-04) |
| Caché de replay | Camilo (AGT-02) | todos (demo) | ≈H21,3 |
