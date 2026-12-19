"""Feedback por correo de cada subida de archivos y de cada caso revisado, sin red (transporte outbox)."""

from email import message_from_bytes, policy
from io import BytesIO
import json
import os
from pathlib import Path
import sys
from tempfile import TemporaryDirectory
import time
from unittest import TestCase
from unittest.mock import patch

from fastapi.testclient import TestClient
from openpyxl import Workbook

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from domino.api.file_feedback import diagnose  # noqa: E402
from domino.api.main import app  # noqa: E402
from test_ingestion import pdf  # noqa: E402

WORKERS = {"trabajadores": [
    {"id": "a", "nombre": "Ana Equipo", "correo": "ana@example.com", "rol": "Equipo", "grupos": ["equipo"]},
    {"id": "b", "nombre": "Beto Obra", "correo": "beto@example.com", "rol": "Obra", "grupos": ["obra"]},
]}
CASE = {"proyecto_id": "p-123", "proyecto": "Edificio de ensayo", "caso": 2, "inicio": 1766170000000,
        "descripcion": "Cambio de proveedor. El costo es de 950 UF y el presupuesto es de 900 UF.",
        "estado": "blocked", "tema": "Presupuesto", "motivo": "La cotización supera el presupuesto en 50 UF.",
        "pasos": ["Reducir la cotización en 50 UF o más."], "origen": "reglas"}


def book(rows: list[tuple], budget_header: list[str], subtotal: bool = False) -> bytes:
    workbook = Workbook()
    sheet = workbook.active
    sheet.title = "Ficha"
    for row in rows:
        sheet.append(list(row))
    costs = workbook.create_sheet("Presupuesto")
    costs.append(budget_header)
    costs.append(["1.1", "Instalación de faenas", "gl", 1, 2850])
    if subtotal:
        costs.append([None, "Subtotal", None, None, None])
    output = BytesIO()
    workbook.save(output)
    return output.getvalue()


WRONG = book([("Constructora de ensayo SpA",), ("Ficha técnica",), (), ("Campo", "Valor"),
              ("Nombre de la obra", "Edificio de ensayo"), ("Ubicación", "Ñuñoa, Región Metropolitana"),
              ("Tipología", "Habitacional"), ("Superficie construida (m2)", "9.840 m²"),
              ("Presupuesto total (UF)", "UF 286.400"), ("Plazo", "22 meses"), ("Arquitecto", "Ficticio")],
             ["Código", "Partida", "Unidad", "Cantidad", "Precio unitario"], subtotal=True)
RIGHT = book([("Campo", "Valor"), ("Nombre del proyecto", "Edificio de ensayo"), ("Comuna", "Ñuñoa"),
              ("Tipología", "residencial"), ("Número de pisos", 14), ("Superficie construida (m2)", 9840),
              ("Presupuesto total (UF)", 286400), ("Plazo (días)", 660)],
             ["Código", "Partida", "Unidad", "Cantidad", "Precio unitario UF"])


class DiagnoseTest(TestCase):
    def test_each_problem_points_to_the_cell_and_the_fix(self):
        problems = diagnose(WRONG, "ficha.xlsx")
        found = {(item["donde"], item["nivel"]): item for item in problems}
        self.assertIn("3 filas de título", found[("Hoja «Ficha», filas 1 a 3", "error")]["texto"])
        self.assertEqual(found[("Ficha!A5", "error")]["correccion"], "Cambia la etiqueta a «Nombre del proyecto».")
        self.assertIn("«Ñuñoa»", found[("Ficha!A6", "error")]["correccion"])
        self.assertIn("«residencial»", found[("Ficha!B7", "error")]["correccion"])
        self.assertIn("se leyó como 9,84", found[("Ficha!B8", "aviso")]["texto"])
        self.assertIn("286400", found[("Ficha!B9", "error")]["correccion"])
        self.assertIn("660", found[("Ficha!B10", "error")]["correccion"])
        self.assertIn("«Precio unitario UF»", found[("Presupuesto!E1", "error")]["correccion"])
        self.assertIn("«Arquitecto»", found[("Hoja «Ficha»", "aviso")]["texto"])
        self.assertIn("La fila 3 no tiene", found[("Hoja «Presupuesto»", "aviso")]["texto"])
        self.assertEqual([item["nivel"] for item in problems], sorted((item["nivel"] for item in problems),
                                                                      key=lambda level: level != "error"))

    def test_clean_file_and_other_formats(self):
        self.assertEqual(diagnose(RIGHT, "ficha.xlsx"), [])
        scanned = diagnose(pdf([]), "escaneo.pdf")
        self.assertIn("no tiene texto seleccionable", scanned[0]["texto"])
        lines = diagnose(pdf(["Obra: Edificio de ensayo", "Presupuesto total (UF): 341.010 UF"],
                             ["Obra: Edificio de ensayo"]), "memoria.pdf")
        self.assertEqual(sum("«Obra: Edificio de ensayo»" in item["texto"] for item in lines), 1)
        self.assertIn("se leyó como 341,01", next(item for item in lines if item["nivel"] == "aviso")["texto"])
        self.assertEqual(diagnose(b"no es un excel", "roto.xlsx")[0]["nivel"], "error")


