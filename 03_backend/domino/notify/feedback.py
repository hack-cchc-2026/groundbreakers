"""Correo de feedback por cada subida de archivos y cada caso revisado (ver AGENTE_CORREO.md).

Con `MAIL_FEEDBACK=1`, la API manda un correo al grupo `MAIL_FEEDBACK_GROUP` de `destinatarios.json`
(por defecto el de `MAIL_AUTO_GROUP`, `equipo`) cada vez que alguien sube archivos o se revisa un caso.
El texto lo arman reglas fijas: no pasa por un modelo de lenguaje. Cada subida o caso genera un solo
correo, y hay un tope de correos de feedback por hora. Por defecto está apagado.
"""

from datetime import datetime, timedelta, timezone
import os
import textwrap

from .agent import _lock, load_ledger, save_ledger
from .mailer import MailError, build_message, deliver, env, resolve

HOURLY_LIMIT = 30
OUTCOMES = {"ok": "Viable", "blocked": "No viable", "missing": "Faltan datos"}
FOOTER = ("GroundZero. Este correo lo arman reglas fijas a partir de {origen}; no lo redacta un modelo de "
          "lenguaje. Lo recibes porque estás en el grupo «{grupo}».")


def enabled() -> bool:
    return env("MAIL_FEEDBACK", "0") == "1"


def group() -> str:
    return env("MAIL_FEEDBACK_GROUP") or env("MAIL_AUTO_GROUP", "equipo") or "equipo"


def wrap(text: str, indent: str = "  ", after: str | None = None) -> str:
    return textwrap.fill(" ".join(str(text).split()), width=88, initial_indent=indent,
                         subsequent_indent=indent if after is None else after)


def footer(origin: str) -> str:
    return "—\n" + wrap(FOOTER.format(origen=origin, grupo=group()), "")


def case_mail(case: dict) -> tuple[str, str]:
    """Asunto y cuerpo del correo de un caso revisado."""
    outcome = OUTCOMES[case["estado"]]
    reviewer = ("agente de revisión de casos" if case["origen"] == "agente" else
                "reglas locales de la app (el agente no respondió o no conoce este proyecto)")
    lines = ["Hola:", "", f"Se registró un caso en «{case['proyecto']}» y ya tiene revisión.", "",
             f"Caso {case['caso']}", wrap(f"«{case['descripcion']}»"), "",
             f"Resultado: {outcome}" + (f" · {case['tema']}" if case.get("tema") else ""), f"Revisión: {reviewer}.", ""]
    if case.get("motivo"):
        lines += ["Por qué", wrap(case["motivo"]), ""]
    if case.get("pasos"):
        lines += ["Qué hacer" if case["estado"] != "ok" else "Próximos pasos",
                  *(wrap(step, "  - ", "    ") for step in case["pasos"]), ""]
    elif case["estado"] != "ok":
        lines += ["Qué hacer", wrap("Ajusta la propuesta en la app y vuelve a evaluarla."), ""]
    lines.append(footer("la revisión del caso"))
    subject = f"GroundZero · {case['proyecto']} · Caso {case['caso']}: {outcome}"
    return subject, "\n".join(lines) + "\n"


def synchronous() -> bool:
    """MAIL_FEEDBACK_SYNC=1 envía dentro de la petición. En Vercel la función se congela al responder."""
    return os.getenv("MAIL_FEEDBACK_SYNC", "0") == "1"


def last_error() -> str | None:
    """Error del último correo de feedback, si no salió. La app lo muestra para no anunciar envíos que fallan."""
    with _lock:
        events = [item for item in load_ledger()["events"].values() if str(item.get("kind", "")).startswith("feedback")]
    last = max(events, key=lambda item: item["at"], default=None)
    return last["error"] if last and not last.get("sent") and last.get("error") else None


def send(key: str, kind: str, subject: str, body: str, attachment=None) -> dict:
    """Envía el correo una sola vez por clave. Devuelve el registro que queda en `.outbox/despachos.json`."""
    with _lock:
        ledger = load_ledger()
        previous = ledger["events"].get(key)
        if previous and (previous.get("sent") or previous.get("pending")):
            return {**previous, "duplicate": True}
        now = datetime.now(timezone.utc)
        since = now - timedelta(hours=1)
        recent = sum(1 for item in ledger["events"].values()
                     if str(item.get("kind", "")).startswith("feedback") and item.get("sent")
                     and datetime.fromisoformat(item["at"]) >= since)
        record = {"at": now.isoformat(), "kind": kind, "group": group(), "subject": subject, "sent": False,
                  "pending": True}
        if recent >= HOURLY_LIMIT:
            record.update(pending=False, error=f"Tope de {HOURLY_LIMIT} correos de feedback por hora.")
        ledger["events"][key] = record
        save_ledger(ledger)
    if record["pending"]:
        try:
            workers = resolve([record["group"]])
            sent = deliver([(worker, build_message(worker, subject, body, attachment)) for worker in workers])
            record.update(sent=True, transport=env("MAIL_TRANSPORT", "outbox").lower(),
                          recipients=[item["id"] for item in sent])
        except MailError as error:
            record["error"] = str(error)  # sin «sent»: una nueva subida con los mismos archivos lo reintenta
        record["pending"] = False
        with _lock:
            ledger = load_ledger()
            ledger["events"][key] = record
            save_ledger(ledger)
    return record
