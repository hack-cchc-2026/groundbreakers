import asyncio
from dataclasses import dataclass, field
import logging
from datetime import date, datetime, timezone
from hashlib import sha256
import json
import os
from pathlib import PureWindowsPath
from time import monotonic
from typing import Annotated, Literal
from uuid import uuid4

from fastapi import APIRouter, FastAPI, File, Form, Header, HTTPException, Query, UploadFile
from fastapi.exceptions import RequestValidationError
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse, StreamingResponse
from pydantic import BaseModel, ConfigDict, Field, StrictFloat, StrictInt, StrictStr, ValidationError, model_validator
from starlette.exceptions import HTTPException as StarletteHTTPException

from ..agent import service as agent
from ..agent.loop import Run as AgentRun
from ..agent.tasks import TASKS as AGENT_TASKS
from ..agent.tools import (ScenarioArgs, check_configuration, compare_alternatives, ConfigurationArgs, MarketArgs,
                           analyze_market, market_comunas, case as domain_case)
from ..kb import history as old_projects_store
from ..kb.snapshot import reload as reload_real_data, status as real_data_status
from data import agente_ingenieria, agente_plazos, match_proyecto
from ..notify import agent as mail_agent
from ..notify import feedback as mail_feedback
from ..notify import informe
from ..runtime.replay import enabled as replay_enabled
from ..runtime.router import describe as describe_models
from .demo import (DESIGN_FIELDS, alternatives, closure_impact, load_case, project_versions, regulatory_finding,
                   sanitary_pending_finding, storage_scenario, WITHDRAWABLE_DOCUMENTS)
from .file_feedback import diagnose, files_mail
from .ingestion import INGEST_EXTENSIONS, MAX_UPLOAD_BYTES, correct_sheet, extract_sheet, from_document, merge_sheets, preview_fields, sheet_response
from .workspace import router as workspace_router
from .audits import public_origin, router as audits_router
from .expediente_api import router as expediente_router
from ..notify.audit_report import pdf_report
from ..agent.project_review import ProjectReview, initial_review

log = logging.getLogger("groundzero.api")

app = FastAPI(title="GroundZero · API de demo", version="0.1.0")
app.add_middleware(
    CORSMiddleware,
    allow_origins=[
        origin.strip()
        for origin in os.getenv(
            "DOMINO_WEB_ORIGINS", "http://localhost:5173,http://127.0.0.1:5173"
        ).split(",")
        if origin.strip()
    ],
    allow_methods=["GET", "POST", "PUT"],
    allow_headers=["Authorization", "Content-Type", "Last-Event-ID"],
    expose_headers=["X-Expediente-Sha256", "X-Expediente-Revision"],
)
api = APIRouter(prefix="/api")


@api.post("/agent/project-review")
async def project_review(project: ProjectReview):
    return initial_review(project)


def now() -> str:
    return datetime.now(timezone.utc).isoformat()


def new_sheet_version_id() -> str:
    # ProjectVersion exige letras mayúsculas tras rev_. Se conserva la unicidad del UUID.
    return "rev_" + uuid4().hex.upper().translate(str.maketrans("0123456789", "GHIJKLMNOP"))


@dataclass
class Run:
    result: dict
    events: list[tuple[str, dict]] = field(default_factory=list)
    traces: dict[str, dict] = field(default_factory=dict)
    changed: asyncio.Event = field(default_factory=asyncio.Event)

    def emit(self, name: str, data: dict) -> None:
        self.events.append((name, data))
        self.changed.set()


class DemoState:
    def reset(self) -> dict:
        self.fixture, self.dataset = load_case()
        self.versions = project_versions(self.fixture)
        base = self.versions[0]
        self.sheets: dict[str, tuple[dict, list[dict], set[str]]] = {base["version_id"]: (base, [], set())}
        self.corrections: list[dict] = []
        self.upload_signature: tuple | None = None
        # Archivos del expediente leídos uno por uno, a la espera de unirse en una sola ficha.
        self.staged: list[dict] = []
        self.runs: dict[str, Run] = {}
        self.timeline: list[dict] = []
        self.selected: dict[str, str] = {}
        self.reviews: list[dict] = []
        self.jobs: dict[str, dict] = {}
        self.withdrawn: set[str] = set()
        self.approved_version_id = self.fixture["approved_version_id"]
        return self.project()

    def activate_sheet(self, sheet: dict, version_id: str, created_at: str, missing: set[str]) -> dict:
        version = {**self.fixture["project_version"], "sheet": sheet,
                   "version_id": version_id, "created_at": created_at}
        self.versions[0] = version
        self.sheets[version_id] = (version, self.corrections.copy(), missing)
        return sheet_response(*self.sheets[version_id])

    def current_sheet(self) -> dict:
        return sheet_response(*self.sheets[self.versions[0]["version_id"]])

    def project(self) -> dict:
        base = self.versions[0]
        return {
            "id": base["project_id"],
            "name": base["sheet"]["name"],
            "comuna": base["sheet"]["location"]["comuna"],
            "typology": base["sheet"]["typology"],
            "approved_version_id": self.approved_version_id,
            "data_origin": base["sheet"]["data_origin"],
        }


state = DemoState()
state.reset()
TASKS: set[asyncio.Task] = set()


def background(coroutine) -> asyncio.Task:
    task = asyncio.get_running_loop().create_task(coroutine)
    TASKS.add(task)
    task.add_done_callback(TASKS.discard)
    return task


def notify(event_id: str, kind: str, payload: dict, relevant: bool | None = None) -> None:
    """Despacho automático de correos (MAIL_AUTO=1). Nunca bloquea ni rompe la API."""
    if not mail_agent.enabled():
        return

    async def send():
        try:
            await asyncio.to_thread(mail_agent.dispatch, event_id, kind, payload, relevant)
        except Exception:  # el correo es secundario: se registra y la demo sigue
            log.exception("Falló el despacho automático del evento %s", event_id)

    background(send())


async def send_feedback(key: str, kind: str, subject: str, body: str, attachment=None) -> dict:
    """Correo de feedback (MAIL_FEEDBACK=1) en segundo plano: la respuesta de la API no espera al envío."""
    if not mail_feedback.enabled():
        return {"estado": "desactivado"}
    if mail_feedback.synchronous():
        record = await asyncio.to_thread(mail_feedback.send, key, kind, subject, body, attachment)
        if record.get("sent"):
            return {"estado": "enviado", "grupo": mail_feedback.group()}
        log.warning("No salió el correo de feedback %s: %s", key, record.get("error"))
        return {"estado": "error", "grupo": mail_feedback.group(), "detalle": record.get("error") or "No se envió."}

    async def send():
        try:
            record = await asyncio.to_thread(mail_feedback.send, key, kind, subject, body, attachment)
            if record.get("error"):
                log.warning("No salió el correo de feedback %s: %s", key, record["error"])
        except Exception:  # el correo es secundario: se registra y la API sigue
            log.exception("Falló el correo de feedback %s", key)

    previous = mail_feedback.last_error()
    background(send())
    return {"estado": "en_cola", "grupo": mail_feedback.group(), **({"ultimo_error": previous} if previous else {})}


