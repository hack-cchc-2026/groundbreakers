"""Foto de los datos reales que usan los agentes de dominio, con copia local para la demo sin red.

`KB_SOURCE` decide de dónde sale:
- `auto` (por defecto): consulta Neon una vez por proceso y guarda la copia en `data/privado/` (fuera de
  Git, porque el repo es público). Si Neon no responde, usa esa copia.
- `cache`: solo la copia local. `neon`: solo Neon, y falla si no responde. `off`: sin datos reales.

Sin datos reales, los agentes siguen con el caso simulado y lo declaran como `simulado`.
"""

from __future__ import annotations

from datetime import datetime, timezone
from functools import lru_cache
import json
import logging
import os
from pathlib import Path

from ..runtime.env import load_dotenv

ROOT = Path(__file__).resolve().parents[3]
CACHE = ROOT / "data" / "privado" / "kb_snapshot.json"
log = logging.getLogger("groundzero.kb")


def fetch() -> dict:
    """Lee de Neon lo que usan los agentes de dominio: norma por zona, entorno y parámetros."""
    from . import queries

    communes = sorted({row["comuna"] for row in queries.rows(
        "select comuna from kb_norma_zona union select comuna from kb_edificio")})
    zones = queries.rows("select distinct comuna, zona from kb_norma_zona order by comuna, zona")
    data = {"comunas": {}, "parametros": {row["clave"]: row for row in queries.parameters()},
            "consultado": datetime.now(timezone.utc).isoformat(timespec="seconds")}
    for commune in communes:
        surroundings = queries.surroundings(commune)
        data["comunas"][commune] = {
            "normas": {row["zona"]: queries.zone_rules(commune, row["zona"]) for row in zones if row["comuna"] == commune},
            "modificaciones_en_tramite": queries.pending_changes(commune),
            "punto_referencia": surroundings["punto_referencia"],
            "edificios": surroundings["edificios"],
        }
    return data


def _read_cache() -> dict | None:
    if not CACHE.exists():
        return None
    data = json.loads(CACHE.read_text(encoding="utf-8"))
    data["origen_foto"] = "copia_local"
    return data


@lru_cache(maxsize=1)
def snapshot() -> dict | None:
    load_dotenv()
    mode = os.environ.get("KB_SOURCE", "auto").strip().lower()
    if mode == "off":
        return None
    if mode == "cache":
        return _read_cache()
    try:
        data = fetch()
    except Exception as error:  # noqa: BLE001 - sin URL, sin red o error del driver
        if mode == "neon":
            raise
        log.warning("Base de conocimiento sin respuesta (%s): se usa la copia local si existe.", type(error).__name__)
        return _read_cache()
    CACHE.parent.mkdir(parents=True, exist_ok=True)
    CACHE.write_text(json.dumps(data, ensure_ascii=False, indent=1, sort_keys=True) + "\n", encoding="utf-8")
    data["origen_foto"] = "neon"
    return data


def reload() -> dict | None:
    snapshot.cache_clear()
    return snapshot()


def status() -> dict:
    data = snapshot()
    if data is None:
        return {"disponible": False, "origen": None, "consultado": None, "comunas": []}
    return {"disponible": True, "origen": data.get("origen_foto"), "consultado": data.get("consultado"),
            "comunas": sorted(data["comunas"])}
