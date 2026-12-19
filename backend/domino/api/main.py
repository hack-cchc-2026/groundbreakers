import asyncio
from dataclasses import dataclass, field
from datetime import datetime, timezone
from hashlib import sha256
import json
import os
from time import monotonic
from typing import Annotated, Literal
from uuid import uuid4

from fastapi import APIRouter, FastAPI, Header, HTTPException, Query
from fastapi.exceptions import RequestValidationError
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse, StreamingResponse
from pydantic import BaseModel, Field, model_validator
from starlette.exceptions import HTTPException as StarletteHTTPException

from ..llm import ProviderError, explain, replay_enabled
from .demo import DESIGN_FIELDS, alternatives, closure_impact, load_case, project_versions, regulatory_finding

app = FastAPI(title="Dominó · API de demo", version="0.1.0")
app.add_middleware(
    CORSMiddleware,
    allow_origins=[
        origin.strip()
        for origin in os.getenv(
            "DOMINO_WEB_ORIGINS", "http://localhost:5173,http://127.0.0.1:5173"
        ).split(",")
        if origin.strip()
    ],
    allow_methods=["GET", "POST"],
    allow_headers=["Content-Type", "Last-Event-ID"],
)
api = APIRouter(prefix="/api")


def now() -> str:
    return datetime.now(timezone.utc).isoformat()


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
        self.runs: dict[str, Run] = {}
        self.timeline: list[dict] = []
        self.selected: dict[str, str] = {}
        self.reviews: list[dict] = []
        self.approved_version_id = self.fixture["approved_version_id"]
        return self.project()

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


def not_found(item: str) -> HTTPException:
    return HTTPException(404, f"No existe {item} en la demo.")


def require_project(project_id: str) -> None:
    if project_id != state.project()["id"]:
        raise not_found("el proyecto")


def version_by_id(identifier: int | str) -> dict:
    for version in state.versions:
        if str(identifier) in (str(version["version"]), version["version_id"]):
            return version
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


@api.get("/projects/{project_id}/matches")
async def matches(project_id: str, k: Annotated[int, Query(ge=0)] = 3):
    require_project(project_id)
    return state.fixture["match_output"]["matches"][:k]


class EvaluationRequest(BaseModel):
    version: int = Field(default=1, ge=1)


async def finish_evaluation(run: Run, version: dict, fixture: dict, dataset: dict) -> None:
    evaluation = run.result
    evaluation_id = evaluation["id"]
    baseline = version["version"] == fixture["project_version"]["version"]
    replay = replay_enabled()
    run.emit("evaluation_started", {
        "evaluation_id": evaluation_id, "version": version["version"],
        "mode": "initial" if baseline else "reevaluation",
    })
    if "impact_plan" in evaluation:
        run.emit("impact_plan", evaluation["impact_plan"])
    if baseline:
        match = fixture["match_output"]
        evaluation["matches"] = match["matches"]
        evaluation["findings"] = match["findings"].copy()
        run.emit("agent_skipped", {"agent": "match", "reason": "Se cargaron los comparables del contrato de demo."})
    else:
        run.emit("agent_skipped", {"agent": "match", "reason": "Fixture de Match disponible para la ficha base."})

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
    explanation = {"summary": finding["detail"]}
    if not replay:
        try:
            explanation = await asyncio.to_thread(explain, [finding])
        except ProviderError as error:
            trace["error"] = str(error)
            run.emit("error", {"code": "llm_unavailable", "message": str(error), "agent": "regulatory"})
    for key in ("model", "tokens_in", "tokens_out"):
        trace[key] = explanation.get(key)
    trace.update(
        status="partial" if trace["error"] else "ok",
        latency_ms=round((monotonic() - start) * 1000),
        output={"agent": "regulatory", "agent_run_id": run_id, "findings": [finding], **explanation},
    )
    trace["output"]["status"] = trace["status"]
    run.emit("agent_finished", {
        "agent": "regulatory", "agent_run_id": run_id, "status": trace["status"],
        "findings_count": 1, "latency_ms": trace["latency_ms"],
    })

    evaluation.update(
        status="info_insuficiente",
        status_reason="La zona y el CIP del predio quedan pendientes de confirmación.",
        finished_at=now(),
    )
    run.emit("consolidated", {key: evaluation[key] for key in ("status", "status_reason", "totals")})
    if version["version"] == fixture["revisions"][1]["version"]:
        run.emit("alternatives_ready", {"count": len(fixture["case_inputs"]["alternatives"])})
    run.emit("evaluation_finished", {"evaluation_id": evaluation_id, "status": evaluation["status"]})