async def mail_files(context: str, project: str | None, report: list[dict], fields: dict, budget_items: int,
               digests: list[str], others: list[str] = ()) -> dict:
    """Feedback de una subida de archivos: un correo por contenido subido (repetir la misma subida no lo repite)."""
    if not mail_feedback.enabled():
        return {"estado": "desactivado"}
    key = sha256(json.dumps([context, project, sorted(digests), [r["archivo"] for r in report], sorted(others)],
                            ensure_ascii=False).encode()).hexdigest()[:32]
    subject, detail = files_mail(project, context, report, fields, budget_items, list(others))
    count = len(report) + len(others)
    warnings = sum(1 for entry in report if entry.get("problemas") or entry["estado"] != "leido") + len(others)
    summary = f"Revisamos {count} archivos. {warnings} requieren revisión. Consulta el PDF adjunto."
    attachment = pdf_report("Revisión del expediente", summary, [("Detalle por archivo", detail.splitlines(), None)])
    return await send_feedback("feedback:archivos:" + key, "feedback_archivos", subject, summary, attachment)


def checked(problems: list[dict], sheet: dict, filename: str) -> list[dict]:
    """Quita los errores de datos que la lectura sí encontró en el archivo (por ejemplo, láminas leídas por formato)."""
    read = {key for key in preview_fields(sheet, filename) if from_document(sheet, key)}
    return [item for item in problems if not (item["nivel"] == "error" and (
        item.get("campo") in read or item.get("campo") == "*" and read))]


def start_job(task_name: str, work, *args) -> str:
    """Ejecuta una tarea compleja del agente en segundo plano y deja su resultado consultable."""
    job_id = str(uuid4())
    job = {"id": job_id, "task": task_name, "tier": AGENT_TASKS[task_name].tier, "status": "running",
           "output": None, "trace": None, "created_at": now(), "finished_at": None}
    state.jobs[job_id] = job

    async def execute():
        try:
            result: AgentRun = await asyncio.to_thread(work, *args)
            job.update(status=result.status, output=result.output, trace=result.trace())
        except Exception as error:  # una falla del agente no debe tumbar la demo
            log.exception("Falló la tarea %s", task_name)
            job.update(status="error", trace={"errors": [str(error)]})
        job["finished_at"] = now()

    background(execute())
    return job_id


def not_found(item: str) -> HTTPException:
    return HTTPException(404, f"No existe {item} en la demo.")


def require_project(project_id: str) -> None:
    if project_id != state.project()["id"]:
        raise not_found("el proyecto")


def version_by_id(identifier: int | str) -> dict:
    for version in state.versions:
        if str(identifier) in (str(version["version"]), version["version_id"]):
            return version
    if identifier in state.sheets:
        return state.sheets[identifier][0]
    raise not_found("la versión")


def run_by_id(evaluation_id: str) -> Run:
    if evaluation_id not in state.runs:
        raise not_found("la evaluación")
    return state.runs[evaluation_id]


@app.exception_handler(StarletteHTTPException)
async def http_error(request, error):
    return JSONResponse(
        {"error": {"code": f"http_{error.status_code}", "message": error.detail, "details": []}},
        status_code=error.status_code,
        headers=error.headers,
    )


@app.exception_handler(RequestValidationError)
async def invalid_request(request, error):
    details = [{"field": list(item["loc"]), "message": item["msg"]} for item in error.errors()]
    return JSONResponse(
        {"error": {"code": "invalid_request", "message": "Revisa los campos indicados.", "details": details}},
        status_code=422,
    )


@api.get("/health")
async def health():
    return {"status": "ok", "db": "demo_en_memoria", "llm_mode": "replay" if replay_enabled() else "live", "version": app.version}


@api.get("/agent/status")
async def agent_status():
    return {
        "llm_mode": "replay" if replay_enabled() else "live",
        "models": describe_models(),
        "tasks": [{"name": task.name, "tier": task.tier, "description": task.description} for task in AGENT_TASKS.values()],
        "mail_auto": mail_agent.enabled(),
        "examples": agent.DEMO_TEXTS,
    }


@api.post("/demo/reset")
async def reset():
    return state.reset()


@api.get("/demo/providencia")
async def dataset():
    return state.dataset


@api.get("/projects")
async def projects():
    return [state.project()]


@api.get("/projects/{project_id}")
async def project(project_id: str):
    require_project(project_id)
    project = state.project()
    last = next(reversed(state.runs.values()), None)
    return {
        **project,
        "status": last.result["status"] if last else "ingestado",
        "latest_evaluation_id": last.result["id"] if last else None,
    }


@api.get("/projects/{project_id}/versions")
async def versions(project_id: str):
    require_project(project_id)
    return state.versions


@api.get("/projects/{project_id}/versions/{first}/diff/{second}")
async def diff(project_id: str, first: str, second: str):
    require_project(project_id)
    return version_diff(version_by_id(first), version_by_id(second))


def version_diff(first: dict, second: dict) -> dict:
    return {
        "project_id": first["project_id"],
        "from_version": first["version"],
        "to_version": second["version"],
        "changes": [
            {"param": item, "before": first["sheet"][item], "after": second["sheet"][item]}
            for item in DESIGN_FIELDS if first["sheet"][item] != second["sheet"][item]
        ],
        "reason": None,
        "requested_by": None,
        "offer_constraints": state.fixture["agent_input"]["offer_constraints"],
    }


def old_projects(project_id: str) -> list[dict]:
    """Proyectos antiguos de la constructora: los sintéticos de la demo y los subidos como histórico (Neon)."""
    seed = match_proyecto.semilla_demo(state.dataset, state.fixture["match_output"]["sanitary_records"])
    uploaded, _ = old_projects_store.records(project_id)
    return seed + uploaded


@api.get("/projects/{project_id}/matches")
async def matches(project_id: str, k: Annotated[int, Query(ge=0)] = 3, version_id: str | None = None):
    """Ranking sobre la ficha activa o sobre la revisión indicada por `version_id` (INT-02)."""
    require_project(project_id)
    version = version_by_id(version_id) if version_id is not None else state.versions[0]
    history = await asyncio.to_thread(old_projects, project_id)
    return match_proyecto.ejecutar(version["sheet"], history, k=k)["matches"]


@api.get("/projects/{project_id}/history")
async def project_history(project_id: str):
    """Proyectos antiguos que usa Match, con su origen."""
    require_project(project_id)
    seed = match_proyecto.semilla_demo(state.dataset, state.fixture["match_output"]["sanitary_records"])
    uploaded, stored_in = await asyncio.to_thread(old_projects_store.records, project_id)
    return {"demo": seed, "subidos": uploaded, "subidos_guardados_en": stored_in, "total": len(seed) + len(uploaded)}


@api.post("/projects/{project_id}/history/{record_id}/remove")
async def remove_history(project_id: str, record_id: str):
    require_project(project_id)
    if not await asyncio.to_thread(old_projects_store.remove, project_id, record_id):
        raise not_found("el proyecto antiguo")
    return {"removed": record_id}


def rule_finding(version: dict, agent: str, index: int, item: dict, evidence: list[dict], origin: str) -> dict:
    """Hallazgo del contrato a partir de una regla de dominio (sin modelo)."""
    return {
        "id": f"{version['version_id']}-{agent}-{index}", "agent": agent, "kind": item["kind"], "severity": item["severity"],
        "title": item["title"], "detail": item["detail"], "target": item.get("target"),
        "compliance": item.get("compliance"), "evidence": evidence, "data_origin": origin, "confidence": 1.0,
        "requires_human": True, **({"needs": item["needs"]} if item.get("needs") else {}),
    }


