"""Project summary used in the emails sent to registered workers."""

from datetime import datetime, timezone
import json
import os
from urllib.error import URLError
from urllib.parse import quote
from urllib.request import urlopen
from zoneinfo import ZoneInfo, ZoneInfoNotFoundError

from ..api.demo import alternatives, closure_impact, load_case
from .mailer import build_message, env, resolve

PRODUCT = "GroundZero"
STATUS = {
    "ingestado": "Ficha cargada, sin evaluación",
    "evaluando": "En evaluación",
    "info_insuficiente": "Falta información para concluir",
    "pendiente_validacion": "Alternativa en revisión humana",
    "requiere_correcciones": "Requiere correcciones",
    "monitoreo": "Alternativa aprobada, en monitoreo",
}
SIMULATED = {"simulado", "sintetico"}


def local_now() -> datetime:
    try:
        return datetime.now(ZoneInfo("America/Santiago"))
    except ZoneInfoNotFoundError:
        return datetime.now(timezone.utc)


def uf(value: float) -> str:
    return f"{value:,.0f}".replace(",", ".")


def percent(ratio: float) -> str:
    return f"{ratio * 100:.2f}".replace(".", ",") + " %"


def fetch_json(base_url: str, path: str):
    with urlopen(base_url.rstrip("/") + path, timeout=5) as response:
        return json.load(response)


def load_snapshot(api_url: str | None = None) -> dict:
    """Read the demo fixtures and, when the API is reachable, its live status and events."""
    fixture, _ = load_case()
    case = fixture["case_inputs"]
    sheet = fixture["project_version"]["sheet"]
    closure = fixture["external_closure"]
    snapshot = {
        "project_id": fixture["project_version"]["project_id"],
        "name": sheet["name"],
        "comuna": sheet["location"]["comuna"],
        "typology": sheet["typology"],
        "data_origin": sheet["data_origin"],
        "status": "ingestado",
        "approved_version_id": fixture["approved_version_id"],
        "constraints": case["constraints"],
        "revisions": fixture["revisions"],
        "alternatives": [
            {"id": item["id"].rsplit("-", 1)[1], "title": item["title"], **item["offer_metrics"]}
            for item in alternatives(fixture, "resumen")
        ],
        "closure": {**closure, "impact": closure_impact(fixture, closure)},
        "events": [],
        "source": "datos locales de la demo",
    }
    api_url = api_url if api_url is not None else os.getenv("MAIL_API_URL", "").strip()
    if not api_url:
        return snapshot
    project_path = "/api/projects/" + quote(snapshot["project_id"], safe="")
    try:
        project = fetch_json(api_url, project_path)
        events = fetch_json(api_url, project_path + "/events")
    except (URLError, TimeoutError, ValueError, OSError):
        snapshot["source"] = "datos locales de la demo (la API no respondió)"
        return snapshot
    snapshot.update(
        status=project.get("status", snapshot["status"]),
        approved_version_id=project.get("approved_version_id", snapshot["approved_version_id"]),
        events=events[-5:],
        source="API de la demo",
    )
    return snapshot


def describe_event(event: dict) -> str:
    payload = event.get("payload", {})
    action = payload.get("action")
    if event.get("type") == "change_requested":
        changes = ", ".join(f"{c['param']} {c['before']} → {c['after']}" for c in payload.get("changes", []))
        return f"Solicitud de cambio: {changes or 'sin detalle'}"
    if action == "alternative_selected":
        return f"Alternativa {payload.get('alternative_id', '').rsplit('-', 1)[-1]} seleccionada por {payload.get('reviewer')}"
    if action == "review":
        alternative = (payload.get("alternative_id") or "").rsplit("-", 1)[-1]
        return f"Revisión de la alternativa {alternative}: {payload.get('decision')} ({payload.get('reviewer')})"
    if "segment_id" in payload:
        segment = payload.get("segment_id") or "tramo por confirmar"
        reason = event.get("relevance_reason") or ""
        return f"Aviso externo en {segment}, días {payload.get('start_day')}–{payload.get('end_day')}. {reason}".strip()
    return event.get("type", "evento")


