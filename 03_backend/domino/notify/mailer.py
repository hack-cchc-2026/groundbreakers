"""Gmail delivery restricted to the workers listed in the recipients file.

Transports (MAIL_TRANSPORT):
- outbox (default): writes one .eml per worker in MAIL_OUTBOX_DIR; nothing leaves the machine.
- smtp: Gmail SMTP with an app password (GMAIL_SENDER, GMAIL_APP_PASSWORD).
- api: Gmail API users.messages.send with an OAuth refresh token for the gmail.send scope
  (GMAIL_SENDER, GMAIL_CLIENT_ID, GMAIL_CLIENT_SECRET, GMAIL_REFRESH_TOKEN).
- resend: Resend API (RESEND_API_KEY, RESEND_FROM). With the onboarding@resend.dev test sender,
  Resend only delivers to the account owner's address; other recipients need a verified domain.
"""

import base64
from dataclasses import dataclass
from datetime import datetime, timezone
from email.message import EmailMessage
from email.utils import formataddr, formatdate, make_msgid
import json
import os
from pathlib import Path
import re
import smtplib
import ssl
from urllib.error import HTTPError, URLError
from urllib.parse import urlencode
from urllib.request import Request, urlopen

ROOT = Path(__file__).resolve().parents[3]
HERE = Path(__file__).resolve().parent
MAX_RECIPIENTS = 50
EMAIL = re.compile(r"^[^@\s<>,;]+@[^@\s<>,;]+\.[^@\s<>,;]+$")
TOKEN_URL = "https://oauth2.googleapis.com/token"
SEND_URL = "https://gmail.googleapis.com/gmail/v1/users/me/messages/send"
RESEND_URL = "https://api.resend.com/emails"


class MailError(Exception):
    pass


@dataclass(frozen=True)
class Worker:
    id: str
    name: str
    email: str
    role: str
    groups: tuple[str, ...]

    def public(self) -> dict:
        return {"id": self.id, "nombre": self.name, "correo": self.email, "rol": self.role, "grupos": list(self.groups)}


def env(name: str, default: str = "") -> str:
    return os.getenv(name, default).strip()


def recipients_file() -> Path:
    return Path(env("MAIL_RECIPIENTS_FILE") or HERE / "destinatarios.json")


def outbox_dir() -> Path:
    return Path(env("MAIL_OUTBOX_DIR") or ROOT / ".outbox")


def load_workers() -> list[Worker]:
    # En Vercel no hay archivo local: MAIL_RECIPIENTS_JSON trae el mismo contenido como variable secreta.
    inline = env("MAIL_RECIPIENTS_JSON")
    path = Path("MAIL_RECIPIENTS_JSON") if inline else recipients_file()
    if not inline and not path.exists():
        raise MailError(f"Falta {path.name}. Copia destinatarios.example.json y registra a los trabajadores.")
    try:
        rows = json.loads(inline or path.read_text(encoding="utf-8"))["trabajadores"]
    except (ValueError, KeyError, TypeError) as error:
        raise MailError(f"{path.name} debe tener una lista 'trabajadores'.") from error
    workers, seen = [], set()
    for row in rows:
        worker = Worker(
            id=str(row.get("id", "")).strip(), name=str(row.get("nombre", "")).strip(),
            email=str(row.get("correo", "")).strip(), role=str(row.get("rol", "")).strip(),
            groups=tuple(str(group).strip() for group in row.get("grupos", []) if str(group).strip()),
        )
        if not worker.id or not worker.name or not EMAIL.match(worker.email):
            raise MailError(f"Trabajador inválido en {path.name}: revisa id, nombre y correo.")
        if worker.id in seen:
            raise MailError(f"El id {worker.id} está repetido en {path.name}.")
        seen.add(worker.id)
        workers.append(worker)
    return workers