def rule_agent(run: Run, evaluation: dict, agent: str, reason: str, version: dict, compute) -> list[dict]:
    """Corre un agente de reglas con los mismos eventos y traza que un agente con modelo."""
    run_id = f"{evaluation['id']}-{agent}"
    run.emit("agent_started", {"agent": agent, "agent_run_id": run_id, "reason": reason})
    start = monotonic()
    output, findings = compute()
    run.traces[run_id] = {
        "id": run_id, "evaluation_id": evaluation["id"], "agent": agent, "activation_reason": reason, "status": "ok",
        "model": None, "replay": False, "input_hash": sha256(json.dumps(version, sort_keys=True).encode()).hexdigest(),
        "tokens_in": None, "tokens_out": None, "latency_ms": round((monotonic() - start) * 1000), "error": None,
        "input": version, "output": {"agent": agent, "agent_run_id": run_id, "findings": findings, "detail": output,
                                     "status": "ok"},
    }
    run.emit("agent_finished", {"agent": agent, "agent_run_id": run_id, "status": "ok",
                                "findings_count": len(findings), "latency_ms": run.traces[run_id]["latency_ms"]})
    return findings


def present_documents(sheet: dict) -> set[str]:
    return set(sheet.get("documentos_presentes") or []) | {key for key in WITHDRAWABLE_DOCUMENTS if key not in state.withdrawn}


class EvaluationRequest(BaseModel):
    version: int = Field(default=1, ge=1)


async def finish_evaluation(run: Run, version: dict, fixture: dict, dataset: dict, origin: str) -> None:
    evaluation = run.result
    evaluation_id = evaluation["id"]
    baseline = version["version"] == fixture["project_version"]["version"]
    mode = "initial" if baseline else "reevaluation"
    replay = replay_enabled()
    run.emit("evaluation_started", {"evaluation_id": evaluation_id, "version": version["version"], "mode": mode})
    if "impact_plan" in evaluation:
        run.emit("impact_plan", evaluation["impact_plan"])
    sheet = version["sheet"]
    history = await asyncio.to_thread(old_projects, version["project_id"])
    match = match_proyecto.ejecutar(sheet, history)

    run_id = f"{evaluation_id}-regulatory"
    reason = "Comparar la ficha con los límites generales EA5 del ejercicio."
    trace = {
        "id": run_id, "evaluation_id": evaluation_id, "agent": "regulatory",
        "activation_reason": reason, "status": "running", "model": None,
        "replay": replay, "input_hash": sha256(json.dumps(version, sort_keys=True).encode()).hexdigest(),
        "tokens_in": None, "tokens_out": None, "latency_ms": None, "error": None,
        "input": version, "output": None,
    }
    run.traces[run_id] = trace
    run.emit("agent_started", {"agent": "regulatory", "agent_run_id": run_id, "reason": reason})
    start = monotonic()
    finding = regulatory_finding(version, dataset)
    evaluation["findings"].append(finding)
    if not match["activo"]:
        run.emit("agent_skipped", {"agent": "match", "reason": match["motivo"]})
    else:
        evaluation["matches"] = match["matches"]
        evaluation["match_history"] = match["history_summary"]
        evaluation["findings"] += rule_agent(
            run, evaluation, "match", f"Comparar la ficha con {len(history)} proyectos antiguos.", version,
            lambda: (match, [rule_finding(version, "match", index, item, item["evidence"], item["data_origin"])
                             for index, item in enumerate(match["findings"])]))

    base_sheet = fixture["project_version"]["sheet"] if not baseline else None
    engineering = agente_ingenieria.evaluar({**sheet, "documentos_presentes": sorted(present_documents(sheet))},
                                            base_sheet, state.withdrawn)
    engineering_evidence = sheet["field_evidence"].get("documentos_presentes", [])
    engineering_findings = [rule_finding(version, "engineering", index, item, engineering_evidence, sheet["data_origin"])
                            for index, item in enumerate(engineering["hallazgos"])]
    if "plano_sanitario" in state.withdrawn:
        engineering_findings.append(sanitary_pending_finding(version, match["history_summary"]))
    evaluation["findings"] += rule_agent(
        run, evaluation, "engineering", "Revisar las etapas de ingeniería del expediente.", version,
        lambda: (engineering, engineering_findings))

    schedule = agente_plazos.evaluar(sheet, fixture["case_inputs"]["constraints"], fixture["case_inputs"]["alternatives"],
                                     match["plazos_comparables"])
    schedule_evidence = (sheet["field_evidence"].get("plazo_dias")
                         or [fixture["agent_input"]["offer_constraints"]["evidence"]])
    evaluation["findings"] += rule_agent(
        run, evaluation, "cost_schedule", "Comparar los plazos del expediente con lo que acepta el mandante.", version,
        lambda: (schedule, [rule_finding(version, "cost_schedule", index, item, schedule_evidence, sheet["data_origin"])
                            for index, item in enumerate(schedule["hallazgos"])]))
    status, status_reason = agent.consolidate(evaluation["findings"], dataset)
    summary = await asyncio.to_thread(agent.summarize_evaluation, version, evaluation["findings"], status_reason)
    if summary.status == "fallback" and not replay:
        trace["error"] = " ".join(summary.errors) or "El agente no entregó un resumen válido."
        run.emit("error", {"code": "llm_unavailable", "message": trace["error"], "agent": "regulatory"})
    trace.update(
        status="partial" if trace["error"] else "ok",
        model=summary.model, provider=summary.provider, source=summary.source,
        tokens_in=summary.tokens_in or None, tokens_out=summary.tokens_out or None,
        latency_ms=round((monotonic() - start) * 1000),
        output={
            "agent": "regulatory", "agent_run_id": run_id, "findings": [finding],
            "summary": summary.output["resumen"], "pending": summary.output["pendientes"],
            "requires_human": summary.output["requiere_revision_humana"],
        },
        agent=summary.trace(),
    )
    trace["output"]["status"] = trace["status"]
    run.emit("agent_finished", {
        "agent": "regulatory", "agent_run_id": run_id, "status": trace["status"],
        "findings_count": 1, "latency_ms": trace["latency_ms"],
    })

    evaluation.update(status=status, status_reason=status_reason, summary=trace["output"]["summary"],
                      summary_agent=trace["agent"])
    if not baseline:
        plan = evaluation.get("impact_plan")
        request = agent.solution_request(fixture["case_inputs"]["constraints"], plan["changeset"]["changes"] if plan else None)
        evaluation["agent_jobs"] = {"solution": start_job("proponer_solucion", agent.propose_solution, request)}
    evaluation["finished_at"] = now()
    run.emit("consolidated", {key: evaluation[key] for key in ("status", "status_reason", "totals")})
    if not baseline:
        run.emit("alternatives_ready", {"count": len(fixture["case_inputs"]["alternatives"])})
    run.emit("evaluation_finished", {"evaluation_id": evaluation_id, "status": evaluation["status"]})
    notify(f"{evaluation_id}:finished", "evaluation_finished",
           {"mode": mode, "origin": origin, "status": status, "version": version["version"]})


def start_evaluation(version: dict, origin: str = "request") -> str:
    evaluation_id = str(uuid4())
    previous = next(reversed(state.runs), None)
    run = Run({
        "id": evaluation_id, "project_id": version["project_id"], "version": version["version"],
        "version_id": version["version_id"],
        "previous_evaluation_id": previous, "status": "evaluando",
        "status_reason": "Evaluación de demo en curso.", "findings": [], "matches": [], "totals": {},
        "contradictions": [], "created_at": now(), "finished_at": None,
    })
    state.runs[evaluation_id] = run
    background(finish_evaluation(run, version, state.fixture, state.dataset, origin))
    return evaluation_id


@api.post("/projects/{project_id}/evaluations", status_code=202)
async def evaluate(project_id: str, payload: EvaluationRequest | None = None):
    require_project(project_id)
    version = version_by_id(payload.version if payload else 1)
    return {"evaluation_id": start_evaluation(version)}


