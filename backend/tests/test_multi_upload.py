"""Expediente con varios archivos: se leen uno por uno y se unen en una sola ficha versionada."""

from io import BytesIO
import os
from pathlib import Path
import sys
from unittest import TestCase
from unittest.mock import patch

os.environ.setdefault("KB_SOURCE", "off")

from fastapi.testclient import TestClient  # noqa: E402
from openpyxl import Workbook  # noqa: E402

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
sys.path.insert(0, str(Path(__file__).resolve().parents[2]))

from domino.api import main as api_main  # noqa: E402

PROJECT = "/api/projects/PRJ-PROV-001"


def workbook(headers: list[str], *rows: list) -> bytes:
    book = Workbook()
    sheet = book.active
    sheet.append(headers)
    for row in rows:
        sheet.append(row)
    output = BytesIO()
    book.save(output)
    return output.getvalue()


SHEET_FILE = workbook(["pisos", "superficie_total_m2", "plazo_dias", "documentos_presentes"],
                      [5, 2000, 420, "plano_sanitario"])
SURVEY_FILE = workbook(["terreno_m2", "altura_m", "pisos"], [2100, 15, 6])
BUDGET_FILE = workbook(["codigo", "partida", "unidad", "cantidad", "precio_unitario_uf"],
                       ["PART-01", "Tubería sanitaria", "ml", 120, 0.8], ["PART-02", "Excavación", "m3", 40, None])


class MultiUploadTest(TestCase):
    def setUp(self):
        self.enterContext(patch.dict(os.environ, {"DEMO_REPLAY": "1", "KB_SOURCE": "off", "MAIL_AUTO": "0"}))
        self.http = self.enterContext(TestClient(api_main.app))
        self.http.post("/api/demo/reset").raise_for_status()

    def extract(self, name: str, content: bytes, **fields):
        response = self.http.post(f"{PROJECT}/documents/extract", data=fields, files={"file": (name, content)})
        self.assertEqual(response.status_code, 200, response.text)
        return response.json()

    def test_files_are_read_one_by_one_and_merged_in_one_version(self):
        before = self.http.get(f"{PROJECT}/sheet").json()["version_id"]
        first = self.extract("ficha.xlsx", SHEET_FILE)
        self.assertEqual((first["estado"], first["en_cola"]), ("leido", 1))
        self.assertEqual(first["campos"]["pisos"]["valor"], 5)
        self.assertEqual(set(first["campos"]), {"pisos", "superficie_total_m2", "plazo_dias"})
        second = self.extract("levantamiento.xlsx", SURVEY_FILE)
        # El segundo archivo dice 6 pisos: queda el primero y se informa el conflicto.
        self.assertEqual([(c["campo"], c["valor_usado"], c["valor_descartado"]) for c in second["conflictos"]],
                         [("pisos", 5, 6)])
        budget = self.extract("presupuesto.xlsx", BUDGET_FILE)
        self.assertEqual(budget["partidas"], 2)
        self.assertEqual(len(self.http.get(f"{PROJECT}/documents/staged").json()), 3)

        result = self.http.post(f"{PROJECT}/documents/commit")
        self.assertEqual(result.status_code, 200, result.text)
        body = result.json()
        sheet = body["sheet"]
        self.assertNotEqual(body["version_id"], before)
        self.assertEqual(body["archivos"], ["ficha.xlsx", "levantamiento.xlsx", "presupuesto.xlsx"])
        self.assertEqual((sheet["pisos"], sheet["terreno_m2"], sheet["altura_m"], sheet["plazo_dias"]), (5, 2100, 15, 420))
        self.assertEqual([item["code"] for item in sheet["budget_items"]], ["PART-01", "PART-02"])
        self.assertIn("plano_sanitario", sheet["documentos_presentes"])
        self.assertIn("presupuesto", sheet["documentos_presentes"])
        self.assertEqual(sheet["field_evidence"]["terreno_m2"][0]["ref"], "levantamiento.xlsx@rev_A")
        self.assertEqual(sheet["field_evidence"]["budget_items.1.code"][0]["ref"], "presupuesto.xlsx@rev_A")
        self.assertIn("budget_items.1.unit_cost_uf", body["campos_faltantes"])
        self.assertEqual(self.http.get(f"{PROJECT}/documents/staged").json(), [])
        # La versión anterior se conserva.
        self.assertEqual(self.http.get(f"{PROJECT}/sheet", params={"version_id": before}).status_code, 200)

    def test_bad_and_repeated_files_are_reported_without_entering_the_queue(self):
        self.assertEqual(self.extract("nota.txt", b"hola")["estado"], "sin_lectura")
        self.assertEqual(self.extract("vacio.xlsx", workbook(["sin_relacion"], ["x"]))["estado"], "sin_datos")
        self.extract("ficha.xlsx", SHEET_FILE)
        self.assertEqual(self.extract("copia.xlsx", SHEET_FILE)["estado"], "repetido")
        self.assertEqual(len(self.http.get(f"{PROJECT}/documents/staged").json()), 1)

    def test_origin_must_match_and_commit_needs_files(self):
        self.assertEqual(self.http.post(f"{PROJECT}/documents/commit").status_code, 409)
        self.extract("ficha.xlsx", SHEET_FILE)
        mixed = self.http.post(f"{PROJECT}/documents/extract", data={"data_origin": "real"},
                               files={"file": ("levantamiento.xlsx", SURVEY_FILE)})
        self.assertEqual(mixed.status_code, 422)
        self.http.post(f"{PROJECT}/documents/staged/clear").raise_for_status()
        self.assertEqual(self.http.get(f"{PROJECT}/documents/staged").json(), [])

    def test_reset_empties_the_queue(self):
        self.extract("ficha.xlsx", SHEET_FILE)
        self.http.post("/api/demo/reset").raise_for_status()
        self.assertEqual(self.http.get(f"{PROJECT}/documents/staged").json(), [])