def resolve(selectors: list[str]) -> list[Worker]:
    """Turn worker ids, group names or 'todos' into registered workers. Raw addresses are refused."""
    workers = load_workers()
    wanted = [item.strip() for item in selectors if item and item.strip()]
    if not wanted:
        raise MailError("Indica al menos un trabajador, un grupo o 'todos'.")
    if any("@" in item for item in wanted):
        raise MailError("Solo se envía a trabajadores registrados: usa su id o un grupo, no una dirección.")
    chosen: dict[str, Worker] = {}
    unknown = []
    for item in wanted:
        matches = [w for w in workers if item == "todos" or item == w.id or item in w.groups]
        if not matches:
            unknown.append(item)
        for worker in matches:
            chosen.setdefault(worker.email.lower(), worker)
    if unknown:
        raise MailError("No existen estos trabajadores o grupos: " + ", ".join(unknown) + ".")
    if len(chosen) > MAX_RECIPIENTS:
        raise MailError(f"Máximo {MAX_RECIPIENTS} destinatarios por envío.")
    return list(chosen.values())


def sender() -> str:
    transport = env("MAIL_TRANSPORT", "outbox").lower()
    if transport == "resend":
        address = env("RESEND_FROM") or "onboarding@resend.dev"
        if not EMAIL.match(address):
            raise MailError("RESEND_FROM debe ser una dirección de un dominio verificado en Resend.")
        return address
    address = env("GMAIL_SENDER")
    if transport in ("smtp", "api") and not EMAIL.match(address):
        raise MailError("Configura GMAIL_SENDER con la cuenta de Gmail que envía.")
    return address or "groundzero@localhost"


def build_message(worker: Worker, subject: str, body: str, attachment=None) -> EmailMessage:
    origin = sender()
    message = EmailMessage()
    message["From"] = formataddr(("GroundZero", origin))
    message["To"] = formataddr((worker.name, worker.email))
    message["Subject"] = subject
    message["Date"] = formatdate(localtime=True)
    message["Message-ID"] = make_msgid(domain=origin.rsplit("@", 1)[-1])
    if env("MAIL_REPLY_TO"):
        message["Reply-To"] = env("MAIL_REPLY_TO")
    message.set_content(body)
    if attachment:
        filename, content = attachment
        message.add_attachment(content, maintype="application", subtype="pdf", filename=filename)
    return message


def deliver(messages: list[tuple[Worker, EmailMessage]]) -> list[dict]:
    transport = env("MAIL_TRANSPORT", "outbox").lower()
    if transport == "outbox":
        refs = to_outbox(messages)
    elif transport == "smtp":
        refs = by_smtp(messages)
    elif transport == "api":
        refs = by_api(messages)
    elif transport == "resend":
        refs = by_resend(messages)
    else:
        raise MailError("MAIL_TRANSPORT debe ser outbox, smtp, api o resend.")
    sent = [{"id": worker.id, "correo": worker.email, "ref": ref} for (worker, _), ref in zip(messages, refs)]
    log(transport, messages[0][1]["Subject"], sent)
    return sent


def to_outbox(messages: list[tuple[Worker, EmailMessage]]) -> list[str]:
    folder = outbox_dir()
    folder.mkdir(parents=True, exist_ok=True)
    stamp = datetime.now(timezone.utc).strftime("%Y%m%dT%H%M%S%f")
    refs = []
    for worker, message in messages:
        path = folder / f"{stamp}-{re.sub(r'[^A-Za-z0-9_-]', '_', worker.id)}.eml"
        path.write_bytes(bytes(message))
        refs.append(str(path))
    return refs


def by_smtp(messages: list[tuple[Worker, EmailMessage]]) -> list[str]:
    password = env("GMAIL_APP_PASSWORD").replace(" ", "")
    if not password:
        raise MailError("Configura GMAIL_APP_PASSWORD (contraseña de aplicación de la cuenta que envía).")
    if not re.fullmatch(r"[a-z]{16}", password):
        # Google las entrega como cuatro grupos de cuatro letras; otra forma es un error de copia en .env.
        raise MailError(f"GMAIL_APP_PASSWORD debe tener las 16 letras de la contraseña de aplicación de Google "
                        f"(tiene {len(password)} caracteres sin contar espacios). Revisa comillas o letras de más en .env.")
    refs = []
    try:
        with smtplib.SMTP_SSL("smtp.gmail.com", 465, context=ssl.create_default_context(), timeout=20) as smtp:
            try:
                smtp.login(sender(), password)
            except smtplib.SMTPServerDisconnected as error:
                raise MailError("Gmail cortó la conexión al iniciar sesión: revisa GMAIL_SENDER y "
                                "GMAIL_APP_PASSWORD.") from error
            for _, message in messages:
                smtp.send_message(message)
                refs.append(message["Message-ID"])
    except smtplib.SMTPAuthenticationError as error:
        raise MailError("Gmail rechazó el usuario o la contraseña de aplicación.") from error
    except (smtplib.SMTPException, OSError) as error:
        raise MailError(
            f"No se pudo enviar por SMTP ({type(error).__name__}); alcanzaron a salir {len(refs)} de {len(messages)}."
        ) from error
    return refs


