"""Rutas de la deliberación entre agentes, sus cambios en archivos y la mejora continua.

- `POST /api/projects/{id}/deliberations` inicia la mesa; `GET /api/deliberations/{id}` y `/stream` la siguen.
- Si la opción ganadora es totalmente viable, los agentes corrigen la ficha sin pedir aprobación y cada
  cambio queda con archivo, campo, valor anterior, valor nuevo y la revisión creada.
- `POST /api/deliberations/{id}/modifications/{n}/report` marca un cambio como error: el agente explica
  su equivocación, se revierte el cambio y queda una lección para las próximas deliberaciones.
- `POST /api/ag-ui/deliberacion` expone la misma mesa con el protocolo AG-UI para CopilotKit.
"""

import asyncio
import json
from typing import Annotated
from uuid import uuid4

from ag_ui.core import (
    EventType, RunAgentInput, RunErrorEvent, RunFinishedEvent, RunStartedEvent, StateSnapshotEvent,
    StepFinishedEvent, StepStartedEvent, TextMessageContentEvent, TextMessageEndEvent, TextMessageStartEvent,
)
from ag_ui.encoder import EventEncoder
from fastapi import APIRouter, Header, HTTPException, Request
from fastapi.responses import StreamingResponse
from pydantic import BaseModel, Field, ValidationError

from ..deliberation import lessons
from ..deliberation.engine import Scenario, analyze_error, deliberate
from . import main as core
from .ingestion import correct_sheet

router = APIRouter(prefix="/api")


class ScenarioRequest(BaseModel):
    costo_acopio_uf: int = Field(default=0, ge=0, le=5000, description="Costo del acopio anticipado en UF.")
    estrategia: str = Field(default="anticipar_acopio", pattern="^(anticipar_acopio|esperar_desvio)$")
    semanas_cierre: list[int] | None = Field(
        default_factory=list, description="Semanas con cierre vial; [] sin cierre; null usa el cierre conocido del caso.")


class DeliberationRun:
    def __init__(self, project_id: str, scenario: Scenario):
        self.record = {
            "id": str(uuid4()), "project_id": project_id, "status": "running", "created_at": core.now(),
            "finished_at": None, "escenario": scenario.args(), "result": None, "error": None,
            "aprobada_anterior": core.state.approved_version_id,
        }
        self.scenario = scenario
        self.events: list[tuple[str, dict]] = []
        self.changed = asyncio.Event()

    def emit(self, name: str, data: dict) -> None:
        self.events.append((name, data))
        self.changed.set()


RUNS: dict[str, DeliberationRun] = {}


def run_by_id(deliberation_id: str) -> DeliberationRun:
    if deliberation_id not in RUNS:
        raise core.not_found("la deliberación")
    return RUNS[deliberation_id]


def apply_change(change: dict, responsible: str) -> None:
    """Corrige la ficha vigente con el cambio del agente y deja la revisión en el historial."""
    version = core.state.versions[0]
    timestamp, version_id = core.now(), core.new_sheet_version_id()
    sheet, entry, missing_field = correct_sheet(
        version, change["campo"], change["valor_nuevo"], responsible, change["motivo"], timestamp, version_id,
    )
    missing = core.state.sheets[version["version_id"]][2].copy()
    (missing.add if missing_field else missing.discard)(change["campo"])
    core.state.corrections.append(entry)
    core.state.activate_sheet(sheet, version_id, timestamp, missing)
    change.update(estado="aplicada", version_id=version_id, version_anterior_id=version["version_id"],
                  aplicada_por=responsible, aplicada_at=timestamp)


async def execute(run: DeliberationRun) -> None:
    loop = asyncio.get_running_loop()

    def emit(event: dict) -> None:
        loop.call_soon_threadsafe(run.emit, event["type"], event)

    record = run.record
    try:
        result = await asyncio.to_thread(
            deliberate, run.scenario, core.state.versions[0]["sheet"], lessons.load(), emit)
        for change in result["modificaciones"]:
            change["estado"] = "propuesta"
        if result["aplicar_sin_aprobacion"]:
            for change in result["modificaciones"]:
                apply_change(change, f"Agente {change['agente']}")
            if result["modificaciones"]:
                core.state.approved_version_id = core.state.versions[0]["version_id"]
        record.update(result=result, status="finished")
        core.append_event(record["project_id"], "external_event", "agentes", {
            "action": "deliberation_finished", "deliberation_id": record["id"],
            "ganadora": (result["ganadora"] or {}).get("alternativa"), "aplicada": result["aplicar_sin_aprobacion"],
            "archivos_modificados": [
                {key: change[key] for key in ("archivo", "campo", "valor_anterior", "valor_nuevo", "version_id")}
                for change in result["modificaciones"] if change["estado"] == "aplicada"
            ],
        })
        run.emit("result", {"type": "result", **result})
    except Exception as error:  # la mesa no debe botar la API
        core.log.exception("Falló la deliberación %s", record["id"])
        record.update(status="error", error=str(error))
        run.emit("error", {"type": "error", "message": str(error)})
    finally:
        record["finished_at"] = core.now()
        run.changed.set()