class MailCase(TestCase):
    """API con transporte outbox y un grupo de destinatarios de prueba."""

    def setUp(self):
        self.tmp = Path(self.enterContext(TemporaryDirectory()))
        (self.tmp / "destinatarios.json").write_text(json.dumps(WORKERS), encoding="utf-8")
        self.enterContext(patch.dict(os.environ, {
            "DEMO_REPLAY": "1", "INGEST_FALLBACK": "0", "MAIL_AUTO": "0", "MAIL_FEEDBACK": "1",
            "MAIL_FEEDBACK_GROUP": "equipo", "MAIL_TRANSPORT": "outbox", "MAIL_OUTBOX_DIR": str(self.tmp / "out"),
            "MAIL_RECIPIENTS_FILE": str(self.tmp / "destinatarios.json")}))
        self.http = self.enterContext(TestClient(app))

    def mails(self, count: int) -> list:
        deadline = time.monotonic() + 5
        while time.monotonic() < deadline:
            files = sorted((self.tmp / "out").glob("*.eml")) if (self.tmp / "out").exists() else []
            if len(files) >= count:
                break
            time.sleep(0.05)
        return [message_from_bytes(path.read_bytes(), policy=policy.default) for path in files]

    def preview(self, content: bytes, **data):
        return self.http.post("/api/ingest/preview", files=[("files", ("ficha.xlsx", content))], data=data)


class FeedbackMailTest(MailCase):
    def test_upload_sends_one_mail_to_the_group_with_fixes(self):
        result = self.preview(WRONG, otros=["Planos.dwg"]).raise_for_status().json()
        self.assertEqual(result["correo"], {"estado": "en_cola", "grupo": "equipo"})
        self.assertTrue(result["archivos"][0]["problemas"])
        [mail] = self.mails(1)
        self.assertEqual(mail["To"], "Ana Equipo <ana@example.com>")
        self.assertIn("hay que corregir", mail["Subject"])
        body = mail.get_content()
        self.assertIn("Corrección: Cambia la etiqueta a «Nombre del proyecto».", body)
        self.assertIn("Planos.dwg", body)
        self.preview(WRONG, otros=["Planos.dwg"]).raise_for_status()  # misma subida: no repite el correo
        time.sleep(0.3)
        self.assertEqual(len(self.mails(1)), 1)

    def test_corrected_file_reads_clean_and_case_mail(self):
        result = self.preview(RIGHT, proyecto="Edificio de ensayo", contexto="expediente").raise_for_status().json()
        self.assertEqual(result["campos"]["presupuesto_total_uf"]["valor"], 286400)
        self.assertEqual(self.http.post("/api/notify/caso", json=CASE).status_code, 202)
        self.http.post("/api/notify/caso", json=CASE).raise_for_status()
        self.assertEqual(self.http.post("/api/notify/caso", json={**CASE, "estado": "raro"}).status_code, 422)
        mails = self.mails(2)
        self.assertEqual(len(mails), 2)
        subjects = sorted(mail["Subject"] for mail in mails)
        self.assertEqual(subjects, ["GroundZero · Edificio de ensayo · Caso 2: No viable",
                                    "GroundZero · Edificio de ensayo · Revisión de ficha.xlsx: todo en orden"])
        case = next(mail for mail in mails if "Caso 2" in mail["Subject"]).get_content()
        self.assertIn("Reducir la cotización en 50 UF o más.", case)

    def test_disabled_by_default(self):
        with patch.dict(os.environ, {"MAIL_FEEDBACK": "0"}):
            self.assertEqual(self.preview(RIGHT).json()["correo"], {"estado": "desactivado"})
            self.assertEqual(self.http.post("/api/notify/caso", json=CASE).json(), {"estado": "desactivado"})
        time.sleep(0.3)
        self.assertFalse((self.tmp / "out").exists() and list((self.tmp / "out").glob("*.eml")))