def post_json(request: Request, service: str) -> dict:
    try:
        with urlopen(request, timeout=20) as response:
            return json.load(response)
    except HTTPError as error:
        try:
            detail = json.load(error)
            detail = detail.get("message") or detail.get("error_description") or detail.get("error") or ""
        except (ValueError, AttributeError, OSError):
            detail = ""
        detail = f": {str(detail)[:200]}" if detail else ""
        raise MailError(f"{service} respondió HTTP {error.code}{detail}") from error
    except (URLError, TimeoutError, ValueError) as error:
        raise MailError(f"No se pudo conectar con {service}.") from error


def send_each(messages: list[tuple[Worker, EmailMessage]], send) -> list[str]:
    refs = []
    for worker, message in messages:
        try:
            refs.append(send(worker, message))
        except MailError as error:
            raise MailError(f"{error} Alcanzaron a salir {len(refs)} de {len(messages)}.") from error
    return refs


def by_api(messages: list[tuple[Worker, EmailMessage]]) -> list[str]:
    names = ("GMAIL_CLIENT_ID", "GMAIL_CLIENT_SECRET", "GMAIL_REFRESH_TOKEN")
    missing = [name for name in names if not env(name)]
    if missing:
        raise MailError("Faltan variables para la API de Gmail: " + ", ".join(missing) + ".")
    form = urlencode({
        "grant_type": "refresh_token", "client_id": env(names[0]),
        "client_secret": env(names[1]), "refresh_token": env(names[2]),
    }).encode()
    token = post_json(Request(TOKEN_URL, data=form, method="POST",
                              headers={"Content-Type": "application/x-www-form-urlencoded"}), "Google")
    if "access_token" not in token:
        raise MailError("Google no entregó un token de acceso.")

    def send(_, message):
        raw = base64.urlsafe_b64encode(bytes(message)).decode("ascii")
        return post_json(Request(SEND_URL, data=json.dumps({"raw": raw}).encode(), method="POST", headers={
            "Authorization": f"Bearer {token['access_token']}", "Content-Type": "application/json",
        }), "Google").get("id", "")

    return send_each(messages, send)


def by_resend(messages: list[tuple[Worker, EmailMessage]]) -> list[str]:
    key = env("RESEND_API_KEY")
    if not key:
        raise MailError("Configura RESEND_API_KEY con una clave de la cuenta de Resend.")

    def send(worker, message):
        payload = {"from": str(message["From"]), "to": [worker.email], "subject": str(message["Subject"]),
                   "text": message.get_body(preferencelist=("plain",)).get_content()}
        attachments = [{"filename": part.get_filename(), "content": base64.b64encode(part.get_payload(decode=True)).decode()}
                       for part in message.iter_attachments()]
        if attachments:
            payload["attachments"] = attachments
        if message["Reply-To"]:
            payload["reply_to"] = [str(message["Reply-To"])]
        return post_json(Request(RESEND_URL, data=json.dumps(payload).encode(), method="POST", headers={
            "Authorization": f"Bearer {key}", "Content-Type": "application/json",
            "User-Agent": "groundzero-mail/0.1", "Idempotency-Key": str(message["Message-ID"]).strip("<>"),
        }), "Resend").get("id", "")

    return send_each(messages, send)


def log(transport: str, subject: str, sent: list[dict]) -> None:
    folder = outbox_dir()
    folder.mkdir(parents=True, exist_ok=True)
    entry = {
        "at": datetime.now(timezone.utc).isoformat(), "transport": transport,
        "subject": subject, "recipients": [item["id"] for item in sent],
    }
    with (folder / "envios.jsonl").open("a", encoding="utf-8") as handle:
        handle.write(json.dumps(entry, ensure_ascii=False) + "\n")