@api.get("/evaluations/{evaluation_id}")
async def evaluation(evaluation_id: str):
    return run_by_id(evaluation_id).result


@api.get("/agent-runs/{run_id}")
async def agent_run(run_id: str):
    for run in state.runs.values():
        if run_id in run.traces:
            return run.traces[run_id]
    raise not_found("la ejecución del agente")


@api.get("/evaluations/{evaluation_id}/stream", response_class=StreamingResponse,
         responses={200: {"content": {"text/event-stream": {}}}, 204: {"description": "Finalizado"}})
async def stream(evaluation_id: str, last_event_id: Annotated[int, Header(ge=0)] = 0):
    run = run_by_id(evaluation_id)
    if last_event_id > len(run.events):
        raise HTTPException(400, "Last-Event-ID no existe en esta evaluación.")

    async def messages():
        cursor = last_event_id
        while True:
            run.changed.clear()
            while cursor < len(run.events):
                event, data = run.events[cursor]
                cursor += 1
                yield f"id: {cursor}\nevent: {event}\ndata: {json.dumps(data, ensure_ascii=False)}\n\n"
            if run.result["finished_at"]:
                return
            try:
                await asyncio.wait_for(run.changed.wait(), timeout=10)
            except TimeoutError:
                yield ": keepalive\n\n"

    if run.result["finished_at"] and last_event_id == len(run.events):
        return StreamingResponse(iter(()), status_code=204)
    return StreamingResponse(
        messages(), media_type="text/event-stream",
        headers={"Cache-Control": "no-cache", "X-Accel-Buffering": "no"},
    )


class Change(BaseModel):
    param: str
    before: float | None
    after: float


class ChangeRequest(BaseModel):
    changes: list[Change] = Field(default_factory=list)
    reason: str | None = None
    text: str | None = Field(default=None, max_length=1000, description="Solicitud en lenguaje natural; el agente la interpreta.")

    @model_validator(mode="after")
    def needs_content(self):
        if not self.changes and not (self.text and self.text.strip()):
            raise ValueError("Indica los cambios o describe la solicitud en texto.")
        return self


WATCHED = {
    "regulatory": ("pisos", "altura_m"),
}


def changes_from_intent(intent: dict, base: dict) -> list[Change]:
    changes = []
    for param in ("pisos", "superficie_planta_m2"):
        if intent.get(param) is not None and intent[param] != base[param]:
            changes.append(Change(param=param, before=base[param], after=intent[param]))
    return changes


def version_for(changes: list[Change]) -> dict | None:
    """La versión de la demo cuyos cambios respecto de la base son los pedidos."""
    base = state.versions[0]["sheet"]
    requested = {item.param: item for item in changes}
    if any(item.before != base.get(item.param) for item in changes):
        return None
    for version in state.versions[1:]:
        sheet = version["sheet"]
        if all(sheet.get(param) == item.after for param, item in requested.items()) and all(
            sheet[param] == base[param] for param in ("pisos", "superficie_planta_m2") if param not in requested
        ):
            return version
    return None


@api.post("/projects/{project_id}/change-requests", status_code=202)
async def request_change(project_id: str, request: ChangeRequest):
    require_project(project_id)
    first = state.versions[0]
    changes, interpretation = request.changes, None
    if not changes:
        reading = await asyncio.to_thread(agent.interpret_change, request.text, first["sheet"])
        interpretation = {**reading.output, "agent": reading.trace()}
        if reading.output["tipo"] != "cambio_geometria":
            raise HTTPException(422, reading.output.get("pregunta") or (
                "La solicitud no fija pisos ni planta. Usa /api/agent/solutions para buscar la mejor alternativa."
            ))
        changes = changes_from_intent(reading.output, first["sheet"])
    proposed = version_for(changes)
    if proposed is None:
        available = "; ".join(
            f"{item['sheet']['pisos']} pisos con {item['sheet']['superficie_planta_m2']} m² de planta"
            for item in state.versions[1:]
        )
        detail = f"La demo tiene versiones para: {available}."
        geometry = {item.param: int(item.after) for item in changes}
        floors = geometry.get("pisos", first["sheet"]["pisos"])
        area = geometry.get("superficie_planta_m2", first["sheet"]["superficie_planta_m2"])
        try:
            configuration = ConfigurationArgs(pisos=floors, superficie_planta_m2=area)
        except ValidationError:
            configuration = None
        if configuration is not None:
            check = check_configuration(configuration)
            detail += " " + " ".join(check["observaciones"] or ["La configuración pedida requiere cotización."])
        raise HTTPException(422, detail)
    changeset = version_diff(first, proposed)
    changeset["reason"] = request.reason or (interpretation or {}).get("motivo")
    affected = [
        {"node": change["param"], "before": change["before"], "after": change["after"],
         "path": [next(iter(requested.param for requested in changes)), change["param"]]}
        for change in changeset["changes"] if change["param"] not in {item.param for item in changes}
    ]
    changed = {item["param"] for item in changeset["changes"]}
    impact_plan = {
        "changeset": changeset, "affected": affected,
        "activations": [
            {"agent": name, "reason": "Cambio de " + " y ".join(sorted(changed & set(fields))) + ".",
             "watched": list(fields)}
            for name, fields in WATCHED.items() if changed & set(fields)
        ],
        "skipped": [
            {"agent": "match", "reason": "Match precargado solo para la ficha base.", "watched": []},
        ],
    }
    evaluation_id = start_evaluation(proposed)
    state.runs[evaluation_id].result["impact_plan"] = impact_plan
    append_event(project_id, "change_requested", "usuario", {"evaluation_id": evaluation_id, **changeset})
    response = {"version": proposed["version"], "evaluation_id": evaluation_id, "impact_plan": impact_plan}
    if interpretation:
        response["interpretation"] = interpretation
    return response


@api.get("/evaluations/{evaluation_id}/alternatives")
async def evaluation_alternatives(evaluation_id: str):
    result = run_by_id(evaluation_id).result
    if not result["finished_at"] or result["version"] == state.versions[0]["version"]:
        return []
    choices = alternatives(state.fixture, evaluation_id)
    for choice in choices:
        choice["selected"] = choice["id"] == state.selected.get(evaluation_id)
    return choices


class SelectRequest(BaseModel):
    reviewer: str = Field(min_length=1, max_length=100)


@api.post("/alternatives/{alternative_id}/select")
async def select(alternative_id: str, request: SelectRequest):
    evaluation_id, _, _ = alternative_id.rpartition("-")
    choices = await evaluation_alternatives(evaluation_id)
    choice = next((item for item in choices if item["id"] == alternative_id), None)
    if choice is None:
        raise not_found("la alternativa")
    if choice["offer_metrics"]["status"] == "incumple":
        raise HTTPException(409, "La alternativa incumple las condiciones del ejercicio.")
    result = run_by_id(evaluation_id).result
    state.selected[evaluation_id] = alternative_id
    result.update(status="pendiente_validacion", status_reason="Alternativa seleccionada para revisión humana.")
    append_event(result["project_id"], "external_event", "usuario", {
        "action": "alternative_selected", "alternative_id": alternative_id, "reviewer": request.reviewer,
    })
    return result


class ReviewRequest(SelectRequest):
    evaluation_id: str | None = None
    alternative_id: str | None = None
    decision: Literal["aprobada", "rechazada", "requiere_cambios"]
    comment: str | None = Field(default=None, max_length=1000)

    @model_validator(mode="after")
    def justify(self):
        if self.decision != "aprobada" and not (self.comment or "").strip():
            raise ValueError("Explica el motivo al rechazar o pedir cambios.")
        return self


