"""Grabación y reproducción de respuestas del modelo para la demo sin red.

Con `DEMO_REPLAY=1` (valor por defecto) el agente no llama a ningún proveedor: busca la
respuesta grabada para la misma conversación. La clave es un hash de la tarea, el modelo, los mensajes y las herramientas; las herramientas son deterministas, así que una corrida
grabada se reproduce paso a paso. Con `DEMO_REPLAY=0` y `AGENT_RECORD=1` cada respuesta
real se guarda en `05_datos/demo/replay/agent/`; con `AGENT_RECORD=missing` solo se graban las
conversaciones que no tienen respuesta y las demás se reutilizan.
"""

from hashlib import sha256
import json
import os
from pathlib import Path

from .providers import Completion

ROOT = Path(__file__).resolve().parents[3]


class ReplayMiss(Exception):
    pass


def enabled() -> bool:
    return os.getenv("DEMO_REPLAY", "1") != "0"


def recording() -> bool:
    return not enabled() and os.getenv("AGENT_RECORD", "0") in ("1", "missing")


def reusing() -> bool:
    """`AGENT_RECORD=missing` graba solo lo que falta: si la conversación ya tiene respuesta, la reutiliza.

    Sirve para grabar escenarios que comparten turnos (por ejemplo, una deliberación donde cada turno
    incluye los anteriores) sin sobrescribir un turno común y romper las cadenas ya grabadas.
    """
    return recording() and os.getenv("AGENT_RECORD") == "missing"


def directory() -> Path:
    return Path(os.getenv("AGENT_REPLAY_DIR", "") or ROOT / "05_datos/demo/replay/agent")


def key(task: str, model: str, messages: list[dict], tools: list[dict]) -> str:
    payload = json.dumps(
        {"task": task, "model": model, "messages": messages, "tools": tools},
        ensure_ascii=False, sort_keys=True,
    )
    return sha256(payload.encode()).hexdigest()


def path_for(task: str, digest: str) -> Path:
    return directory() / f"{task}-{digest[:16]}.json"


def load(task: str, digest: str) -> Completion:
    path = path_for(task, digest)
    if not path.exists():
        raise ReplayMiss(f"No hay respuesta grabada para {task} ({digest[:16]}).")
    data = json.loads(path.read_text(encoding="utf-8"))
    return Completion(
        message=data["message"], model=data["model"], finish_reason=data.get("finish_reason"),
        tokens_in=data.get("tokens_in"), tokens_out=data.get("tokens_out"), latency_ms=0,
        provider=data.get("provider"),
    )


def save(task: str, digest: str, completion: Completion) -> None:
    path = path_for(task, digest)
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(json.dumps({
        "task": task, "key": digest, "provider": completion.provider, "model": completion.model,
        "finish_reason": completion.finish_reason, "tokens_in": completion.tokens_in,
        "tokens_out": completion.tokens_out, "message": completion.message,
    }, ensure_ascii=False, indent=2, sort_keys=True) + "\n", encoding="utf-8")
