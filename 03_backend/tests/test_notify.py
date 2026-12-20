import asyncio
import base64
from email import message_from_bytes, policy
from importlib.util import find_spec
from io import BytesIO
import json
import os
from pathlib import Path
import sys
from tempfile import TemporaryDirectory
from unittest import TestCase, skipUnless
from unittest.mock import MagicMock, patch
from urllib.error import HTTPError

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from domino.notify import mailer, summary  # noqa: E402

WORKERS = {"trabajadores": [
    {"id": "jefe-obra", "nombre": "Ana Obra", "correo": "ana@example.com", "rol": "Jefa de obra", "grupos": ["obra"]},
    {"id": "ot", "nombre": "Beto Técnico", "correo": "beto@example.com", "rol": "Oficina técnica", "grupos": ["oficina"]},
    {"id": "prevencion", "nombre": "Carla Riesgos", "correo": "carla@example.com", "rol": "Prevención", "grupos": ["obra"]},
]}


class MailEnv(TestCase):
    def setUp(self):
        self.tmp = Path(self.enterContext(TemporaryDirectory()))
        (self.tmp / "destinatarios.json").write_text(json.dumps(WORKERS), encoding="utf-8")
        self.enterContext(patch.dict(os.environ, {
            "MAIL_RECIPIENTS_FILE": str(self.tmp / "destinatarios.json"),
            "MAIL_OUTBOX_DIR": str(self.tmp / "outbox"),
            "MAIL_TRANSPORT": "outbox",
            "MAIL_API_URL": "",
            "GMAIL_SENDER": "equipo@example.com",
        }))



