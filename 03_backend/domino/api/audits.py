"""Audited originals, private case links, and approved corrections."""

import asyncio
from os import getenv
from pathlib import PureWindowsPath
from typing import Annotated
from urllib.parse import quote
from uuid import UUID

from fastapi import APIRouter, File, Form, Header, HTTPException, Response, UploadFile
from pydantic import BaseModel, Field

from . import audit_files, audit_store
from ..kb.db import Unavailable
from ..notify import feedback
from ..notify.audit_report import document_mail

router = APIRouter(prefix="/api/audits", tags=["auditoría"])
Name = Annotated[str, Field(min_length=1, max_length=200)]
Authorization = Annotated[str, Header(min_length=7, max_length=80)]
MAX_BYTES = 3_500_000
MAX_FILES = 30


def public_origin() -> str:
    """Origen público de la app para los enlaces de los correos."""
    return (getenv("AUDIT_PUBLIC_URL") or
            (f"https://{getenv('VERCEL_PROJECT_PRODUCTION_URL') or 'groundzero-cchc.vercel.app'}" if getenv("VERCEL")
             else "http://127.0.0.1:5173")).rstrip("/")


def private_token(authorization):
    scheme, _, token = authorization.partition(" ")
    if scheme.lower() != "bearer" or len(token) != 43:
        raise HTTPException(404, "El caso no está disponible con este enlace.")
    return token


def visible(row):
    if not row:
        raise HTTPException(404, "El caso no está disponible con este enlace.")
    return {"file": {key: value for key, value in row["report"].items() if key != "changes"},
            "changes": [{key: value for key, value in item.items() if key != "target"}
                        for item in row["report"]["changes"]],
            "project": row["project"], "created": row["created"], "approved": row["approved"],
            "approved_at": row["approved_at"], "download_ready": row["corrected"] is not None}


@router.post("", status_code=201)
async def create_audit(
    project_id: Annotated[str, Form(min_length=1, max_length=80)],
    project: Annotated[str, Form(min_length=1, max_length=120)],
    files: Annotated[list[UploadFile], File()] = [],
    manual_names: Annotated[list[Name], Form()] = [],
    enviar_correo: Annotated[bool, Form()] = False,
):
    """Audits one confirmed upload and returns a private report link per affected original.

    The audit is complementary: the project email is the consolidated report (`/api/notify/informe`), sent once the
    dossier evaluation and the cases are settled. `enviar_correo` keeps the stand-alone audit email for explicit use.
    """
    if not 0 < len(files) + len(manual_names) <= MAX_FILES:
        raise HTTPException(422, f"Selecciona entre 1 y {MAX_FILES} archivos para la auditoría.")
    documents, total = [], 0
    project = " ".join(project.split())
    if not project:
        raise HTTPException(422, "Indica el nombre de la obra.")
    for upload in files:
        filename = PureWindowsPath(upload.filename or "Archivo sin nombre").name[:200]
        content = await upload.read(MAX_BYTES + 1)
        total += len(content)
        if total > MAX_BYTES:
            raise HTTPException(413, "El lote excede el tamaño de auditoría automática.")
        entry = await asyncio.to_thread(audit_files.audit, filename, content)
        documents.append((entry, content if entry["changes"] else None))
    for raw_name in manual_names:
        filename = PureWindowsPath(raw_name).name
        suffix = PureWindowsPath(filename).suffix.lower()
        detail = "El archivo quedó fuera de la lectura del lote. Revisa el tamaño o audítalo por separado." if suffix in audit_files.EDITABLE else None
        documents.append((audit_files.manual(filename, detail), None))
    try:
        audit_id, token = await asyncio.to_thread(audit_store.save, project_id, project, documents)
    except Unavailable as error:
        raise HTTPException(503, "El registro persistente de auditorías no está disponible.") from error
    origin = public_origin()
    entries = [report for report, _ in documents]
    links = [f"{origin}/#/auditorias/{audit_id}/{index}/{token}" if item["state"] != "clean" else None
             for index, item in enumerate(entries, 1)]
    mail = {"estado": "desactivado"}
    if enviar_correo and feedback.enabled():
        subject, body, attachment = await asyncio.to_thread(document_mail, project, entries, links)
        try:
            sent = await asyncio.to_thread(feedback.send, f"feedback:auditoria:{audit_id}",
                                           "feedback_archivos", subject, body, attachment)
            mail = {"estado": "enviado" if sent.get("sent") else "error",
                    "grupo": feedback.group(), "detalle": sent.get("error")}
        except Exception:
            mail = {"estado": "error", "detalle": "El informe quedó guardado. No se pudo enviar el correo."}
    return {"id": audit_id, "correo": mail,
            "files": [{"name": item["name"], "state": item["state"], "url": link} for item, link in zip(entries, links)]}


@router.get("/{audit_id}/{position}")
def read_audit(audit_id: UUID, position: int, authorization: Authorization, response: Response):
    response.headers["Cache-Control"] = "no-store"
    with audit_store.review(audit_id, position, private_token(authorization)) as (_, row):
        return visible(row)


class Approval(BaseModel):
    selected: list[Annotated[str, Field(pattern=r"^[1-9]\d?$", max_length=2)]] = Field(min_length=1, max_length=30)


@router.post("/{audit_id}/{position}/approve")
def approve(audit_id: UUID, position: int, authorization: Authorization, approval: Approval, response: Response):
    response.headers["Cache-Control"] = "no-store"
    with audit_store.review(audit_id, position, private_token(authorization), write=True) as (connection, row):
        view = visible(row)
        eligible = {item["id"]: item for item in row["report"]["changes"]}
        selected = set(approval.selected)
        if not row["source"] or not selected <= eligible.keys():
            raise HTTPException(422, "Selecciona cambios aplicables a este archivo.")
        if row["approved"] is not None:
            if set(row["approved"]) == selected:
                return view
            raise HTTPException(409, "Esta revisión ya tiene un archivo corregido confirmado.")
        try:
            ordered = [change for cid, change in eligible.items() if cid in selected]
            corrected = audit_files.improve(row["report"]["name"], bytes(row["source"]), ordered)
        except (ValueError, RuntimeError, OSError) as error:
            raise HTTPException(422, "No se pudo aplicar y verificar la corrección sobre el original.") from error
        audit_store.confirm(connection, audit_id, position, [item["id"] for item in ordered], corrected)
        return {**view, "approved": [item["id"] for item in ordered], "download_ready": True}


@router.get("/{audit_id}/{position}/download")
def download(audit_id: UUID, position: int, authorization: Authorization):
    with audit_store.review(audit_id, position, private_token(authorization)) as (_, row):
        visible(row)
        if not row["corrected"]:
            raise HTTPException(404, "Todavía no se ha confirmado una versión corregida.")
        name = PureWindowsPath(row["report"]["name"])
        filename = quote(f"{name.stem}-corregido{name.suffix}")
        return Response(bytes(row["corrected"]), media_type="application/octet-stream",
                        headers={"Content-Disposition": f"attachment; filename*=UTF-8''{filename}",
                                 "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff"})
