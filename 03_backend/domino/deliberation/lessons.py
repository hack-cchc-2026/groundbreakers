"""Lecciones de la mejora continua: errores que una persona reportó sobre cambios de los agentes.

Se guardan en disco (`LESSONS_FILE`, por defecto `.groundzero/lecciones.json` en la raíz, ignorado
por git) y sobreviven a `POST /api/demo/reset`: así la siguiente deliberación las considera.
Una lección sobre un archivo y un campo hace que ese cambio deje de aplicarse solo y pida confirmación.
"""

import json
import os
from pathlib import Path
from threading import Lock

ROOT = Path(__file__).resolve().parents[3]
_lock = Lock()


def path() -> Path:
    return Path(os.getenv("LESSONS_FILE", "") or ROOT / ".groundzero" / "lecciones.json")


def load() -> list[dict]:
    target = path()
    if not target.exists():
        return []
    try:
        data = json.loads(target.read_text(encoding="utf-8"))
    except ValueError:
        return []
    return data if isinstance(data, list) else []


def add(lesson: dict) -> dict:
    with _lock:
        items = load()
        items.append(lesson)
        target = path()
        target.parent.mkdir(parents=True, exist_ok=True)
        target.write_text(json.dumps(items, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    return lesson