def start(project_id: str, request: ScenarioRequest) -> DeliberationRun:
    core.require_project(project_id)
    scenario = Scenario(costo_acopio_uf=request.costo_acopio_uf, estrategia=request.estrategia,
                        semanas_cierre=request.semanas_cierre,
                        incluir_plano_sanitario="plano_sanitario" not in core.state.withdrawn)
    run = DeliberationRun(project_id, scenario)
    RUNS[run.record["id"]] = run
    core.background(execute(run))
    return run


@router.post("/projects/{project_id}/deliberations", status_code=202)
async def create(project_id: str, request: ScenarioRequest | None = None):
    run = start(project_id, request or ScenarioRequest())
    return {"deliberation_id": run.record["id"]}


@router.get("/deliberations/{deliberation_id}")
async def read(deliberation_id: str):
    return run_by_id(deliberation_id).record


@router.get("/deliberations/{deliberation_id}/stream", response_class=StreamingResponse,
            responses={200: {"content": {"text/event-stream": {}}}})
async def stream(deliberation_id: str, last_event_id: Annotated[int, Header(ge=0)] = 0):
    run = run_by_id(deliberation_id)

    async def messages():
        cursor = last_event_id
        while True:
            run.changed.clear()
            while cursor < len(run.events):
                name, data = run.events[cursor]
                cursor += 1
                yield f"id: {cursor}\nevent: {name}\ndata: {json.dumps(data, ensure_ascii=False)}\n\n"
            if run.record["finished_at"]:
                return
            try:
                await asyncio.wait_for(run.changed.wait(), timeout=10)
            except TimeoutError:
                yield ": keepalive\n\n"

    return StreamingResponse(messages(), media_type="text/event-stream",
                             headers={"Cache-Control": "no-cache", "X-Accel-Buffering": "no"})


def change_at(deliberation_id: str, index: int) -> tuple[DeliberationRun, dict]:
    run = run_by_id(deliberation_id)
    if run.record["status"] != "finished":
        raise HTTPException(409, "La deliberación todavía no termina.")
    changes = run.record["result"]["modificaciones"]
    if not 0 <= index < len(changes):
        raise core.not_found("la modificación")
    return run, changes[index]


class ApplyRequest(BaseModel):
    responsable: str = Field(min_length=1, max_length=100)


@router.post("/deliberations/{deliberation_id}/modifications/{index}/apply")
async def apply(deliberation_id: str, index: int, request: ApplyRequest):
    """Aplica un cambio que quedó propuesto (opción no totalmente viable o con una lección que pide confirmarlo)."""
    _, change = change_at(deliberation_id, index)
    if change["estado"] != "propuesta":
        raise HTTPException(409, f"El cambio está {change['estado']}.")
    try:
        apply_change(change, f"{request.responsable} (confirmó al agente {change['agente']})")
    except ValueError as error:
        raise HTTPException(422, str(error)) from error
    return change


@router.post("/deliberations/{deliberation_id}/apply")
async def apply_all(deliberation_id: str, request: ApplyRequest):
    """Aplica juntos todos los cambios propuestos de la mesa, como una sola decisión."""
    run = run_by_id(deliberation_id)
    if run.record["status"] != "finished":
        raise HTTPException(409, "La deliberación todavía no termina.")
    pending = [item for item in run.record["result"]["modificaciones"] if item["estado"] == "propuesta"]
    if not pending:
        raise HTTPException(409, "No hay cambios propuestos en esta deliberación.")
    for change in pending:
        apply_change(change, f"{request.responsable} (confirmó al agente {change['agente']})")
    core.state.approved_version_id = core.state.versions[0]["version_id"]
    return run.record["result"]["modificaciones"]


class ErrorReport(BaseModel):
    responsable: str = Field(min_length=1, max_length=100)
    reporte: str = Field(min_length=5, max_length=1000, description="Qué está mal en el cambio del agente.")
    revertir: bool = True


