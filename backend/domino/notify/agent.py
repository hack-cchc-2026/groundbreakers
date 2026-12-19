"""Despachador de correos automáticos (ver AGENTE_CORREO.md).

El código decide qué eventos se notifican, a quién y cuándo; el agente Mistral solo
redacta la nota que encabeza el resumen. Con `MAIL_AUTO=1` cada evento de la tabla
genera un correo al grupo `MAIL_AUTO_GROUP` (por defecto `equipo`), una sola vez por
evento y con un tope por hora. Por defecto está apagado.
"""

from datetime import datetime, timedelta, timezone
import json
import os
from threading import Lock

from .mailer import MailError, deliver, env, outbox_dir

HOURLY_LIMIT = 10
_lock = Lock()


def enabled() -> bool:
    return env("MAIL_AUTO", "0") == "1"


def group() -> str:
    return env("MAIL_AUTO_GROUP", "equipo") or "equipo"


def trigger(kind: str, payload: dict, relevant: bool | None = None) -> str | None:
    """Tabla de disparadores. Devuelve la descripción del evento si corresponde notificar."""
    action = payload.get("action")
    if kind == "evaluation_finished":
        if payload.get("origin") in ("closure", "document"):
            return None  # el aviso externo o el cambio de documento ya quedaron en la línea de tiempo
        if payload.get("mode") == "reevaluation":
            return "Terminó la reevaluación del proyecto con la solicitud de cambio; hay alternativas para revisar."
        return "Terminó la evaluación inicial del proyecto; hay hallazgos que requieren revisión."
    if kind == "external_event" and action == "alternative_selected":
        choice = str(payload.get("alternative_id", "")).rsplit("-", 1)[-1]
        return f"Se seleccionó la alternativa {choice} y quedó pendiente de revisión humana."
    if kind == "external_event" and action == "review":
        return f"La revisión humana registró la decisión «{payload.get('decision', '')}»."
    if kind == "external_event" and "segment_id" in payload:
        if relevant is True:
            return "Un aviso de cierre vial coincide con el tramo y las semanas de entrega; hay que elegir cómo responder."
        if relevant is None:
            return "Llegó un aviso de cierre vial sin tramo identificado; hay que confirmar el tramo antes de reevaluar."
    return None


def ledger_path():
    return outbox_dir() / "despachos.json"


def load_ledger() -> dict:
    path = ledger_path()
    if not path.exists():
        return {"events": {}}
    try:
        return json.loads(path.read_text(encoding="utf-8"))
    except ValueError:
        return {"events": {}}


def save_ledger(ledger: dict) -> None:
    path = ledger_path()
    path.parent.mkdir(parents=True, exist_ok=True)
    # Escritura atómica: quien lee el registro nunca ve un archivo a medio escribir.
    temporary = path.with_suffix(".tmp")
    temporary.write_text(json.dumps(ledger, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    os.replace(temporary, path)


def recent(ledger: dict, now: datetime) -> int:
    since = now - timedelta(hours=1)
    return sum(
        1 for item in ledger["events"].values()
        if item.get("sent") and datetime.fromisoformat(item["at"]) >= since
    )


def dispatch(event_id: str, kind: str, payload: dict, relevant: bool | None = None) -> dict | None:
    """Envía el correo de un evento si está en la tabla. Devuelve el registro o None si no aplica."""
    if not enabled():
        return None
    description = trigger(kind, payload, relevant)
    if description is None:
        return None
    # Import diferido: el agente solo se carga si el despacho está activo. `compose` no requiere MCP.
    from ..agent.service import mail_note
    from .summary import compose

    with _lock:
        ledger = load_ledger()
        if event_id in ledger["events"]:
            return {**ledger["events"][event_id], "duplicate": True}
        now = datetime.now(timezone.utc)
        record = {"at": now.isoformat(), "kind": kind, "group": group(), "sent": False}
        if recent(ledger, now) >= HOURLY_LIMIT:
            record["error"] = f"Tope de {HOURLY_LIMIT} correos automáticos por hora."
        ledger["events"][event_id] = record
        save_ledger(ledger)
    if "error" in record:
        return record
    note = mail_note({"tipo": kind, **compact(payload)}, description)
    record.update(note=note.output.get("nota") or description, agent=note.trace())
    try:
        messages, preview = compose([group()], record["note"])
        record.update(sent=True, subject=preview["asunto"], transport=preview["transporte"],
                      recipients=[item["id"] for item in deliver(messages)])
    except MailError as error:
        record["error"] = str(error)
    with _lock:
        ledger = load_ledger()
        ledger["events"][event_id] = {key: value for key, value in record.items() if key != "agent"}
        save_ledger(ledger)
    return record


def compact(payload: dict) -> dict:
    """Lo que el modelo necesita saber del evento, sin evidencias ni identificadores largos."""
    keep = ("action", "alternative_id", "decision", "segment_id", "start_day", "end_day", "mode", "status", "version")
    result = {key: payload[key] for key in keep if key in payload}
    if "alternative_id" in result:
        result["alternative_id"] = str(result["alternative_id"]).rsplit("-", 1)[-1]
    return result
