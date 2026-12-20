from contextlib import contextmanager
from io import BytesIO
from unittest import TestCase
from unittest.mock import patch
from urllib.parse import urlsplit
from uuid import uuid4
from zipfile import ZipFile

from fastapi.testclient import TestClient
from openpyxl import Workbook, load_workbook
from pypdf import PdfReader
from reportlab.pdfgen.canvas import Canvas

from domino.api import audit_files, audits
from domino.api.main import app


def workbook():
    book = Workbook()
    book.active.append(["Campo", "Valor"])
    book.active.append(["Nombre de la obra", "Proyecto de ensayo"])
    book.active.append(["Tipología", "habitacional"])
    book.active["C1"] = "=1+1"
    data = BytesIO()
    book.save(data)
    return data.getvalue()


class FileEdits(TestCase):
    def test_excel_applies_only_the_selected_change(self):
        content = workbook()
        document = audit_files.audit("ficha.xlsx", content)
        choice = next(item for item in document["changes"] if item["before"] == "habitacional")
        out = load_workbook(BytesIO(audit_files.improve("ficha.xlsx", content, [choice])))
        self.assertEqual(out.active["B3"].value, "residencial")
        self.assertEqual(out.active["A2"].value, "Nombre de la obra")
        self.assertEqual(out.active["C1"].value, "=1+1")

    def test_pdf_changes_selectable_text_on_the_original_page(self):
        data = BytesIO()
        page = Canvas(data)
        page.drawString(50, 700, "Presupuesto total: 8.450 UF")
        page.drawString(50, 670, "Nivel de acceso libre")
        page.showPage()
        page.drawString(50, 700, "Anexo")
        page.save()
        content = data.getvalue()
        audit = audit_files.audit("ficha.pdf", content)
        self.assertEqual(len(audit["changes"]), 1)
        output = PdfReader(BytesIO(audit_files.improve("ficha.pdf", content, audit["changes"])))
        self.assertIn("Presupuesto total: 8450 UF", output.pages[0].extract_text())
        self.assertNotIn("8.450", output.pages[0].extract_text())
        self.assertIn("Nivel de acceso libre", output.pages[0].extract_text())
        self.assertIn("Anexo", output.pages[1].extract_text())

    def test_word_and_powerpoint_keep_other_package_parts(self):
        for suffix, location, ns in (
            ("docx", "word/document.xml", audit_files.DOCX_TEXT),
            ("pptx", "ppt/slides/slide1.xml", audit_files.PPTX_TEXT),
        ):
            with self.subTest(format=suffix):
                data = BytesIO()
                with ZipFile(data, "w") as package:
                    package.writestr(location, f'<root xmlns:t="{ns[1:].split("}")[0]}"><t:t>Tipo: habitacional</t:t></root>')
                    package.writestr("other", b"unchanged")
                filename = f"ficha.{suffix}"
                audit = audit_files.audit(filename, data.getvalue())
                self.assertTrue(audit["changes"])
                corrected = audit_files.improve(filename, data.getvalue(), audit["changes"])
                with ZipFile(BytesIO(corrected)) as package:
                    self.assertIn(b"residencial", package.read(location))
                    self.assertEqual(package.read("other"), b"unchanged")


class AuditApi(TestCase):
    def test_email_link_confirms_the_edits_and_cad_remains_manual(self):
        audit_id = uuid4()
        token = "c" * 43
        rows = {}

        def save(_id, project, files):
            for i, (report, source) in enumerate(files, 1):
                rows[i] = dict(report=report, source=source, project=project, created=None, approved=None,
                               corrected=None, approved_at=None)
            return audit_id, token

        @contextmanager
        def review(key, position, credential, *, write=False):
            yield position, rows.get(position) if key == audit_id and credential == token else None

        def confirm(position, _id, _position, selected, corrected):
            rows[position].update(approved=selected, corrected=corrected)

        with (TestClient(app) as client,
              patch.multiple(audits.audit_store, save=save, review=review, confirm=confirm),
              patch.object(audits.feedback, "enabled", return_value=True),
              patch.object(audits.feedback, "send", return_value={"sent": True}) as send):
            reply = client.post("/api/audits", data={"project_id": "test", "project": "Obra de ensayo",
                         "manual_names": "Plano.dwg", "enviar_correo": "true"}, files={"files": ("Ficha.xlsx", workbook())})
            self.assertEqual(reply.status_code, 201, reply.text)
            result = reply.json()
            self.assertEqual(result["files"][1]["state"], "manual")
            *_, body, attachment = send.call_args.args
            self.assertLess(len(body), 300)
            report = PdfReader(BytesIO(attachment[1]))
            self.assertIn("Plano.dwg", "".join(page.extract_text() for page in report.pages))
            anchors = [a.get_object()["/A"]["/URI"] for page in report.pages for a in page.get("/Annots", [])]
            self.assertIn(result["files"][0]["url"], anchors)

            _, _, key, position, access = urlsplit(result["files"][0]["url"]).fragment.split("/")
            path = f"/api/audits/{key}/{position}"
            headers = {"Authorization": "Bearer " + access}
            self.assertEqual(client.get(path, headers={"Authorization": "Bearer " + "d" * 43}).status_code, 404)
            case = client.get(path, headers=headers).json()
            self.assertNotIn("target", case["changes"][0])
            self.assertEqual(client.get(path + "/download", headers=headers).status_code, 404)
            selected = [case["changes"][0]["id"]]
            self.assertEqual(client.post(path + "/approve", headers=headers, json={"selected": selected}).status_code, 200)
            self.assertEqual(client.get(path + "/download", headers=headers).content[:2], b"PK")
            self.assertEqual(client.post(f"/api/audits/{key}/2/approve", headers=headers,
                                         json={"selected": ["1"]}).status_code, 422)