class SmtpConfigTest(TestCase):
    def test_bad_app_password_is_explained_and_reported_on_next_upload(self):
        tmp = Path(self.enterContext(TemporaryDirectory()))
        (tmp / "destinatarios.json").write_text(json.dumps(WORKERS), encoding="utf-8")
        self.enterContext(patch.dict(os.environ, {
            "DEMO_REPLAY": "1", "MAIL_AUTO": "0", "MAIL_FEEDBACK": "1", "MAIL_FEEDBACK_GROUP": "equipo",
            "MAIL_TRANSPORT": "smtp", "GMAIL_SENDER": "envios@example.com", "GMAIL_APP_PASSWORD": "abcd efgh ijkl mnop\"x",
            "MAIL_OUTBOX_DIR": str(tmp / "out"), "MAIL_RECIPIENTS_FILE": str(tmp / "destinatarios.json")}))
        from domino.notify import feedback
        with patch("smtplib.SMTP_SSL") as smtp:
            record = feedback.send("feedback:prueba", "feedback_archivos", "Asunto", "Cuerpo")
            smtp.assert_not_called()  # no intenta iniciar sesión con una clave mal copiada
        self.assertFalse(record["sent"])
        self.assertIn("16 letras", record["error"])
        self.assertIn("16 letras", feedback.last_error())
        with TestClient(app) as http, patch("smtplib.SMTP_SSL"):
            mail = http.post("/api/ingest/preview", files=[("files", ("ficha.xlsx", RIGHT))]).json()["correo"]
        self.assertIn("16 letras", mail["ultimo_error"])


class DossierFeedbackTest(MailCase):
    """Expedientes de main: subida uno por uno, láminas PDF leídas por formato e historial."""

    def test_each_expediente_file_sends_its_review_with_the_project_name(self):
        reply = self.http.post("/api/projects/PRJ-PROV-001/documents/extract", data={"data_origin": "sintetico"},
                               files={"file": ("ficha.xlsx", WRONG)}).raise_for_status().json()
        self.assertEqual(reply["correo"]["estado"], "en_cola")
        self.assertTrue(any(item["nivel"] == "error" for item in reply["problemas"]))
        [mail] = self.mails(1)
        self.assertIn("Revisión de ficha.xlsx: hay que corregir", mail["Subject"])
        self.assertNotIn("Proyecto nuevo", mail["Subject"])
        self.http.post("/api/projects/PRJ-PROV-001/documents/staged/clear").raise_for_status()

    def test_layout_pdfs_are_not_flagged_and_history_sends_nothing(self):
        from test_dossiers import pdfs

        current = self.http.post("/api/ingest/preview", files=pdfs("PR-A01")).raise_for_status().json()
        read = [item for item in current["archivos"] if item["estado"] == "leido" and item["campos"]]
        self.assertTrue(read)
        for item in read:  # las láminas sin «campo: valor» se leen por formato: no es un error de la ficha
            self.assertFalse([p for p in item["problemas"] if p.get("campo") == "*"], item["archivo"])
        self.assertEqual(current["correo"]["estado"], "en_cola")
        self.assertEqual(len(self.mails(1)), 1)
        history = self.http.post("/api/ingest/preview", files=pdfs("PR-H09"),
                                 data={"data_origin": "historico"}).raise_for_status().json()
        self.assertNotIn("correo", history)
        self.assertNotIn("_digests", history)
        self.assertFalse(any("problemas" in item for item in history["archivos"]))
        time.sleep(0.3)
        self.assertEqual(len(self.mails(1)), 1)