@api.post("/evaluations/{evaluation_id}/reviews", status_code=201)
async def review(evaluation_id: str, request: ReviewRequest):
    result = run_by_id(evaluation_id).result
    selected = state.selected.get(evaluation_id)
    if selected is None or request.alternative_id != selected:
        raise HTTPException(409, "Selecciona la alternativa antes de registrar la revisión.")
    if request.evaluation_id not in (None, evaluation_id):
        raise HTTPException(422, "El identificador de evaluación debe coincidir con la ruta.")
    scenario_id = selected.rsplit("-", 1)[1]
    scenario = next(item for item in state.fixture["case_inputs"]["alternatives"] if item["id"] == scenario_id)
    item = {**request.model_dump(), "id": str(uuid4()), "evaluation_id": evaluation_id,
            "version_id": scenario["version_id"], "previous_approved_version_id": state.approved_version_id,
            "created_at": now()}
    state.reviews.append(item)
    append_event(result["project_id"], "external_event", "usuario", {"action": "review", **item})
    if request.decision == "aprobada":
        state.approved_version_id = scenario["version_id"]
        result.update(status="monitoreo", status_reason="Alternativa aprobada por revisión humana en la demo.")
    else:
        result.update(status="requiere_correcciones", status_reason="La revisión humana pidió corregir la propuesta.")
    return item


@api.get("/projects/{project_id}/reviews")
async def project_reviews(project_id: str):
    """Decisiones humanas registradas: quién decidió qué, sobre qué versión y cuándo."""
    require_project(project_id)
    return {"approved_version_id": state.approved_version_id, "reviews": state.reviews}


class DocumentRequest(BaseModel):
    present: bool


@api.get("/projects/{project_id}/documents")
async def project_documents(project_id: str):
    require_project(project_id)
    return [{"id": key, "label": label, "present": key not in state.withdrawn}
            for key, label in WITHDRAWABLE_DOCUMENTS.items()]


@api.post("/projects/{project_id}/documents/upload")
async def upload_document(
    project_id: str,
    file: Annotated[UploadFile, File()],
    revision: Annotated[str, Form(pattern=r"^[\w.-]{1,64}$")] = "rev_A",
    fecha: Annotated[date | None, Form()] = None,
    data_origin: Annotated[Literal["sintetico", "simulado", "real", "historico"], Form()] = "sintetico",
):
    require_project(project_id)
    if data_origin == "historico":
        return await save_history(project_id, [file], revision, fecha)
    session = state.sheets
    previous = state.versions[0]
    baseline = state.fixture["project_version"]
    filename = PureWindowsPath(file.filename or "").name
    document_date = fecha or datetime.now(timezone.utc).date()
    try:
        if os.getenv("INGEST_FALLBACK") == "1":
            raise ValueError("La demo está configurada para usar la ficha de respaldo.")
        if PureWindowsPath(filename).suffix.lower() not in INGEST_EXTENSIONS:
            raise ValueError("Sube un archivo XLSX, XLSM o PDF.")
        content = await file.read(MAX_UPLOAD_BYTES + 1)
        if len(content) > MAX_UPLOAD_BYTES:
            raise ValueError("El expediente supera los 10 MiB.")
        signature = (filename, revision, document_date, data_origin, sha256(content).hexdigest())
        if session is state.sheets and signature == state.upload_signature:
            return {**state.current_sheet(), "fallback": False}
        sheet, missing = await asyncio.to_thread(
            extract_sheet, content, filename, revision, document_date, data_origin, baseline["sheet"],
        )
    except (ValueError, OSError) as error:
        if session is not state.sheets or previous is not state.versions[0]:
            raise HTTPException(409, "La ficha cambió durante la carga. Vuelve a intentarlo.") from error
        state.versions[0] = baseline
        state.upload_signature = None
        message = str(error) if isinstance(error, ValueError) else "No se pudo procesar el archivo."
        return {**state.current_sheet(), "fallback": True, "aviso": message}

    if session is not state.sheets:
        raise HTTPException(409, "La demo se reinició durante la carga.")
    if signature == state.upload_signature:
        return {**state.current_sheet(), "fallback": False}
    if previous is not state.versions[0]:
        raise HTTPException(409, "La ficha cambió durante la carga. Vuelve a intentarlo.")
    response = state.activate_sheet(sheet, new_sheet_version_id(), now(), missing)
    state.upload_signature = signature
    return {**response, "fallback": False}


PREVIEW_MAX_FILES = 12
TOO_BIG = {"nivel": "error", "donde": "Todo el documento", "texto": "Supera los 10 MiB, el máximo que lee el agente.",
           "correccion": "Sube la ficha o el cuadro resumen en un archivo aparte, sin planos."}
FileName = Annotated[str, Field(min_length=1, max_length=200)]
StagedOrigin = Literal["sintetico", "simulado", "real"]


def staged_parts() -> list[tuple[dict, set[str], str]]:
    return [(item["sheet"], item["missing"], item["archivo"]) for item in state.staged]


def staged_report(item: dict) -> dict:
    return {key: item[key] for key in ("id", "archivo", "estado", "campos", "partidas", "conflictos", "data_origin")}


@api.post("/projects/{project_id}/documents/extract")
async def extract_document(
    project_id: str,
    file: Annotated[UploadFile, File()],
    revision: Annotated[str, Form(pattern=r"^[\w.-]{1,64}$")] = "rev_A",
    fecha: Annotated[date | None, Form()] = None,
    data_origin: Annotated[StagedOrigin, Form()] = "sintetico",
):
    """Lee un archivo del expediente y lo deja en cola. Se llama una vez por archivo; la ficha se crea al confirmar."""
    require_project(project_id)
    session = state.sheets
    filename = PureWindowsPath(file.filename or "").name
    project = state.project()["name"]

    async def reply(entry: dict, digests: list[str], sheet: dict | None = None) -> dict:
        report = {key: entry[key] for key in ("archivo", "estado", "detalle", "campos", "partidas", "problemas") if key in entry}
        if isinstance(report.get("campos"), dict):
            report["campos"] = len(report["campos"])
        fields = preview_fields(sheet, filename) if sheet else {}
        fields = {key: value for key, value in fields.items() if from_document(sheet, key)}
        return {**entry, "correo": await mail_files("expediente", project, [report], fields,
                                              report.get("partidas", 0), digests)}

    if PureWindowsPath(filename).suffix.lower() not in {".xlsx", ".pdf"}:
        return await reply({"archivo": filename, "estado": "sin_lectura", "detalle": "Por ahora solo se leen archivos XLSX y PDF."},
                     [filename])
    if len(state.staged) >= PREVIEW_MAX_FILES:
        raise HTTPException(422, f"Un expediente admite hasta {PREVIEW_MAX_FILES} archivos.")
    if state.staged and state.staged[0]["data_origin"] != data_origin:
        raise HTTPException(422, "Todos los archivos del expediente deben tener el mismo origen de datos.")
    content = await file.read(MAX_UPLOAD_BYTES + 1)
    if len(content) > MAX_UPLOAD_BYTES:
        return await reply({"archivo": filename, "estado": "sin_lectura", "detalle": "El archivo supera los 10 MiB.",
                      "problemas": [TOO_BIG]}, [sha256(content).hexdigest()])
    digest = sha256(content).hexdigest()
    if any(item["sha256"] == digest for item in state.staged):
        return {"archivo": filename, "estado": "repetido", "detalle": "Este archivo ya está en el expediente."}
    document_date = fecha or datetime.now(timezone.utc).date()
    try:
        sheet, missing = await asyncio.to_thread(
            extract_sheet, content, filename, revision, document_date, data_origin, state.fixture["project_version"]["sheet"],
        )
    except (ValueError, OSError) as error:
        detail = str(error) if isinstance(error, ValueError) else "No se pudo procesar el archivo."
        return await reply({"archivo": filename, "estado": "sin_datos", "detalle": detail,
                      "problemas": await asyncio.to_thread(diagnose, content, filename)}, [digest])
    if session is not state.sheets:
        raise HTTPException(409, "La demo se reinició durante la lectura.")
    item = {"id": digest[:12], "archivo": filename, "sha256": digest, "estado": "leido", "data_origin": data_origin,
            "sheet": sheet, "missing": missing,
            # Solo lo que salió del archivo: la identidad que rellena el mock no cuenta como dato extraído.
            "campos": {key: value for key, value in preview_fields(sheet, filename).items() if from_document(sheet, key)},
            "partidas": len(sheet["budget_items"])}
    _, _, conflicts = merge_sheets([*staged_parts(), (sheet, missing, filename)])
    item["conflictos"] = [conflict for conflict in conflicts if conflict["archivo"] == filename]
    state.staged.append(item)
    problems = checked(await asyncio.to_thread(diagnose, content, filename), sheet, filename)
    return await reply({**staged_report(item), "en_cola": len(state.staged), "problemas": problems}, [digest], sheet)


