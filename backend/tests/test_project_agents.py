"""Match, Plazos e Ingeniería sobre el proyecto subido."""

from copy import deepcopy
from io import BytesIO
import json
import os
from pathlib import Path
import sys
import tempfile
from unittest import TestCase
from unittest.mock import patch

os.environ.setdefault("KB_SOURCE", "off")

from fastapi.testclient import TestClient  # noqa: E402
from openpyxl import Workbook  # noqa: E402

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
sys.path.insert(0, str(Path(__file__).resolve().parents[2]))

from data import agente_ingenieria, agente_plazos, match_proyecto  # noqa: E402
from domino.api import main as api_main  # noqa: E402
from domino.api.demo import load_case  # noqa: E402
from domino.kb import history  # noqa: E402

FIXTURE, DATASET = load_case()
SHEET = FIXTURE["project_version"]["sheet"]
SEED = match_proyecto.semilla_demo(DATASET, FIXTURE["match_output"]["sanitary_records"])


class MatchTest(TestCase):
    def test_inactive_without_old_projects(self):
        result = match_proyecto.ejecutar(SHEET, [])
        self.assertFalse(result["activo"])
        self.assertEqual((result["matches"], result["findings"]), ([], []))
        self.assertIsNone(result["history_summary"])

    def test_demo_history_keeps_seven_of_ten(self):
        result = match_proyecto.ejecutar(SHEET, SEED)
        summary = FIXTURE["case_inputs"]["history"]
        self.assertEqual(result["history_summary"]["eligible_count"], summary["comparables"])
        self.assertEqual(result["history_summary"]["sanitary_adjustment_count"], summary["sanitary_adjustments"])
        self.assertEqual(result["history_summary"]["mean_adjustment_uf"], summary["mean_adjustment_uf"])
        self.assertIn({"historical_project_id": "X01", "reason": "Tipología oficinas"}, result["excluded"])
        self.assertTrue(result["findings"][0]["detail"].startswith("Siete de 10"))
        self.assertEqual(len(result["matches"]), 3)

    def test_unknown_attributes_lower_confidence_not_score(self):
        known = {"id": "K", "tipologia": "residencial", "comuna": "Providencia", "pisos": 4, "superficie_total_m2": 1600}
        unknown = {"id": "U", "tipologia": "residencial", "comuna": None, "pisos": None, "superficie_total_m2": 1600}
        result = {item["historical_project_id"]: item for item in match_proyecto.ejecutar(SHEET, [known, unknown])["matches"]}
        self.assertEqual(result["K"]["score"], result["U"]["score"])
        self.assertLess(result["U"]["confidence"], result["K"]["confidence"])

    def test_zero_adjustment_is_not_unknown(self):
        records = [{**SEED[0], "id": "Z", "ajuste_sanitario_uf": 0}, {**SEED[0], "id": "N", "ajuste_sanitario_uf": None}]
        summary = match_proyecto.ejecutar(SHEET, records)["history_summary"]
        self.assertEqual((summary["sanitary_adjustment_count"], summary["unknown_adjustment_count"]), (0, 1))

    def test_uploaded_sheet_becomes_old_project(self):
        record = match_proyecto.desde_ficha_subida({**SHEET, "plazo_dias": 300}, "HU-1", "2026-12-19")
        self.assertEqual((record["data_origin"], record["plazo_dias"], record["ajuste_sanitario_uf"]), ("historico", 300, None))


class ScheduleTest(TestCase):
    constraints = FIXTURE["case_inputs"]["constraints"]
    alternatives = FIXTURE["case_inputs"]["alternatives"]

    def test_missing_project_deadline_is_reported(self):
        result = agente_plazos.evaluar(SHEET, self.constraints, self.alternatives)
        self.assertEqual(result["hallazgos"][0]["kind"], "missing_info")
        self.assertIsNone(result["alternativas"][0]["plazo_total_dias"])

    def test_limit_and_excess_against_client_maximum(self):
        result = agente_plazos.evaluar({**SHEET, "plazo_dias": 300}, self.constraints, self.alternatives)
        states = {row["alternativa"]: row["estado"] for row in result["alternativas"]}
        self.assertEqual(states, {"A": "EN_EL_LIMITE", "B": "HOLGURA", "C": "HOLGURA", "D": "EXCEDE"})
        self.assertEqual(result["alternativas"][1]["plazo_total_dias"], 342)
        self.assertEqual(result["hallazgos"][0]["compliance"], "no_cumple")

    def test_shorter_than_similar_projects(self):
        result = agente_plazos.evaluar({**SHEET, "plazo_dias": 200}, self.constraints, [], [300, 320, 360])
        self.assertEqual(result["referencia_historica"]["mediana_dias"], 320)
        self.assertEqual(result["hallazgos"][0]["title"], "Plazo más corto que el de obras similares")

    def test_too_few_comparables_give_no_reference(self):
        result = agente_plazos.evaluar({**SHEET, "plazo_dias": 200}, self.constraints, [], [300, None])
        self.assertIsNone(result["referencia_historica"])


