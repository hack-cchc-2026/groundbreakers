import json
import os
from pathlib import Path
import sys
import tempfile
from unittest import TestCase
from unittest.mock import patch

from fastapi.testclient import TestClient

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from domino.api.main import app  # noqa: E402


class DeliberationTest(TestCase):
    project = "/api/projects/PRJ-PROV-001"

    def setUp(self):
        self.tmp = Path(self.enterContext(tempfile.TemporaryDirectory()))
        self.enterContext(patch.dict(os.environ, {
            "DEMO_REPLAY": "1", "MAIL_AUTO": "0", "LESSONS_FILE": str(self.tmp / "lecciones.json"),
        }))
        self.http = self.enterContext(TestClient(app))
        self.http.post("/api/demo/reset").raise_for_status()

    def deliberate(self, **scenario) -> dict:
        response = self.http.post(f"{self.project}/deliberations", json=scenario)
        self.assertEqual(response.status_code, 202, response.text)
        deliberation_id = response.json()["deliberation_id"]
        events = self.http.get(f"/api/deliberations/{deliberation_id}/stream").text
        self.assertIn("event: turn", events)
        record = self.http.get(f"/api/deliberations/{deliberation_id}").json()
        self.assertEqual(record["status"], "finished", record.get("error"))
        return record

    def sheet(self) -> dict:
        return self.http.get(f"{self.project}/sheet").json()

    def test_viable_option_is_applied_by_the_agents_without_approval(self):
        record = self.deliberate(semanas_cierre=[])
        result = record["result"]
        self.assertEqual(result["ganadora"]["alternativa"], "B")
        self.assertEqual(result["reformulaciones"], [{"de": "A", "a": "B"}])
        self.assertTrue(result["aplicar_sin_aprobacion"])
        speakers = [(item["agente"], item["ronda"]) for item in result["transcripcion"]]
        self.assertEqual(speakers[:5], [(name, 1) for name in ("Arquitectura", "Normativa", "Ingeniería", "Costos", "Plazos")])
        self.assertIn(("Arquitectura", 2), speakers)
        applied = {item["campo"]: item for item in result["modificaciones"]}
        self.assertEqual({key: item["valor_nuevo"] for key, item in applied.items()},
                         {"pisos": 5, "superficie_planta_m2": 480, "altura_m": 15, "superficie_total_m2": 2400})
        self.assertTrue(all(item["estado"] == "aplicada" and item["archivo"] == "ficha del proyecto" for item in applied.values()))
        sheet = self.sheet()
        self.assertEqual((sheet["sheet"]["pisos"], sheet["sheet"]["superficie_planta_m2"]), (5, 480))
        self.assertEqual(sheet["historial_correcciones"][-1]["responsable"], "Agente Arquitectura")
        self.assertEqual(self.http.get(self.project).json()["approved_version_id"], sheet["version_id"])
        human = {(item["archivo"], item["agente"]) for item in result["tareas_humanas"]}
        self.assertIn(("plano_base@1", "Arquitectura"), human)
        self.assertIn(("cip_simulado@1", "Normativa"), human)
        self.assertFalse(any(item["bloqueante"] for item in result["tareas_humanas"]))
        events = self.http.get(f"{self.project}/events").json()
        self.assertEqual(events[-1]["payload"]["action"], "deliberation_finished")
        self.assertEqual(len(events[-1]["payload"]["archivos_modificados"]), 4)

    def test_blocked_options_change_nothing_and_name_the_file_to_fix(self):
        before = self.sheet()["sheet"]
        result = self.deliberate(costo_acopio_uf=375, semanas_cierre=None)["result"]
        self.assertIsNone(result["ganadora"])
        self.assertEqual(result["mas_cercana"], "B")
        blocking = [item for item in result["tareas_humanas"] if item["bloqueante"]]
        self.assertEqual([(item["agente"], item["archivo"]) for item in blocking], [("Costos", "presupuesto@1")])
        self.assertIn("25 UF", blocking[0]["cambio"])
        self.assertEqual(result["modificaciones"], [])
        self.assertEqual(self.sheet()["sheet"], before)

        limit = self.deliberate(costo_acopio_uf=350, semanas_cierre=None)["result"]
        self.assertEqual(limit["ganadora"]["alternativa"], "B")
        self.assertFalse(limit["aplicar_sin_aprobacion"])
        self.assertTrue(limit["advertencias"])
        self.assertTrue(all(item["estado"] == "propuesta" for item in limit["modificaciones"]))

        self.http.put(f"{self.project}/documents/plano_sanitario", json={"present": False}).raise_for_status()
        missing = self.deliberate(semanas_cierre=[])["result"]
        self.assertIsNone(missing["ganadora"])
        self.assertIn(("Ingeniería", "plano_sanitario", True),
                      {(item["agente"], item["archivo"], item["bloqueante"]) for item in missing["tareas_humanas"]})

    def test_reported_error_is_explained_reverted_and_learned(self):
        record = self.deliberate(semanas_cierre=[])
        floors = next(index for index, item in enumerate(record["result"]["modificaciones"]) if item["campo"] == "pisos")
        url = f"/api/deliberations/{record['id']}/modifications/{floors}/report"
        self.assertEqual(self.http.post(url, json={"responsable": "OT", "reporte": "no"}).status_code, 422)
        reply = self.http.post(url, json={"responsable": "Jefa OT", "reporte": "Sin CIP no se puede fijar el número de pisos."})
        self.assertEqual(reply.status_code, 201, reply.text)
        body = reply.json()
        self.assertEqual(body["modificacion"]["estado"], "revertida")
        self.assertTrue(body["leccion"]["equivocacion"] and body["leccion"]["leccion"])
        self.assertEqual((self.sheet()["sheet"]["pisos"], self.sheet()["sheet"]["superficie_planta_m2"]), (4, 400))
        states = {item["campo"]: item["estado"] for item in self.http.get(f"/api/deliberations/{record['id']}").json()["result"]["modificaciones"]}
        self.assertEqual(states, {"pisos": "revertida", "superficie_planta_m2": "revertida_en_grupo",
                                  "altura_m": "revertida_en_grupo", "superficie_total_m2": "revertida_en_grupo"})
        self.assertEqual(self.http.get(self.project).json()["approved_version_id"], "rev_A")
        self.assertEqual(self.http.post(url, json={"responsable": "OT", "reporte": "otra vez"}).status_code, 409)
        stored = json.loads((self.tmp / "lecciones.json").read_text(encoding="utf-8"))
        self.assertEqual([(item["agente"], item["campo"]) for item in stored], [("Arquitectura", "pisos")])
        self.assertEqual(len(self.http.get("/api/lessons").json()), 1)

        # La lección sobrevive al reinicio y la próxima mesa ya no aplica ese cambio sola.
        self.http.post("/api/demo/reset").raise_for_status()
        again = self.deliberate(semanas_cierre=[])
        result = again["result"]
        self.assertTrue(result["totalmente_viable"])
        self.assertFalse(result["aplicar_sin_aprobacion"])
        self.assertEqual(result["lecciones_consideradas"], [stored[0]["leccion"]])
        pending = next(index for index, item in enumerate(result["modificaciones"]) if item["campo"] == "pisos")
        self.assertTrue(result["modificaciones"][pending]["requiere_confirmacion"])
        self.assertEqual(self.sheet()["sheet"]["pisos"], 4)
        confirmed = self.http.post(f"/api/deliberations/{again['id']}/apply", json={"responsable": "Jefa OT"})
        self.assertEqual(confirmed.status_code, 200, confirmed.text)
        self.assertEqual((self.sheet()["sheet"]["pisos"], self.sheet()["sheet"]["superficie_planta_m2"]), (5, 480))
        self.assertTrue(all(item["estado"] == "aplicada" for item in confirmed.json()))

    def test_ag_ui_endpoint_streams_each_specialist_and_the_final_state(self):
        payload = {"threadId": "t1", "runId": "r1", "messages": [], "tools": [], "context": [],
                   "state": {"escenario": {"semanas_cierre": []}}, "forwardedProps": {}}
        response = self.http.post("/api/ag-ui/deliberacion", json=payload, headers={"accept": "text/event-stream"})
        self.assertEqual(response.status_code, 200, response.text)
        events = [json.loads(line[6:]) for line in response.text.splitlines() if line.startswith("data: ")]
        kinds = [event["type"] for event in events]
        self.assertEqual((kinds[0], kinds[-1]), ("RUN_STARTED", "RUN_FINISHED"))
        authors = [event.get("name") for event in events if event["type"] == "TEXT_MESSAGE_START"]
        self.assertEqual(authors[:5], ["Arquitectura", "Normativa", "Ingeniería", "Costos", "Plazos"])
        self.assertEqual(authors[-1], "Orquestador")
        self.assertIn("STEP_STARTED", kinds)
        state = next(event["snapshot"] for event in events if event["type"] == "STATE_SNAPSHOT")
        self.assertEqual(state["ganadora"]["alternativa"], "B")
        self.assertTrue(state["tareas_humanas"])
