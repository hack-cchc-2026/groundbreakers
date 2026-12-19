"""Proyectos antiguos subidos por el equipo, guardados en Neon (tabla `proyecto_historico`).

La tabla no empieza con `kb_`, así que `make kb-load` no la borra. Cada escritura deja además una
copia en `data/privado/proyectos_historicos.json` (fuera de Git): si Neon no responde, Match sigue
con esa copia. `KB_SOURCE=off` usa solo la copia local (las pruebas no tocan Neon).
"""

from __future__ import annotations

import json
import logging
import os
from pathlib import Path

from . import db

ROOT = Path(__file__).resolve().parents[3]
LOCAL = ROOT / "data" / "privado" / "proyectos_historicos.json"
DDL = """create table if not exists proyecto_historico (
    id text primary key,
    project_id text not null,
    registro jsonb not null,
    creado timestamptz not null default now()
)"""
log = logging.getLogger("groundzero.kb")


def _local() -> dict:
    return json.loads(LOCAL.read_text(encoding="utf-8")) if LOCAL.exists() else {}


def _save_local(data: dict) -> None:
    LOCAL.parent.mkdir(parents=True, exist_ok=True)
    LOCAL.write_text(json.dumps(data, ensure_ascii=False, indent=1, sort_keys=True) + "\n", encoding="utf-8")


def _use_neon() -> bool:
    return os.environ.get("KB_SOURCE", "auto").strip().lower() not in ("off", "cache")


def add(project_id: str, record: dict) -> str:
    """Guarda el proyecto antiguo. Devuelve `neon` o `local` según dónde quedó."""
    data = _local()
    data.setdefault(project_id, {})[record["id"]] = record
    _save_local(data)
    if not _use_neon():
        return "local"
    try:
        from psycopg.types.json import Jsonb

        with db.connect() as connection:
            connection.execute(DDL)
            connection.execute(
                """insert into proyecto_historico (id, project_id, registro) values (%(id)s, %(project)s, %(registro)s)
                   on conflict (id) do update set registro = excluded.registro, project_id = excluded.project_id""",
                {"id": record["id"], "project": project_id, "registro": Jsonb(record)})
        return "neon"
    except Exception as error:  # noqa: BLE001 - sin URL, sin red o error del driver
        log.warning("No se pudo guardar el proyecto antiguo en Neon (%s): queda en la copia local.", type(error).__name__)
        return "local"


def records(project_id: str) -> tuple[list[dict], str]:
    """Proyectos antiguos subidos para el proyecto, y de dónde salieron (`neon` o `local`)."""
    if _use_neon():
        try:
            with db.connect() as connection:
                connection.execute(DDL)
                rows = connection.execute(
                    "select registro from proyecto_historico where project_id = %(project)s order by creado, id",
                    {"project": project_id}).fetchall()
            found = [row["registro"] for row in rows]
            data = _local()
            data[project_id] = {item["id"]: item for item in found}
            _save_local(data)
            return found, "neon"
        except Exception as error:  # noqa: BLE001
            log.warning("Neon no respondió al leer proyectos antiguos (%s): se usa la copia local.", type(error).__name__)
    return list(_local().get(project_id, {}).values()), "local"


def remove(project_id: str, record_id: str) -> bool:
    data = _local()
    existed = data.get(project_id, {}).pop(record_id, None) is not None
    _save_local(data)
    if _use_neon():
        try:
            with db.connect() as connection:
                connection.execute(DDL)
                deleted = connection.execute("delete from proyecto_historico where id = %(id)s and project_id = %(project)s",
                                             {"id": record_id, "project": project_id}).rowcount
            existed = existed or deleted > 0
        except Exception as error:  # noqa: BLE001
            log.warning("No se pudo borrar en Neon (%s).", type(error).__name__)
    return existed