class EngineeringTest(TestCase):
    def test_declared_specialty_without_document(self):
        result = agente_ingenieria.evaluar(SHEET)
        states = {item["etapa"]: item["estado"] for item in result["etapas"]}
        self.assertEqual(states["sanitario"], "DECLARADA_SIN_DOCUMENTO")
        self.assertEqual(states["estructura"], "FALTA")
        self.assertEqual(states["eett"], "PRESENTE")

    def test_change_reopens_engineering(self):
        result = agente_ingenieria.evaluar({**SHEET, "pisos": 5, "superficie_planta_m2": 480}, SHEET)
        self.assertTrue(result["cambio"]["mas_pisos"] and result["cambio"]["mas_planta"])
        self.assertEqual(result["hallazgos"][0]["severity"], "high")   # falta estructura y el cambio agrega carga
        self.assertEqual(result["hallazgos"][-1]["title"], "El cambio reabre la ingeniería")

    def test_withdrawn_document_counts_as_missing(self):
        sheet = {**SHEET, "documentos_presentes": [*SHEET["documentos_presentes"], "plano_sanitario"]}
        self.assertEqual(agente_ingenieria.evaluar(sheet)["etapas"][2]["estado"], "PRESENTE")
        withdrawn = agente_ingenieria.evaluar(sheet, retirados={"plano_sanitario"})
        self.assertEqual(withdrawn["etapas"][2]["estado"], "DECLARADA_SIN_DOCUMENTO")


def workbook(name: str, floors: int, area: int, days: int) -> bytes:
    book = Workbook()
    sheet = book.active
    sheet.append(["nombre", "tipologia", "comuna", "pisos", "superficie_total_m2", "plazo_dias"])
    sheet.append([name, "residencial", "Providencia", floors, area, days])
    output = BytesIO()
    book.save(output)
    return output.getvalue()


class ApiTest(TestCase):
    project = "/api/projects/PRJ-PROV-001"

    def setUp(self):
        folder = self.enterContext(tempfile.TemporaryDirectory())
        self.enterContext(patch.object(history, "LOCAL", Path(folder) / "historicos.json"))
        self.enterContext(patch.dict(os.environ, {"DEMO_REPLAY": "1", "KB_SOURCE": "off", "INGEST_FALLBACK": "0",
                                                  "MAIL_AUTO": "0"}))
        self.http = self.enterContext(TestClient(app := api_main.app))
        self.http.post("/api/demo/reset").raise_for_status()

    def evaluate(self) -> tuple[dict, str]:
        response = self.http.post(f"{self.project}/evaluations", json={"version": 1})
        evaluation_id = response.json()["evaluation_id"]
        events = self.http.get(f"/api/evaluations/{evaluation_id}/stream").text
        return self.http.get(f"/api/evaluations/{evaluation_id}").json(), events

    def test_evaluation_runs_the_three_agents(self):
        evaluation, events = self.evaluate()
        agents = {item["agent"] for item in evaluation["findings"]}
        self.assertTrue({"regulatory", "match", "engineering", "cost_schedule"} <= agents)
        self.assertEqual(evaluation["findings"][0]["agent"], "regulatory")
        self.assertEqual(evaluation["match_history"]["sanitary_adjustment_count"], 7)
        for agent in ("match", "engineering", "cost_schedule"):
            self.assertIn(f'"agent": "{agent}"', events)
            run = self.http.get(f"/api/agent-runs/{evaluation['id']}-{agent}").json()
            self.assertEqual(run["status"], "ok")

    def test_match_is_skipped_without_old_projects(self):
        with patch.object(api_main, "old_projects", lambda project_id: []):
            evaluation, events = self.evaluate()
        self.assertIn("No hay proyectos antiguos cargados", events)
        self.assertEqual(evaluation["matches"], [])
        self.assertNotIn("match", {item["agent"] for item in evaluation["findings"]})

    def test_historical_upload_feeds_match_without_replacing_the_sheet(self):
        before = self.http.get(f"{self.project}/sheet").json()["version_id"]
        response = self.http.post(f"{self.project}/documents/upload", data={"data_origin": "historico"},
                                  files={"file": ("obra_2022.xlsx", workbook("Edificio Antiguo 2022", 4, 1620, 330))})
        self.assertEqual(response.status_code, 200, response.text)
        body = response.json()
        self.assertEqual(body["guardado_en"], "local")
        self.assertEqual(self.http.get(f"{self.project}/sheet").json()["version_id"], before)
        listed = self.http.get(f"{self.project}/history").json()
        self.assertEqual([item["nombre"] for item in listed["subidos"]], ["Edificio Antiguo 2022"])
        ids = [item["historical_project_id"] for item in self.http.get(f"{self.project}/matches?k=20").json()]
        self.assertIn(body["historico"]["id"], ids)
        removed = self.http.post(f"{self.project}/history/{body['historico']['id']}/remove")
        self.assertEqual(removed.status_code, 200)
        self.assertEqual(self.http.get(f"{self.project}/history").json()["subidos"], [])
        self.assertEqual(self.http.post(f"{self.project}/history/HU-NADA/remove").status_code, 404)

    def test_bad_historical_file_is_rejected(self):
        response = self.http.post(f"{self.project}/documents/upload", data={"data_origin": "historico"},
                                  files={"file": ("nota.txt", b"hola")})
        self.assertEqual(response.status_code, 422)