@api.get("/projects/{project_id}/documents/staged")
async def staged_documents(project_id: str):
    require_project(project_id)
    return [staged_report(item) for item in state.staged]


@api.post("/projects/{project_id}/documents/staged/clear")
async def clear_staged(project_id: str):
    require_project(project_id)
    state.staged = []
    return {"en_cola": 0}


@api.post("/projects/{project_id}/documents/commit")
async def commit_documents(project_id: str):
    """Une los archivos en cola en una sola ficha versionada. La versión anterior se conserva."""
    require_project(project_id)
    if not state.staged:
        raise HTTPException(409, "Sube y lee al menos un archivo antes de crear la ficha.")
    sheet, missing, conflicts = merge_sheets(staged_parts())
    files = [item["archivo"] for item in state.staged]
    response = state.activate_sheet(sheet, new_sheet_version_id(), now(), missing)
    state.staged = []
    state.upload_signature = None
    return {**response, "archivos": files, "conflictos": conflicts, "fallback": False}


class MatchBase(BaseModel):
    typology: str | None = None
    comuna: str | None = None
    pisos: int | None = Field(default=None, gt=0)
    superficie_total_m2: float | None = Field(default=None, gt=0, allow_inf_nan=False)
    materialidad: list[str] | None = None


@api.post("/ingest/preview")
async def preview_ingest(
    files: Annotated[list[UploadFile], File()],
    data_origin: Annotated[Literal["sintetico", "simulado", "real", "historico"], Form()] = "sintetico",
    comparar_con: Annotated[str | None, Form(max_length=8192)] = None,
    proyecto: Annotated[str | None, Form(max_length=120)] = None,
    contexto: Annotated[Literal["creacion", "expediente", "sincronizacion"], Form()] = "creacion",
    otros: Annotated[list[FileName], Form(max_length=50)] = [],
    enviar_feedback: Annotated[bool, Form()] = True,
):
    """Lectura sin persistencia, también para el historial privado del asistente.

    Cada archivo trae sus `problemas` y cómo corregirlos. Con MAIL_FEEDBACK=1 ese feedback sale por correo, salvo
    en el historial y en la sincronización de Drive. `otros` son archivos que el navegador no envió a lectura (otros formatos o más de 10 MiB).
    """
    result = await read_dossier(files, data_origin)
    digests = result.pop("_digests")
    if data_origin != "historico" and contexto != "sincronizacion" and enviar_feedback:
        result["correo"] = await mail_files(contexto, proyecto, result["archivos"], result["campos"],
                                      result["partidas_presupuesto"], digests, otros)
    if comparar_con and result.get("historico"):
        try:
            base = MatchBase.model_validate_json(comparar_con)
        except ValidationError as error:
            raise HTTPException(422, "Revisa los datos del proyecto actual.") from error
        sheet = {**base.model_dump(), "location": {"comuna": base.comuna}}
        result["comparacion"] = match_proyecto.ejecutar(sheet, [result["historico"]])
    return result


@api.post("/projects/{project_id}/history/import")
async def save_history(
    project_id: str,
    files: Annotated[list[UploadFile], File()],
    revision: Annotated[str, Form(pattern=r"^[\w.-]{1,64}$")] = "rev_A",
    fecha: Annotated[date | None, Form()] = None,
):
    """Una obra por expediente. No altera la ficha activa ni su cola de documentos."""
    require_project(project_id)
    result = await read_dossier(files, "historico", revision, fecha)
    result.pop("_digests")
    record = result.get("historico")
    if not record:
        raise HTTPException(422, "Falta una ficha histórica con nombre, tipología y superficie o pisos.")
    failed = [r["archivo"] for r in result["archivos"] if r["estado"] not in ("leido", "repetido")]
    if failed:
        raise HTTPException(422, "Revisa los archivos sin lectura antes de guardar: " + ", ".join(failed))
    stored_in = await asyncio.to_thread(old_projects_store.add, project_id, record)
    return {"historico": record, "guardado_en": stored_in, "campos_faltantes": result["campos_faltantes"]}


class CaseFeedback(BaseModel):
    model_config = ConfigDict(str_strip_whitespace=True, extra="forbid")

    proyecto_id: str = Field(min_length=1, max_length=80)
    proyecto: str = Field(min_length=1, max_length=120)
    caso: int = Field(ge=1, le=100000)
    inicio: int = Field(ge=0)
    descripcion: str = Field(min_length=1, max_length=900)
    estado: Literal["ok", "blocked", "missing"]
    tema: str | None = Field(default=None, max_length=80)
    motivo: str = Field(default="", max_length=2000)
    pasos: list[Annotated[str, Field(min_length=1, max_length=300)]] = Field(default=[], max_length=12)
    origen: Literal["agente", "reglas"]


@api.post("/notify/caso", status_code=202)
async def case_feedback(body: CaseFeedback):
    """Correo de feedback cuando termina la revisión de un caso (MAIL_FEEDBACK=1). Uno por caso y evaluación."""
    subject, text = mail_feedback.case_mail(body.model_dump())
    key = sha256(f"{body.proyecto_id}|{body.caso}|{body.inicio}".encode()).hexdigest()[:32]
    summary = f"El caso {body.caso} de {body.proyecto} quedó como: {mail_feedback.OUTCOMES[body.estado]}. Consulta el informe adjunto."
    attachment = pdf_report(f"Caso {body.caso} — {body.proyecto}", summary, [("Resultado de la revisión", text.splitlines(), None)])
    return await send_feedback("feedback:caso:" + key, "feedback_caso", subject, summary, attachment)


@api.post("/notify/informe", status_code=202)
async def consolidated_report(report: informe.Informe):
    """Informe consolidado del proyecto (MAIL_FEEDBACK=1), con el PDF adjunto.

    La app lo envía cuando terminó la evaluación del expediente y concilió los casos. No vuelve a ejecutar agentes:
    redacta asunto, cuerpo y PDF desde el mismo informe. Un correo por proyecto, versión, evaluación y evento.
    """
    rendered = await asyncio.to_thread(informe.render, report, public_origin())
    if report.estado and report.estado != rendered["estado"]:
        log.warning("El estado del informe de la app (%s) no coincide con el derivado (%s).", report.estado, rendered["estado"])
    mail = await send_feedback("feedback:informe:" + rendered["clave"], "feedback_informe", rendered["asunto"],
                               rendered["cuerpo"], rendered["adjunto"])
    return {"correo": mail, "estado": rendered["estado"], "asunto": rendered["asunto"], "clave": rendered["clave"]}


