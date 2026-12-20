"""Endpoints del control del expediente. No guardan estado: el navegador conserva las versiones y la evaluación
anterior, y la envía de vuelta para que solo se repitan los agentes afectados."""

import asyncio
import json
from pathlib import PurePosixPath, PureWindowsPath
import re
from typing import Annotated
from urllib.parse import quote

from fastapi import APIRouter, File, Form, HTTPException, Response, UploadFile

from . import audit_files, expediente
from ..kb.snapshot import snapshot
from .ingestion import INGEST_EXTENSIONS, MAX_UPLOAD_BYTES

router = APIRouter(prefix="/api/expediente", tags=["expediente"])
MAX_FILES = 30
MAX_STATE = 400_000


def parse(text: str | None, what: str):
    if not text:
        return None
    try:
        value = json.loads(text)
    except ValueError as error:
        raise HTTPException(422, f"No se pudo leer {what}.") from error
    if not isinstance(value, dict):
        raise HTTPException(422, f"No se pudo leer {what}.")
    return value


def knowledge():
    try:
        return snapshot()
    except Exception:  # noqa: BLE001 - KB_SOURCE=neon sin conexión: la norma queda sin verificar
        return None


def revision_number(doc: dict) -> int:
    match = re.fullmatch(r"R(\d+)", doc.get("revision") or "")
    return int(match[1]) if match else -1


@router.post("/evaluar")
async def evaluate(
    files: Annotated[list[UploadFile], File()],
    anterior: Annotated[str | None, Form(max_length=MAX_STATE)] = None,
    decisiones: Annotated[str | None, Form(max_length=50_000)] = None,
):
    """Lee cada documento, aplica la norma de su comuna y zona y compara los documentos entre sí."""
    if not 0 < len(files) <= MAX_FILES:
        raise HTTPException(422, f"Envía entre 1 y {MAX_FILES} documentos.")
    previous, decisions = parse(anterior, "la evaluación anterior"), parse(decisiones, "las decisiones")
    docs, skipped, seen = [], [], set()
    for upload in files:
        name = PureWindowsPath(upload.filename or "Documento").name[:200]
        if PurePosixPath(name).suffix.lower() not in INGEST_EXTENSIONS:
            skipped.append({"archivo": name, "detalle": "Sin lectura automática: se leen PDF, XLSX y XLSM."})
            continue
        content = await upload.read(MAX_UPLOAD_BYTES + 1)
        if len(content) > MAX_UPLOAD_BYTES:
            skipped.append({"archivo": name, "detalle": "Supera los 10 MiB."})
            continue
        doc = await asyncio.to_thread(expediente.read_document, name, content)
        if doc["sha256"] in seen:
            skipped.append({"archivo": name, "detalle": "Contenido idéntico a otro documento del lote."})
            continue
        seen.add(doc["sha256"])
        docs.append(doc)
    # Dos revisiones del mismo documento: rige la más reciente y la otra se informa como superpuesta.
    by_code, overlapped = {}, []
    for doc in docs:
        code = doc["codigo"]
        if code and code in by_code:
            keep, drop = sorted((by_code[code], doc), key=revision_number, reverse=True)
            by_code[code] = keep
            overlapped.append({"archivo": drop["archivo"], "detalle": f"Otra revisión de {code}: rige {keep['revision'] or keep['archivo']}."})
        elif code:
            by_code[code] = doc
    docs = [doc for doc in docs if not doc["codigo"] or by_code[doc["codigo"]] is doc]
    if not docs:
        raise HTTPException(422, "Ninguno de los documentos se pudo leer.")
    foto = await asyncio.to_thread(knowledge)
    result = expediente.evaluate(docs, foto, previous, decisions)
    return {**result, "sin_lectura": skipped, "superpuestos": overlapped}


@router.post("/aplicar")
async def apply(
    file: Annotated[UploadFile, File()],
    sugerencia: Annotated[str, Form(max_length=100_000)],
):
    """Aplica una sugerencia aprobada sobre el original y devuelve la revisión nueva. El original no se modifica."""
    suggestion = parse(sugerencia, "la sugerencia")
    name = PureWindowsPath(file.filename or "").name
    content = await file.read(MAX_UPLOAD_BYTES + 1)
    if len(content) > MAX_UPLOAD_BYTES:
        raise HTTPException(413, "El archivo supera los 10 MiB.")
    changes = suggestion.get("cambios") if suggestion else None
    if not changes or not isinstance(changes, list) or not suggestion.get("aplicable"):
        raise HTTPException(422, "Esta sugerencia se corrige en la herramienta de origen.")
    original = await asyncio.to_thread(expediente.read_document, name, content)
    if original["sha256"] != suggestion.get("sha256"):
        raise HTTPException(409, "El documento cambió después de la evaluación. Vuelve a evaluar el expediente.")
    try:
        targets = expediente.apply_targets(suggestion)
        if any(not isinstance(t["target"], list) or not isinstance(t["after"], str) or len(t["after"]) > 300 for t in targets):
            raise ValueError("Cambio sin ubicación editable.")
        corrected = await asyncio.to_thread(audit_files.improve, name, content, targets)
    except (KeyError, TypeError, ValueError, IndexError, RuntimeError, OSError) as error:
        raise HTTPException(422, "No se pudo aplicar y verificar la corrección sobre el original.") from error
    result = await asyncio.to_thread(expediente.read_document, name, corrected)
    for change in changes:
        field = change.get("campo")
        if field in expediente.FIELDS:
            read = (result["campos"].get(field) or {}).get("valor")
            if expediente.show(field, read) != change.get("valor_propuesto"):
                raise HTTPException(422, "La revisión corregida no conserva el valor aprobado. Corrígela en su herramienta de origen.")
    if suggestion.get("revision_propuesta") and result["revision"] != suggestion["revision_propuesta"]:
        raise HTTPException(422, "No se pudo registrar la revisión nueva en el documento.")
    return Response(corrected, media_type="application/pdf", headers={
        "Content-Disposition": f"attachment; filename*=UTF-8''{quote(name)}", "Cache-Control": "no-store",
        "X-Expediente-Sha256": result["sha256"], "X-Expediente-Revision": result["revision"] or "",
        "Access-Control-Expose-Headers": "X-Expediente-Sha256, X-Expediente-Revision"})