def start_evaluation(version: dict) -> str:
    evaluation_id = str(uuid4())
    previous = next(reversed(state.runs), None)
    run = Run({
        "id": evaluation_id, "project_id": version["project_id"], "version": version["version"],
        "previous_evaluation_id": previous, "status": "evaluando",
        "status_reason": "Evaluación de demo en curso.", "findings": [], "matches": [], "totals": {},
        "contradictions": [], "created_at": now(), "finished_at": None,
    })
    state.runs[evaluation_id] = run
    task = asyncio.create_task(finish_evaluation(run, version, state.fixture, state.dataset))
    TASKS.add(task)
    task.add_done_callback(TASKS.discard)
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
    before: float
    after: float


class ChangeRequest(BaseModel):
    changes: list[Change]
    reason: str | None = None


@api.post("/projects/{project_id}/change-requests", status_code=202)
async def request_change(project_id: str, request: ChangeRequest):
    require_project(project_id)
    first, proposed, *_ = state.versions
    first_floors = first["sheet"]["pisos"]
    proposed_floors = proposed["sheet"]["pisos"]
    if request.changes != [Change(param="pisos", before=first_floors, after=proposed_floors)]:
        raise HTTPException(422, "La demo admite la solicitud de pasar de 4 a 6 pisos.")
    changeset = version_diff(first, proposed)
    changeset["reason"] = request.reason
    affected = [
        {"node": change["param"], "before": change["before"], "after": change["after"],
         "path": ["pisos", change["param"]]}
        for change in changeset["changes"] if change["param"] != "pisos"
    ]
    impact_plan = {
        "changeset": changeset, "affected": affected,
        "activations": [
            {"agent": "regulatory", "reason": "Cambio de pisos y altura.", "watched": ["pisos", "altura_m"]},
        ],
        "skipped": [
            {"agent": "match", "reason": "Match precargado solo para la ficha base.", "watched": []},
        ],
    }
    evaluation_id = start_evaluation(proposed)
    state.runs[evaluation_id].result["impact_plan"] = impact_plan
    append_event(project_id, "change_requested", "usuario", {"evaluation_id": evaluation_id, **changeset})
    return {"version": proposed["version"], "evaluation_id": evaluation_id, "impact_plan": impact_plan}


@api.get("/evaluations/{evaluation_id}/alternatives")
async def evaluation_alternatives(evaluation_id: str):
    result = run_by_id(evaluation_id).result
    proposal = state.versions[1]
    if not result["finished_at"] or result["version"] != proposal["version"]:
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
    comment: str | None = None


@api.post("/evaluations/{evaluation_id}/reviews", status_code=201)
async def review(evaluation_id: str, request: ReviewRequest):
    result = run_by_id(evaluation_id).result
    selected = state.selected.get(evaluation_id)
    if selected is None or request.alternative_id != selected:
        raise HTTPException(409, "Selecciona la alternativa antes de registrar la revisión.")
    if request.evaluation_id not in (None, evaluation_id):
        raise HTTPException(422, "El identificador de evaluación debe coincidir con la ruta.")
    item = {**request.model_dump(), "id": str(uuid4()), "evaluation_id": evaluation_id}
    state.reviews.append(item)
    append_event(result["project_id"], "external_event", "usuario", {"action": "review", **item})
    if request.decision == "aprobada":
        scenario_id = selected.rsplit("-", 1)[1]
        scenario = next(item for item in state.fixture["case_inputs"]["alternatives"] if item["id"] == scenario_id)
        state.approved_version_id = scenario["version_id"]
        result.update(status="monitoreo", status_reason="Alternativa aprobada por revisión humana en la demo.")
    else:
        result.update(status="requiere_correcciones", status_reason="La revisión humana pidió corregir la propuesta.")
    return item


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
    return event


@api.post("/events/external", status_code=202)
async def external_event(request: ClosureEvent):
    require_project(request.project_id)
    closure = request.payload.model_dump()
    impact = closure_impact(state.fixture, closure)
    evaluation_id = None
    if impact["relevant"]:
        evaluation_id = start_evaluation(state.versions[2])
    event = append_event(
        request.project_id, request.type, request.source,
        {**closure, "impact": impact, "evaluation_id": evaluation_id},
        relevant=impact["relevant"], reason=impact["reason"],
    )
    return {"evaluation_id": evaluation_id, "event": event}


@api.get("/projects/{project_id}/events")
async def timeline(project_id: str):
    require_project(project_id)
    return state.timeline


app.include_router(api)