@router.post("/deliberations/{deliberation_id}/modifications/{index}/report", status_code=201)
async def report(deliberation_id: str, index: int, request: ErrorReport):
    """Una persona marca un cambio aplicado como error: el agente explica la equivocación y aprende."""
    run, change = change_at(deliberation_id, index)
    if change["estado"] != "aplicada":
        raise HTTPException(409, "Solo se puede reportar un cambio aplicado.")
    analysis = await asyncio.to_thread(analyze_error, change, request.reporte, run.record["result"])
    reverted = []
    if request.revertir:
        # Los cambios de una mesa son una sola decisión: se revierten juntos, del último al primero.
        group = [item for item in run.record["result"]["modificaciones"] if item["estado"] == "aplicada"]
        for item in reversed(group):
            current = core.state.versions[0]["sheet"].get(item["campo"])
            if current != item["valor_nuevo"]:
                reverted.append({"campo": item["campo"], "omitida": f"La ficha ya tiene {current}: no se revierte encima."})
                continue
            undo = {**item, "valor_nuevo": item["valor_anterior"],
                    "motivo": f"Reversión: {request.responsable} reportó un error. {analysis['equivocacion']}"}
            apply_change(undo, f"Agente {item['agente']} (reversión)")
            reverted.append({"campo": item["campo"], "version_id": undo["version_id"]})
            item.update(estado="revertida" if item is change else "revertida_en_grupo")
        if any("version_id" in item for item in reverted):
            core.state.approved_version_id = run.record["aprobada_anterior"]
    lesson = lessons.add({
        "id": str(uuid4()), "fecha": core.now(), "deliberation_id": deliberation_id, "responsable": request.responsable,
        "agente": change["agente"], "archivo": change["archivo"], "campo": change["campo"],
        "valor_aplicado": change["valor_nuevo"], "reporte": request.reporte,
        "equivocacion": analysis["equivocacion"], "causa": analysis["causa"], "leccion": analysis["leccion"],
        "analisis": {key: analysis[key] for key in ("fuente", "estado", "modelo")},
    })
    if change["estado"] == "aplicada":
        change["estado"] = "reportada"
    change.update(reporte=lesson["id"], reversion=reverted)
    core.append_event(run.record["project_id"], "external_event", "usuario", {
        "action": "agent_error_reported", "deliberation_id": deliberation_id, "archivo": change["archivo"],
        "campo": change["campo"], "leccion": lesson["leccion"],
    })
    return {"modificacion": change, "leccion": lesson}


@router.get("/lessons")
async def list_lessons():
    return lessons.load()


# ------------------------------------------------------------------ AG-UI (CopilotKit)

def scenario_from(payload: RunAgentInput) -> ScenarioRequest:
    state = payload.state if isinstance(payload.state, dict) else {}
    props = payload.forwarded_props if isinstance(payload.forwarded_props, dict) else {}
    values = state.get("escenario") or props.get("escenario") or {}
    try:
        return ScenarioRequest.model_validate(values)
    except ValidationError:
        return ScenarioRequest()


@router.post("/ag-ui/deliberacion")
async def ag_ui(payload: RunAgentInput, request: Request):
    """La mesa de especialistas como agente AG-UI: cada intervención llega como mensaje con su autor."""
    encoder = EventEncoder(accept=request.headers.get("accept"))
    project_id = core.state.project()["id"]
    run = start(project_id, scenario_from(payload))

    def message(author: str, text: str) -> list:
        message_id = str(uuid4())
        return [
            TextMessageStartEvent(type=EventType.TEXT_MESSAGE_START, message_id=message_id, role="assistant", name=author),
            TextMessageContentEvent(type=EventType.TEXT_MESSAGE_CONTENT, message_id=message_id,
                                    delta=f"**{author}:** {text}"),
            TextMessageEndEvent(type=EventType.TEXT_MESSAGE_END, message_id=message_id),
        ]

    def translate(name: str, data: dict, step: list[str]) -> list:
        events = []
        if name == "round_started":
            if step:
                events.append(StepFinishedEvent(type=EventType.STEP_FINISHED, step_name=step.pop()))
            step.append(data["titulo"])
            events.append(StepStartedEvent(type=EventType.STEP_STARTED, step_name=data["titulo"]))
        elif name == "turn":
            events.extend(message(data["agente"], data["mensaje"]))
        elif name == "closing":
            if step:
                events.append(StepFinishedEvent(type=EventType.STEP_FINISHED, step_name=step.pop()))
            events.extend(message("Orquestador", f"{data['resumen']} {data['siguiente_paso']}"))
        return events

    async def events():
        yield encoder.encode(RunStartedEvent(type=EventType.RUN_STARTED, thread_id=payload.thread_id,
                                             run_id=payload.run_id))
        cursor, step = 0, []
        while True:
            run.changed.clear()
            while cursor < len(run.events):
                name, data = run.events[cursor]
                cursor += 1
                for event in translate(name, data, step):
                    yield encoder.encode(event)
            if run.record["finished_at"]:
                break
            await run.changed.wait()
        if run.record["status"] == "error":
            yield encoder.encode(RunErrorEvent(type=EventType.RUN_ERROR, message=run.record["error"] or "Error"))
            return
        result = run.record["result"]
        yield encoder.encode(StateSnapshotEvent(type=EventType.STATE_SNAPSHOT, snapshot={
            "deliberation_id": run.record["id"], "escenario": run.record["escenario"],
            **{key: result[key] for key in ("ganadora", "mas_cercana", "ranking", "reformulaciones", "totalmente_viable",
                                            "aplicar_sin_aprobacion", "modificaciones", "tareas_humanas",
                                            "advertencias", "borradores", "lecciones_consideradas", "cierre")},
        }))
        yield encoder.encode(RunFinishedEvent(type=EventType.RUN_FINISHED, thread_id=payload.thread_id,
                                              run_id=payload.run_id))

    return StreamingResponse(events(), media_type=encoder.get_content_type())