def render(snapshot: dict, *, greeting: str | None = None, note: str | None = None) -> dict:
    """Build the subject and the plain-text body of the email."""
    limits = snapshot["constraints"]
    status = STATUS.get(snapshot["status"], snapshot["status"])
    date = local_now().strftime("%d-%m-%Y")
    subject = f"[{PRODUCT}] {snapshot['name']} · {status} · {date}"
    lines = [f"Hola {greeting}," if greeting else "Hola,", ""]
    lines.append(f"Este es el resumen general del proyecto {snapshot['name']} "
                 f"({snapshot['comuna']}, {snapshot['typology']}).")
    if snapshot["data_origin"] in SIMULATED:
        lines.append("Los datos son simulados para la demo y no corresponden a una obra real.")
    lines += ["", "ESTADO", f"- {status}.", f"- Versión aprobada vigente: {snapshot['approved_version_id']}."]
    lines.append(
        f"- Condiciones de la oferta: al menos {uf(limits['area_extra_min_m2'])} m² adicionales, "
        f"máximo {limits['plazo_extra_max_dias']} días extra y margen mínimo de "
        f"{percent(limits['margen_min_ratio'])} sobre una venta de {uf(limits['precio_venta_uf'])} UF."
    )
    lines += ["", "VERSIONES"]
    for revision in snapshot["revisions"]:
        line = (f"- {revision['version_id']} (v{revision['version']}): {revision['status']} · "
                f"{revision['pisos']} pisos · {revision['altura_m']} m · {uf(revision['superficie_total_m2'])} m²")
        if revision.get("pendientes"):
            line += " · Observaciones: " + "; ".join(revision["pendientes"])
        lines.append(line)
    lines += ["", "ALTERNATIVAS PARA SUMAR SUPERFICIE"]
    for item in snapshot["alternatives"]:
        lines.append(f"- {item['id']} · {item['title']}: {item['status']} · {uf(item['costo_extra_uf'])} UF · "
                     f"{item['plazo_extra_dias']} días · margen {percent(item['margen_ratio'])}")
    closure, impact = snapshot["closure"], snapshot["closure"]["impact"]
    lines += ["", f"CIERRE VIAL SIMULADO ({closure['segment_id'] or 'tramo por confirmar'}, "
                  f"días {closure['start_day']}–{closure['end_day']})"]
    lines.append(f"- {impact['reason']}")
    for option in impact["options"]:
        label = "Esperar el desvío" if option["action"] == "esperar" else f"Acopiar ({uf(option['acopio_uf'])} UF)"
        verdict = "no cumple el margen" if option["incumple"] else f"holgura {uf(option['holgura_uf'])} UF"
        lines.append(f"- {label}: {uf(option['costo_extra_uf'])} UF · {option['plazo_extra_dias']} días · "
                     f"margen {percent(option['margen_ratio'])} · {verdict}")
    if snapshot["events"]:
        lines += ["", "ÚLTIMOS EVENTOS"]
        for event in snapshot["events"]:
            lines.append(f"- {event.get('created_at', '')[:16].replace('T', ' ')} · {describe_event(event)}")
    if note and note.strip():
        lines += ["", "NOTA DEL EQUIPO", note.strip()]
    lines += ["", "—", f"Enviado por el servicio de correo de {PRODUCT}. Fuente: {snapshot['source']}.",
              "Las alternativas pendientes requieren revisión profesional antes de comprometer la oferta."]
    return {"subject": " ".join(subject.split()), "body": "\n".join(lines) + "\n"}


# Sin dependencias de MCP: lo usan el servidor y el despachador automático (agent.py).
def compose(selectors: list[str], note: str | None) -> tuple[list, dict]:
    workers = resolve(selectors)
    snapshot = load_snapshot()
    general = render(snapshot, note=note)
    messages = [
        (worker, build_message(worker, general["subject"], render(snapshot, greeting=worker.name, note=note)["body"]))
        for worker in workers
    ]
    preview = {
        "asunto": general["subject"],
        "cuerpo": messages[0][1].get_content() if messages else general["body"],
        "destinatarios": [{"id": w.id, "nombre": w.name, "correo": w.email} for w in workers],
        "transporte": env("MAIL_TRANSPORT", "outbox"),
        "fuente": snapshot["source"],
    }
    return messages, preview