async def read_dossier(files, data_origin, revision="rev_A", fecha=None):
    if len(files) > PREVIEW_MAX_FILES:
        raise HTTPException(422, f"Sube hasta {PREVIEW_MAX_FILES} archivos a la vez.")
    today = fecha or datetime.now(timezone.utc).date()
    empty = {"location": {}, "data_origin": data_origin}
    fields: dict[str, dict] = {}
    report, parts, details, digests = [], [], {}, []
    seen = set()
    review = data_origin != "historico"  # el feedback revisa fichas de proyectos, no el historial
    for upload in files:
        filename = PureWindowsPath(upload.filename or "").name
        if PureWindowsPath(filename).suffix.lower() not in INGEST_EXTENSIONS:
            report.append({"archivo": filename, "estado": "sin_lectura", "detalle": "Por ahora solo se leen archivos XLSX, XLSM y PDF."})
            digests.append(filename)
            continue
        content = await upload.read(MAX_UPLOAD_BYTES + 1)
        digests.append(sha256(content).hexdigest())
        if len(content) > MAX_UPLOAD_BYTES:
            report.append({"archivo": filename, "estado": "sin_lectura", "detalle": "El archivo supera los 10 MiB.",
                           **({"problemas": [TOO_BIG]} if review else {})})
            continue
        digest = digests[-1]
        if digest in seen:
            report.append({"archivo": filename, "estado": "repetido", "detalle": "Contenido repetido."})
            continue
        seen.add(digest)
        extra = {}
        problems = await asyncio.to_thread(diagnose, content, filename) if review else None
        try:
            sheet, missing = await asyncio.to_thread(extract_sheet, content, filename, revision, today, data_origin,
                                                     empty, details=extra)
        except (ValueError, OSError) as error:
            detail = str(error) if isinstance(error, ValueError) else "No se pudo procesar el archivo."
            report.append({"archivo": filename, "estado": "sin_datos", "detalle": detail,
                           **({"problemas": problems} if review else {})})
            continue
        for key, value in extra.items():
            if key in details and value["valor"] != details[key]["valor"]:
                raise HTTPException(422, f"Los archivos difieren en {key}. Revisa las obras y revisiones seleccionadas.")
            details.setdefault(key, value)
        parts.append((sheet, missing, filename))
        count = len(sheet["budget_items"]) + sum(key.startswith("abono_") for key in extra)
        report.append({"archivo": filename, "estado": "leido", "campos": len(preview_fields(sheet, filename)),
                       "partidas": count, **({"problemas": checked(problems, sheet, filename)} if review else {})})
    result = {"campos": fields, "partidas_presupuesto": sum(r.get("partidas", 0) for r in report),
              "archivos": report, "data_origin": data_origin, "cambio": details, "_digests": digests}
    if not parts:
        return result
    merged, missing, conflicts = merge_sheets(parts)
    if any(c["campo"] in ("name", "location.comuna", "typology") for c in conflicts):
        raise HTTPException(422, "Los documentos corresponden a proyectos distintos. Sube una obra por vez.")
    if conflicts and data_origin == "historico":
        raise HTTPException(422, f"El historial tiene datos contradictorios en {conflicts[0]['campo']}. Revisa la revisión.")
    result["conflictos"] = conflicts
    for key, item in preview_fields(merged, "").items():
        source = from_document(merged, key)
        if source:
            item["fuente"]["archivo"] = source["ref"].rsplit("@", 1)[0]
            fields[key] = item
    result["faltantes"] = [e["nombre"] for e in agente_ingenieria.evaluar(merged)["etapas"]
                           if e["estado"] != "PRESENTE"]
    if data_origin == "historico" and "-A" in details.get("codigo", {}).get("valor", ""):
        raise HTTPException(422, "El expediente corresponde a una obra actual. Selecciona su cierre histórico.")
    if data_origin == "historico" and merged["name"] and merged["typology"] and (
            merged["pisos"] or merged["superficie_total_m2"]):
        # El mismo lote, incluso en otro orden, produce un único antecedente.
        digest = next(iter(seen)) if len(seen) == 1 else sha256("".join(sorted(seen)).encode()).hexdigest()
        source = from_document(merged, "superficie_total_m2") or from_document(merged, "pisos")
        record = match_proyecto.desde_ficha_subida(merged, "HU-" + digest[:10].upper(), source.get("date"))
        record["hallazgo"] = details.get("hallazgo", {}).get("valor")
        record["cambio"] = details
        record["archivos"] = [r["archivo"] for r in report if r["estado"] == "leido"]
        if "ajuste_sanitario_uf" in details:
            item = details["ajuste_sanitario_uf"]
            record["ajuste_sanitario_uf"] = item["valor"]
            origin = item["fuente"]
            record["evidence"] = {"source_type": "historical_project", "data_origin": "historico",
                                  "ref": origin["archivo"] + "@" + (origin.get("revision") or revision), "locator": origin["ubicacion"],
                                  "date": origin["fecha"] or record["fecha"]}
        result.update(historico=record, campos_faltantes=sorted(missing))
    return result


@api.get("/projects/{project_id}/sheet")
async def get_sheet(project_id: str, version_id: str | None = None):
    require_project(project_id)
    if version_id is None:
        return state.current_sheet()
    if version_id not in state.sheets:
        raise not_found("la versión de la ficha")
    return sheet_response(*state.sheets[version_id])


class SheetCorrection(BaseModel):
    model_config = ConfigDict(str_strip_whitespace=True, allow_inf_nan=False)

    campo: str = Field(min_length=1, max_length=100)
    nuevo_valor: StrictStr | StrictInt | StrictFloat | list[StrictStr] | None
    responsable: str = Field(min_length=1, max_length=100)
    motivo: str = Field(min_length=1, max_length=1000)
    version_id: str | None = None


@api.post("/projects/{project_id}/sheet/corrections", status_code=201)
async def correct_project_sheet(project_id: str, request: SheetCorrection):
    require_project(project_id)
    version = state.versions[0]
    if request.version_id not in (None, version["version_id"]):
        raise HTTPException(409, "La ficha cambió. Lee la versión vigente antes de corregirla.")
    timestamp, version_id = now(), new_sheet_version_id()
    try:
        sheet, entry, field_missing = correct_sheet(
            version, request.campo, request.nuevo_valor, request.responsable, request.motivo, timestamp, version_id,
        )
    except (ValueError, OverflowError) as error:
        raise HTTPException(422, str(error)) from error
    missing = state.sheets[version["version_id"]][2].copy()
    (missing.add if field_missing else missing.discard)(request.campo)
    state.corrections.append(entry)
    return state.activate_sheet(sheet, version_id, timestamp, missing)


@api.put("/projects/{project_id}/documents/{document_id}", status_code=202)
async def set_document(project_id: str, document_id: str, request: DocumentRequest):
    """Retira o repone un documento del expediente y reevalúa la última versión evaluada."""
    require_project(project_id)
    if document_id not in WITHDRAWABLE_DOCUMENTS:
        raise not_found("el documento")
    (state.withdrawn.discard if request.present else state.withdrawn.add)(document_id)
    last = next(reversed(state.runs.values()), None)
    version = version_by_id(last.result["version"] if last else 1)
    evaluation_id = start_evaluation(version, origin="document")
    append_event(project_id, "external_event", "usuario", {
        "action": "document_restored" if request.present else "document_withdrawn",
        "document_id": document_id, "evaluation_id": evaluation_id,
    })
    return {"document_id": document_id, "present": request.present, "evaluation_id": evaluation_id}