class NotifyTest(MailEnv):
    def messages(self, selectors, note=None):
        snapshot = summary.load_snapshot()
        text = summary.render(snapshot, note=note)
        return [(w, mailer.build_message(w, text["subject"], summary.render(snapshot, greeting=w.name)["body"]))
                for w in mailer.resolve(selectors)]

    def test_summary_reports_case_with_simulated_data_notice(self):
        text = summary.render(summary.load_snapshot(), greeting="Ana", note="Reunión el lunes.")
        body = text["body"]
        self.assertIn("[GroundZero] Edificio demo Providencia", text["subject"])
        self.assertIn("Hola Ana,", body)
        self.assertIn("datos son simulados", body)
        self.assertIn("Versión aprobada vigente: rev_A", body)
        self.assertIn("margen mínimo de 15,00 % sobre una venta de 21.000 UF", body)
        for line in ("A · Dos pisos más: incumple · 16.000 UF · 56 días",
                     "B · Un piso más y planta ampliada: pendiente · 17.500 UF · 42 días · margen 16,67 %",
                     "C · Redistribución interior: incumple", "D · Ampliación horizontal: incumple"):
            self.assertIn(line, body)
        self.assertIn("Esperar el desvío: 18.100 UF · 63 días · margen 13,81 % · no cumple el margen", body)
        self.assertIn("Acopiar (300 UF): 17.800 UF · 49 días · margen 15,24 % · holgura 50 UF", body)
        self.assertIn("Acopiar (350 UF): 17.850 UF · 49 días · margen 15,00 % · holgura 0 UF", body)
        self.assertIn("Acopiar (400 UF): 17.900 UF · 49 días · margen 14,76 % · no cumple el margen", body)
        self.assertIn("NOTA DEL EQUIPO\nReunión el lunes.", body)

    def test_only_registered_workers_receive_mail(self):
        self.assertEqual([w.id for w in mailer.resolve(["obra"])], ["jefe-obra", "prevencion"])
        self.assertEqual(len(mailer.resolve(["todos", "ot"])), 3)
        with self.assertRaisesRegex(mailer.MailError, "no una dirección"):
            mailer.resolve(["intruso@example.com"])
        with self.assertRaisesRegex(mailer.MailError, "fantasma"):
            mailer.resolve(["ot", "fantasma"])
        with self.assertRaisesRegex(mailer.MailError, "al menos"):
            mailer.resolve([" "])

    def test_invalid_recipients_file_is_reported(self):
        (self.tmp / "destinatarios.json").write_text(json.dumps({"trabajadores": [
            {"id": "x", "nombre": "X", "correo": "no-es-correo"}]}), encoding="utf-8")
        with self.assertRaisesRegex(mailer.MailError, "inválido"):
            mailer.load_workers()

    def test_outbox_writes_one_private_message_per_worker(self):
        sent = mailer.deliver(self.messages(["obra"]))
        self.assertEqual([item["id"] for item in sent], ["jefe-obra", "prevencion"])
        first = message_from_bytes(Path(sent[0]["ref"]).read_bytes(), policy=policy.default)
        self.assertEqual(first["To"], "Ana Obra <ana@example.com>")
        self.assertIn("Hola Ana Obra,", first.get_content())
        log = [json.loads(line) for line in (self.tmp / "outbox/envios.jsonl").read_text().splitlines()]
        self.assertEqual(log[0]["recipients"], ["jefe-obra", "prevencion"])
        self.assertEqual(log[0]["transport"], "outbox")

    def test_smtp_transport_uses_gmail_with_app_password(self):
        os.environ.update(MAIL_TRANSPORT="smtp", GMAIL_APP_PASSWORD="abcd efgh ijkl mnop")
        with patch("smtplib.SMTP_SSL") as smtp_class:
            smtp = smtp_class.return_value.__enter__.return_value
            sent = mailer.deliver(self.messages(["ot"]))
        self.assertEqual(smtp_class.call_args.args, ("smtp.gmail.com", 465))
        smtp.login.assert_called_once_with("equipo@example.com", "abcdefghijklmnop")
        self.assertEqual(smtp.send_message.call_count, 1)
        self.assertTrue(sent[0]["ref"].startswith("<"))

    def test_smtp_requires_sender_and_password(self):
        os.environ.update(MAIL_TRANSPORT="smtp", GMAIL_APP_PASSWORD="")
        with self.assertRaisesRegex(mailer.MailError, "GMAIL_APP_PASSWORD"):
            mailer.deliver(self.messages(["ot"]))
        os.environ["GMAIL_SENDER"] = ""
        with self.assertRaisesRegex(mailer.MailError, "GMAIL_SENDER"):
            self.messages(["ot"])

    def test_api_transport_refreshes_token_and_sends_raw_message(self):
        os.environ.update(MAIL_TRANSPORT="api", GMAIL_CLIENT_ID="cid", GMAIL_CLIENT_SECRET="secret",
                          GMAIL_REFRESH_TOKEN="refresh")
        requests = []

        def fake_urlopen(request, timeout):
            requests.append(request)
            reply = {"access_token": "token-1"} if request.full_url == mailer.TOKEN_URL else {"id": "gmail-1"}
            response = MagicMock()
            response.__enter__.return_value = BytesIO(json.dumps(reply).encode())
            return response

        with patch.object(mailer, "urlopen", fake_urlopen):
            sent = mailer.deliver(self.messages(["ot"]))
        self.assertEqual(sent[0]["ref"], "gmail-1")
        self.assertIn(b"grant_type=refresh_token", requests[0].data)
        self.assertEqual(requests[1].full_url, mailer.SEND_URL)
        self.assertEqual(requests[1].get_header("Authorization"), "Bearer token-1")
        raw = json.loads(requests[1].data)["raw"]
        message = message_from_bytes(base64.urlsafe_b64decode(raw), policy=policy.default)
        self.assertEqual(message["To"], "Beto Técnico <beto@example.com>")

    def test_resend_transport_sends_text_with_user_agent(self):
        os.environ.update(MAIL_TRANSPORT="resend", RESEND_API_KEY="re_test", MAIL_REPLY_TO="equipo@example.com")
        requests = []

        def fake_urlopen(request, timeout):
            requests.append(request)
            response = MagicMock()
            response.__enter__.return_value = BytesIO(json.dumps({"id": f"resend-{len(requests)}"}).encode())
            return response

        with patch.object(mailer, "urlopen", fake_urlopen):
            sent = mailer.deliver(self.messages(["obra"]))
        self.assertEqual([item["ref"] for item in sent], ["resend-1", "resend-2"])
        request = requests[0]
        self.assertEqual(request.full_url, mailer.RESEND_URL)
        self.assertEqual(request.get_header("Authorization"), "Bearer re_test")
        self.assertTrue(request.get_header("User-agent"))
        self.assertTrue(request.get_header("Idempotency-key"))
        payload = json.loads(request.data)
        self.assertEqual(payload["to"], ["ana@example.com"])
        self.assertEqual(payload["from"], "GroundZero <onboarding@resend.dev>")
        self.assertEqual(payload["reply_to"], ["equipo@example.com"])
        self.assertIn("Hola Ana Obra,", payload["text"])

    def test_resend_error_explains_partial_delivery(self):
        os.environ.update(MAIL_TRANSPORT="resend", RESEND_API_KEY="re_test")
        calls = []

        def fake_urlopen(request, timeout):
            calls.append(request)
            if len(calls) == 2:
                body = BytesIO(json.dumps({"message": "You can only send testing emails to your own email address"})
                               .encode())
                raise HTTPError(request.full_url, 403, "Forbidden", {}, body)
            response = MagicMock()
            response.__enter__.return_value = BytesIO(b'{"id": "ok"}')
            return response

        with patch.object(mailer, "urlopen", fake_urlopen):
            with self.assertRaisesRegex(mailer.MailError, "HTTP 403: You can only send.*salir 1 de 2"):
                mailer.deliver(self.messages(["obra"]))

    def test_live_status_and_events_come_from_the_api(self):
        from fastapi.testclient import TestClient
        from domino.api.main import app

        with patch.dict(os.environ, {"DEMO_REPLAY": "1"}), TestClient(app) as http:
            http.post("/api/demo/reset").raise_for_status()
            closure = self.load_fixture()["external_closure"]
            http.post("/api/events/external", json={
                "project_id": "PRJ-PROV-001", "type": "external_event", "source": "simulado", "payload": closure,
            }).raise_for_status()
            with patch.object(summary, "fetch_json", lambda base, path: http.get(path).json()):
                snapshot = summary.load_snapshot("http://demo")
        self.assertEqual(snapshot["source"], "API de la demo")
        body = summary.render(snapshot)["body"]
        self.assertIn("ÚLTIMOS EVENTOS", body)
        self.assertIn("Aviso externo en acceso-camiones, días 15–28", body)

    def test_unreachable_api_falls_back_to_fixtures(self):
        snapshot = summary.load_snapshot("http://127.0.0.1:9")
        self.assertIn("la API no respondió", snapshot["source"])
        self.assertEqual(snapshot["events"], [])

    @staticmethod
    def load_fixture():
        from domino.api.demo import load_case
        return load_case()[0]


