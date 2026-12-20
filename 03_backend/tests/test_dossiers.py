"""Integración con un subconjunto de los expedientes sintéticos de GroundZero."""

from pathlib import Path
import json
import sys
import tempfile
from unittest import TestCase
from unittest.mock import patch

from fastapi.testclient import TestClient

ROOT = Path(__file__).resolve().parents[2]
sys.path[:0] = [str(ROOT), str(ROOT / "03_backend")]
from domino.api.main import app
from domino.kb import history

SAMPLE = ROOT / "04_frontend" / "src" / "test-fixtures"
PROJECT = "/api/projects/PRJ-PROV-001"


def pdfs(code):
    paths = sorted(SAMPLE.glob(f"*/*/{code}_*/*.pdf"))
    if not paths:
        raise FileNotFoundError(code)
    return [("files", (f.name, f.read_bytes(), "application/pdf")) for f in paths]


class DossierTests(TestCase):
    def setUp(self):
        self.enterContext(patch.dict("os.environ", {"KB_SOURCE":"off", "MAIL_AUTO":"0", "DEMO_REPLAY":"1"}))
        tmp = self.enterContext(tempfile.TemporaryDirectory())
        self.enterContext(patch.object(history, "LOCAL", Path(tmp) / "history.json"))
        self.client = self.enterContext(TestClient(app))

    def compare(self, code):
        base = {"typology": "residencial", "comuna": "Providencia", "pisos": 4, "superficie_total_m2": 1600}
        res = self.client.post("/api/ingest/preview", files=pdfs(code),
                               data={"data_origin": "historico", "comparar_con": json.dumps(base)})
        self.assertEqual(res.status_code, 200, res.text)
        return res.json()

    def test_realized_row_and_sources(self):
        result = self.compare("PR-H09")
        row = result["historico"]
        self.assertEqual((row["pisos"], row["superficie_total_m2"], row["plazo_dias"]), (5, 1900, 56))
        self.assertEqual(row["fecha"], "2020-03-07")
        self.assertEqual(row["ajuste_sanitario_uf"], 1050)
        self.assertIn("ACT-01", row["evidence"]["ref"])
        self.assertEqual(result["comparacion"]["matches"][0]["score"], .918)
        self.assertFalse(history.LOCAL.exists())

    def test_zero_and_discount(self):
        result = self.compare("PR-H10")
        self.assertEqual(result["historico"]["ajuste_sanitario_uf"], 0)
        self.assertEqual(result["cambio"]["abono_12"]["valor"], -155)
        self.assertEqual(result["cambio"]["costo_cambio_uf"]["valor"], 9255)
        self.assertEqual(result["partidas_presupuesto"], 11)

    def test_office_excluded(self):
        result = self.compare("PR-H11")["comparacion"]
        self.assertEqual(result["matches"], [])
        self.assertIn("oficinas", result["excluded"][0]["reason"])

    def test_same_bundle_once_without_replacing_active(self):
        before = self.client.get(PROJECT + "/sheet").json()["version_id"]
        items = pdfs("PR-H09")
        for files in [items, list(reversed(items)) + [items[0]]]:
            response = self.client.post(PROJECT + "/history/import", files=files)
            self.assertEqual(response.status_code, 200, response.text)
            self.assertEqual(response.json()["guardado_en"], "local")
        uploaded = self.client.get(PROJECT + "/history").json()["subidos"]
        self.assertEqual(len(uploaded), 1)
        self.assertEqual(len(uploaded[0]["archivos"]), 9)
        self.assertEqual(self.client.get(PROJECT + "/sheet").json()["version_id"], before)

    def test_mixed_or_partial_history_not_saved(self):
        for files in [pdfs("PR-H09")[:1] + pdfs("PR-H11")[:1], pdfs("PR-H09")[1:2], pdfs("PR-A01")]:
            result = self.client.post(PROJECT + "/history/import", files=files)
            self.assertEqual(result.status_code, 422)
        self.assertFalse(history.LOCAL.exists())

    def test_missing_electric_and_no_borrowed_zone(self):
        out = self.client.post("/api/ingest/preview", files=pdfs("NU-A02")).json()
        self.assertEqual(out["faltantes"], ["Proyecto eléctrico"])
        self.assertNotIn("location.zona_prc", out["campos"])
        self.assertEqual(out["campos"]["plazo_dias"]["valor"], 48)