@api.get("/projects/{project_id}/closure/storage")
async def closure_storage(project_id: str, acopio_uf: int = Query(ge=0, le=5000), alternative_id: str = "B"):
    """Recalcula «anticipar y acopiar» con cualquier costo de acopio (control en vivo del jurado)."""
    require_project(project_id)
    if alternative_id not in {item["id"] for item in state.fixture["case_inputs"]["alternatives"]}:
        raise not_found("la alternativa")
    return storage_scenario(state.fixture, acopio_uf, alternative_id)


class Closure(BaseModel):
    segment_id: str | None
    start_day: int = Field(ge=1)
    end_day: int = Field(ge=1)
    evidence: dict

    @model_validator(mode="after")
    def check_dates(self):
        if self.end_day < self.start_day:
            raise ValueError("end_day debe ser igual o posterior a start_day.")
        return self


class ClosureEvent(BaseModel):
    project_id: str
    type: Literal["external_event"]
    source: Literal["simulado"]
    payload: Closure


def append_event(project_id: str, event_type: str, source: str, payload: dict, *,
                 relevant: bool | None = None, reason: str | None = None) -> dict:
    timestamp = now()
    event = {
        "id": str(uuid4()), "project_id": project_id, "type": event_type, "source": source,
        "payload": payload, "relevant": relevant, "relevance_reason": reason,
        "created_at": timestamp, "handled_at": timestamp,
    }
    state.timeline.append(event)
    notify(event["id"], event_type, payload, relevant)
    return event


@api.post("/events/external", status_code=202)
async def external_event(request: ClosureEvent):
    require_project(request.project_id)
    closure = request.payload.model_dump()
    impact = closure_impact(state.fixture, closure)
    evaluation_id = job_id = None
    if impact["relevant"]:
        evaluation_id = start_evaluation(state.versions[2], origin="closure")
    if impact["relevant"] is not False:
        job_id = start_job("responder_cierre_vial", agent.respond_to_closure, current_alternative(), closure,
                           state.fixture["case_inputs"]["logistics"])
    event = append_event(
        request.project_id, request.type, request.source,
        {**closure, "impact": impact, "evaluation_id": evaluation_id, "agent_job_id": job_id},
        relevant=impact["relevant"], reason=impact["reason"],
    )
    return {"evaluation_id": evaluation_id, "event": event, "agent_job_id": job_id}


def current_alternative() -> str:
    """La alternativa seleccionada más reciente o, si no hay, la que recomiendan los agentes de dominio."""
    for alternative_id in reversed(list(state.selected.values())):
        return alternative_id.rsplit("-", 1)[1]
    return compare_alternatives(ScenarioArgs(semanas_cierre=[]))["recomendacion_id"] or "B"


@api.get("/projects/{project_id}/events")
async def timeline(project_id: str):
    require_project(project_id)
    return state.timeline


class SolutionRequest(BaseModel):
    request: str | None = Field(default=None, max_length=1500, description="Solicitud del mandante; por defecto la del caso.")
    scenario: ScenarioArgs = Field(default_factory=ScenarioArgs)


@api.get("/agents/data-sources")
async def agents_data_sources():
    """Qué datos reales usa cada agente de dominio, de dónde salen y qué sigue simulado."""
    from data.agentes_dominio import verificar_suelo

    data = domain_case()
    sources = data["fuentes_datos"]["por_agente"]
    land = {item["id"]: verificar_suelo(item, data["ubicacion"]) for item in data["alternativas_ampliacion"]}
    return {
        "base_de_conocimiento": real_data_status(),
        "agentes": [{"agente": name, "datos_reales": items, "estado": "real" if items else "simulado"}
                    for name, items in sources.items()],
        "normativa": {"limite_base": data["ubicacion"]["limite_base"], "norma_real": data["ubicacion"].get("norma_real"),
                      "verificacion_suelo": land},
        "valor_uf": data.get("valor_uf"),
        "margen_minimo_pct": data["parametros_comerciales"]["margen_minimo_pct"],
    }


@api.post("/agents/data-sources/reload")
async def agents_data_sources_reload():
    """Vuelve a leer la base (después de `make kb-load`) sin reiniciar la API."""
    from ..agent import tools

    reload_real_data()
    tools._case.cache_clear()
    tools._market.cache_clear()
    return real_data_status()


@api.get("/market/comunas")
async def market_communes():
    return {"comunas": market_comunas(), "origen_datos": "sintetico"}


@api.get("/market")
async def market(
    comuna: str = "Providencia",
    alternative: Literal["A", "B", "C", "D"] = "B",
    storage_cost_uf: Annotated[int, Query(ge=0, le=5000)] = 0,
):
    """Agente de Mercado (P1): entorno, precios y topografía. No modifica la evaluación."""
    result = analyze_market(MarketArgs(comuna=comuna, alternativa_id=alternative, costo_acopio_uf=storage_cost_uf))
    if "error" in result:
        raise HTTPException(404, result["error"])
    return result


@api.post("/agent/solutions", status_code=202)
async def agent_solution(payload: SolutionRequest):
    text = payload.request or agent.solution_request(state.fixture["case_inputs"]["constraints"])
    return {"job_id": start_job("proponer_solucion", agent.propose_solution, text,
                                payload.scenario.model_dump(exclude_defaults=True))}


class ClosureQuery(BaseModel):
    closure: Closure
    alternative: Literal["A", "B", "C", "D"] | None = None


@api.post("/agent/closure-response", status_code=202)
async def agent_closure(payload: ClosureQuery):
    return {"job_id": start_job("responder_cierre_vial", agent.respond_to_closure,
                                payload.alternative or current_alternative(), payload.closure.model_dump(),
                                state.fixture["case_inputs"]["logistics"])}


class KnowledgeQuestion(BaseModel):
    question: str = Field(min_length=3, max_length=600, description="Pregunta normativa o de mercado.")
    comuna: Literal["Providencia"] = "Providencia"


@api.post("/agent/knowledge", status_code=202)
async def agent_knowledge(payload: KnowledgeQuestion):
    return {"job_id": start_job("consultar_conocimiento", agent.answer_question, payload.question, payload.comuna)}


@api.get("/agent/jobs/{job_id}")
async def agent_job(job_id: str):
    if job_id not in state.jobs:
        raise not_found("la tarea del agente")
    return state.jobs[job_id]


class TextRequest(BaseModel):
    text: str = Field(min_length=3, max_length=2000)


@api.post("/agent/interpret-change")
async def agent_interpret_change(payload: TextRequest):
    reading = await asyncio.to_thread(agent.interpret_change, payload.text, state.versions[0]["sheet"])
    changes = changes_from_intent(reading.output, state.versions[0]["sheet"])
    version = version_for(changes) if changes else None
    return {**reading.output, "changes": [item.model_dump() for item in changes],
            "version": version["version"] if version else None, "agent": reading.trace()}


@api.post("/agent/interpret-notice")
async def agent_interpret_notice(payload: TextRequest):
    logistics = state.fixture["case_inputs"]["logistics"]
    reading = await asyncio.to_thread(agent.interpret_notice, payload.text, logistics)
    return {**reading.output, "closure": agent.closure_from_notice(reading.output), "agent": reading.trace()}


app.include_router(api)
app.include_router(workspace_router)
app.include_router(audits_router)
app.include_router(expediente_router)

# Importado al final: las rutas de la deliberación usan el estado de este módulo.
from .deliberation import router as deliberation_router  # noqa: E402

app.include_router(deliberation_router)