@skipUnless(find_spec("mcp"), "requiere 03_backend/requirements-mcp.txt")
class McpServerTest(MailEnv):
    def call(self, tool, arguments):
        from mcp import Client
        from domino.notify.server import mcp

        async def run():
            async with Client(mcp) as client:
                listed = {item.name: item for item in (await client.list_tools()).tools}
                result = await client.call_tool(tool, arguments)
                return listed, result.structured_content

        return asyncio.run(run())

    def test_tools_are_listed_with_hints(self):
        listed, result = self.call("list_recipients", {})
        self.assertEqual(set(listed), {"list_recipients", "project_summary", "preview_project_email",
                                       "send_project_email"})
        self.assertTrue(listed["preview_project_email"].annotations.read_only_hint)
        self.assertFalse(listed["send_project_email"].annotations.read_only_hint)
        self.assertEqual(result["grupos"], ["obra", "oficina", "todos"])

    def test_send_requires_confirmation(self):
        _, result = self.call("send_project_email", {"recipients": ["obra"]})
        self.assertFalse(result["enviado"])
        self.assertEqual([item["id"] for item in result["destinatarios"]], ["jefe-obra", "prevencion"])
        self.assertFalse((self.tmp / "outbox").exists())
        _, result = self.call("send_project_email", {"recipients": ["obra"], "confirm": True, "note": "Hola"})
        self.assertTrue(result["enviado"])
        self.assertEqual(len(list((self.tmp / "outbox").glob("*.eml"))), 2)

    def test_raw_addresses_are_refused(self):
        _, result = self.call("send_project_email", {"recipients": ["x@example.com"], "confirm": True})
        self.assertFalse(result["enviado"])
        self.assertIn("no una dirección", result["error"])
