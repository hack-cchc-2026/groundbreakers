"""Rutas del espacio de trabajo vivo (`/api/workspace`): cartera, casos, bandeja y actividad del agente."""

import asyncio
import json
from typing import Annotated, Literal

from fastapi import APIRouter, Header, HTTPException, Query
from fastapi.responses import StreamingResponse
from pydantic import BaseModel, Field

from ..workspace import workspace

router = APIRouter(prefix="/api/workspace", tags=["espacio de trabajo"])


def project_or_404(project_id: str) -> dict:
    project = workspace.project(project_id)
    if project is None:
        raise HTTPException(404, "No existe el proyecto en el espacio de trabajo.")
    return project


@router.get("")
async def overview():
    """Cartera y actividad reciente. La primera consulta pone a trabajar al agente."""
    workspace.ensure_started()
    return workspace.snapshot()


@router.post("/reset")
async def reset():
    return workspace.reset()


@router.get("/projects/{project_id}")
async def project_detail(project_id: str):
    workspace.ensure_started()
    project = project_or_404(project_id)
    return {"project": project, "cases": workspace.cases.get(project_id, []),
            "documents": [item for item in reversed(workspace.documents.values()) if item["project"] == project_id],
            "notices": [item for item in workspace.notices if item["project"] == project_id]}


@router.get("/notices")
async def notices():
    workspace.ensure_started()
    return {"notices": workspace.notices, "processing": sorted(workspace.processing)}


class Check(BaseModel):
    project_id: str | None = None


@router.post("/monitor/check")
async def check(payload: Check | None = None):
    """Revisar ahora: entra el siguiente aviso de la bandeja y el agente lo lee."""
    workspace.ensure_started()
    project_id = payload.project_id if payload else None
    if project_id:
        project_or_404(project_id)
    item = workspace.release_next(project_id)
    return {"released": item["id"] if item else None,
            "waiting": len(workspace.pending_inbox(project_id))}


@router.post("/projects/{project_id}/monitor/simulate")
async def simulate(project_id: str):
    workspace.ensure_started()
    project_or_404(project_id)
    return {"released": [item["id"] for item in workspace.simulate(project_id)]}


class InboxEntry(BaseModel):
    project_id: str
    texto: str = Field(min_length=20, max_length=2000, description="El aviso tal como llegó (correo o publicación).")
    origen: str = Field(default="Aviso pegado en la plataforma", max_length=120)
    canal: Literal["correo", "web"] = "correo"
    asunto: str | None = Field(default=None, max_length=160)
    remitente: str | None = Field(default=None, max_length=120)
    url: str | None = Field(default=None, max_length=300)


@router.post("/inbox", status_code=202)
async def inbox(entry: InboxEntry):
    workspace.ensure_started()
    project = project_or_404(entry.project_id)
    item = workspace.submit(project, entry.model_dump(exclude={"project_id"}, exclude_none=True))
    return {"id": item["id"]}


class ReviewRequest(BaseModel):
    project_id: str
    description: str = Field(min_length=3, max_length=1200)


@router.post("/reviews", status_code=202)
async def review(request: ReviewRequest):
    project = project_or_404(request.project_id)
    return workspace.start_review(project, request.description)


@router.get("/reviews/{review_id}")
async def review_status(review_id: str):
    if review_id not in workspace.reviews:
        raise HTTPException(404, "No existe la revisión.")
    return workspace.reviews[review_id]


@router.get("/stream", response_class=StreamingResponse,
            responses={200: {"content": {"text/event-stream": {}}}})
async def stream(last_event_id: Annotated[int, Header(ge=0)] = 0, after: Annotated[int, Query(ge=0)] = 0):
    """Eventos en vivo: activity, case, review, inbox, notice y document."""
    workspace.ensure_started()
    generation = workspace.generation

    async def messages():
        cursor, idle = max(last_event_id, after), 0.0
        yield "retry: 3000\n\n"
        while generation == workspace.generation:
            fresh = workspace.since(cursor)
            if cursor > workspace.seq or (fresh and fresh[0][0] > cursor + 1):
                break
            for seq, name, data in fresh:
                cursor = seq
                yield f"id: {seq}\nevent: {name}\ndata: {json.dumps(data, ensure_ascii=False)}\n\n"
            if fresh:
                idle = 0.0
            await asyncio.sleep(0.4)
            idle += 0.4
            if idle >= 15:
                idle = 0.0
                yield ": keepalive\n\n"
        yield "event: reset\ndata: {}\n\n"

    return StreamingResponse(messages(), media_type="text/event-stream",
                             headers={"Cache-Control": "no-cache", "X-Accel-Buffering": "no"})
