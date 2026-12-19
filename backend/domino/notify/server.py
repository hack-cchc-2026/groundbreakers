"""GroundZero mail MCP server.

Lets an assistant prepare and send, through Gmail, a general project summary to the workers
registered in destinatarios.json. Only registered workers can receive mail: tools take worker
ids, group names or "todos", never raw addresses.

Setup, from the repository root:
    pip install -r backend/requirements-mcp.txt
    cp backend/domino/notify/destinatarios.example.json backend/domino/notify/destinatarios.json
    PYTHONPATH=backend python -m domino.notify.server        # stdio transport

MCP client entry (stdio): command "python", args ["-m", "domino.notify.server"],
env {"PYTHONPATH": "<repo>/backend"}. Variables are read from the environment and from the
repository .env (never committed):
    MAIL_TRANSPORT        outbox (default, writes .eml files), smtp, api or resend
    MAIL_OUTBOX_DIR       folder for .eml files and envios.jsonl (default .outbox/)
    MAIL_RECIPIENTS_FILE  worker list (default backend/domino/notify/destinatarios.json)
    MAIL_API_URL          demo API, e.g. http://127.0.0.1:8000, for live status and events
    MAIL_REPLY_TO         optional Reply-To address
    GMAIL_SENDER          Gmail account that sends (smtp and api)
    GMAIL_APP_PASSWORD    app password of that account (smtp)
    GMAIL_CLIENT_ID, GMAIL_CLIENT_SECRET, GMAIL_REFRESH_TOKEN   OAuth with gmail.send scope (api)
    RESEND_API_KEY        Resend API key (resend)
    RESEND_FROM           sender on a domain verified in Resend (default onboarding@resend.dev,
                          which only delivers to the Resend account owner)
"""

import os
from pathlib import Path
from typing import Annotated, Any

from mcp.server import MCPServer
from mcp.types import ToolAnnotations
from pydantic import Field

from .mailer import ROOT, MailError, build_message, deliver, env, load_workers, resolve
from .summary import load_snapshot, render

Recipients = Annotated[list[str], Field(
    description="Ids de trabajadores, nombres de grupo o 'todos', según destinatarios.json. No direcciones de correo.",
    min_length=1, max_length=50,
)]
Note = Annotated[str | None, Field(
    description="Nota breve del equipo que se agrega al final del correo.", max_length=2000,
)]

mcp = MCPServer(
    "groundzero-correo",
    instructions=(
        "Envía a los trabajadores registrados un resumen general del proyecto. "
        "Usa list_recipients para ver ids y grupos, luego preview_project_email y muestra la vista previa "
        "a la persona. Llama a send_project_email con confirm=true solo cuando la persona apruebe ese envío."
    ),
)
READ_ONLY = ToolAnnotations(read_only_hint=True, open_world_hint=False)


def load_dotenv(path: Path = ROOT / ".env") -> None:
    if not path.exists():
        return
    for line in path.read_text(encoding="utf-8").splitlines():
        key, sep, value = line.strip().partition("=")
        if sep and key and not key.startswith("#"):
            os.environ.setdefault(key.strip(), value.strip().strip("'\""))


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


@mcp.tool(title="Trabajadores registrados", annotations=READ_ONLY)
def list_recipients() -> dict[str, Any]:
    """Lista los trabajadores que pueden recibir correos, con su id, rol y grupos."""
    try:
        workers = load_workers()
    except MailError as error:
        return {"error": str(error), "trabajadores": []}
    groups = sorted({group for worker in workers for group in worker.groups})
    return {"trabajadores": [worker.public() for worker in workers], "grupos": groups + ["todos"]}


@mcp.tool(title="Resumen del proyecto", annotations=READ_ONLY)
def project_summary(note: Note = None) -> dict[str, Any]:
    """Arma el resumen general del proyecto (estado, versiones, alternativas, cierre vial) sin enviarlo."""
    snapshot = load_snapshot()
    return {**render(snapshot, note=note), "fuente": snapshot["source"]}


@mcp.tool(title="Vista previa del correo", annotations=READ_ONLY)
def preview_project_email(recipients: Recipients, note: Note = None) -> dict[str, Any]:
    """Muestra el asunto, el cuerpo y los destinatarios exactos del correo, sin enviarlo."""
    try:
        return compose(recipients, note)[1]
    except MailError as error:
        return {"error": str(error)}


@mcp.tool(
    title="Enviar resumen por correo",
    annotations=ToolAnnotations(read_only_hint=False, destructive_hint=False, idempotent_hint=False,
                                open_world_hint=True),
)
def send_project_email(recipients: Recipients, confirm: bool = False, note: Note = None) -> dict[str, Any]:
    """Envía el resumen del proyecto a los trabajadores indicados. Sin confirm=true solo devuelve la vista previa."""
    try:
        messages, preview = compose(recipients, note)
        if not confirm:
            return {"enviado": False, "motivo": "Falta confirm=true tras la aprobación de la persona.", **preview}
        return {"enviado": True, "transporte": preview["transporte"], "envios": deliver(messages),
                "asunto": preview["asunto"]}
    except MailError as error:
        return {"enviado": False, "error": str(error)}


def main() -> None:
    load_dotenv()
    mcp.run()


if __name__ == "__main__":
    main()
