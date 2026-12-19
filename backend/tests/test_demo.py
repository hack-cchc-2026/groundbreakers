from io import BytesIO
import json
import os
from pathlib import Path
import sys
from unittest import TestCase
from unittest.mock import patch
from urllib.error import HTTPError

from fastapi.testclient import TestClient

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from domino.api.demo import load_case  # noqa: E402
from domino.api.main import app  # noqa: E402
from domino.runtime.providers import ENDPOINTS  # noqa: E402


class DemoTest(TestCase):
    project = "/api/projects/PRJ-PROV-001"

    def setUp(self):
        self.enterContext(patch.dict(os.environ, {"DEMO_REPLAY": "1"}))
        self.http = self.enterContext(TestClient(app))
        self.fixture, self.dataset = load_case()
        self.http.post("/api/demo/reset").raise_for_status()

    def evaluate(self, path, payload):
        response = self.http.post(path, json=payload)
        self.assertEqual(response.status_code, 202, response.text)
        evaluation_id = response.json()["evaluation_id"]
        events = self.http.get(f"/api/evaluations/{evaluation_id}/stream")
        events.raise_for_status()
        self.assertTrue(events.headers["content-type"].startswith("text/event-stream"))
        return evaluation_id, events.text

    def test_http_demo_with_reconnection_and_human_review(self):
        self.assertEqual(self.http.get("/api/health").json()["llm_mode"], "replay")
        self.assertEqual(self.http.get("/api/projects/inexistente").status_code, 404)
        self.assertEqual(len(self.http.get(f"{self.project}/matches").json()), 3)
        self.assertEqual(self.http.get(f"{self.project}/matches?k=0").json(), [])
        versions = self.http.get(f"{self.project}/versions").json()
        self.assertEqual([item["version_id"] for item in versions], ["rev_A", "rev_B", "rev_C"])

        evaluation_id, events = self.evaluate(f"{self.project}/evaluations", {"version": 1})
        frames = events.strip().split("\n\n")
        self.assertEqual([int(frame.splitlines()[0][4:]) for frame in frames], list(range(1, len(frames) + 1)))
        stream_url = f"/api/evaluations/{evaluation_id}/stream"
        resumed = self.http.get(stream_url, headers={"Last-Event-ID": "2"})
        self.assertEqual(resumed.text.strip().split("\n\n"), frames[2:])
        self.assertEqual(self.http.get(stream_url, headers={"Last-Event-ID": str(len(frames))}).status_code, 204)
        self.assertEqual(self.http.get(f"/api/evaluations/{evaluation_id}").json()["status"], "info_insuficiente")
        self.assertTrue(self.http.get(f"/api/agent-runs/{evaluation_id}-regulatory").json()["replay"])

        candidate_id, candidate_events = self.evaluate(f"{self.project}/change-requests", {
            "changes": [{"param": "pisos", "before": 4, "after": 6}],
        })
        self.assertIn("event: impact_plan", candidate_events)
        self.assertIn("event: alternatives_ready", candidate_events)
        candidate = self.http.get(f"/api/evaluations/{candidate_id}").json()
        self.assertIn("Excede", candidate["findings"][0]["title"])
        self.assertTrue(all(isinstance(item, dict) for item in candidate["findings"][0]["evidence"]))
        options = self.http.get(f"/api/evaluations/{candidate_id}/alternatives").json()
        self.assertEqual({item["id"][-1]: item["offer_metrics"]["status"] for item in options}, {
            "A": "incumple", "B": "pendiente", "C": "incumple", "D": "incumple",
        })
        option_id = f"{candidate_id}-B"
        selection = self.http.post(f"/api/alternatives/{option_id}/select", json={"reviewer": "Oficina técnica"})
        selection.raise_for_status()
        self.assertEqual(selection.json()["status"], "pendiente_validacion")
        choices = self.http.get(f"/api/evaluations/{candidate_id}/alternatives").json()
        self.assertEqual([item["id"] for item in choices if item["selected"]], [option_id])
        self.assertEqual(self.http.get(self.project).json()["approved_version_id"], "rev_A")

        def send_closure(payload):
            return self.http.post("/api/events/external", json={
                "project_id": "PRJ-PROV-001", "type": "external_event", "source": "simulado", "payload": payload,
            }).json()

        closure = send_closure(self.fixture["external_closure"])
        self.assertIsNotNone(closure["evaluation_id"])
        self.assertTrue(closure["event"]["relevant"])
        options = closure["event"]["payload"]["impact"]["options"]
        storage = {item["acopio_uf"]: item for item in options if item["action"] == "acopiar"}
        self.assertEqual([storage[cost]["holgura_uf"] for cost in (300, 350, 400)], [50, 0, -50])
        self.assertEqual([storage[cost]["incumple"] for cost in (300, 350, 400)], [False, False, True])
        self.assertEqual(17850, storage[350]["costo_extra_uf"])
        for control, expected in zip(self.fixture["external_closure_controls"], [False, False, None]):
            result = send_closure(control)
            self.assertIsNone(result["evaluation_id"])
            self.assertEqual(result["event"]["relevant"], expected)
        self.assertEqual(self.http.get(self.project).json()["approved_version_id"], "rev_A")
        self.assertEqual(len(self.http.get(f"{self.project}/events").json()), 6)

        self.http.post(f"/api/evaluations/{candidate_id}/reviews", json={
            "reviewer": "Oficina técnica", "alternative_id": option_id, "decision": "aprobada",
        }).raise_for_status()
        self.assertEqual(self.http.get(self.project).json()["approved_version_id"], "rev_C")
        first = self.http.post("/api/demo/reset").json()
        self.assertEqual(self.http.post("/api/demo/reset").json(), first)
        self.assertEqual(self.http.get(f"{self.project}/events").json(), [])

    def test_dataset_and_fixture_stay_aligned(self):
        history = self.fixture["case_inputs"]["history"]
        cases = self.dataset["historicos"]["proyectos"]
        comparable = [item for item in cases if item["tipologia"] == "residencial"]
        costs = [item["ajuste_sanitario_uf"] for item in comparable if item["ajuste_sanitario_uf"]]
        self.assertEqual(len(comparable), history["comparables"])
        self.assertEqual(len(costs), history["sanitary_adjustments"])
        self.assertEqual(sum(costs) / len(costs), history["mean_adjustment_uf"])
        self.assertEqual(
            {item["ref_ajuste"]: item["ajuste_sanitario_uf"] for item in comparable if item["ajuste_sanitario_uf"]},
            {item["id"]: item["costo_ajuste_uf"] for item in self.fixture["match_output"]["sanitary_records"]},
        )
        self.assertIsNone(self.dataset["expediente"]["cip"])
        rule = self.dataset["referencia_normativa"]
        self.assertEqual({key: rule[key] for key in ("pisos_max", "altura_max_m")}, self.fixture["case_inputs"]["zone"])

    def test_provider_wiring_and_failure_without_a_network_call(self):
        """El resumen es una tarea simple: va a Mistral, con herramientas y respuesta estructurada."""
        answer = {"resumen": "Resumen de prueba con el CIP pendiente.", "pendientes": ["CIP del predio"],
                  "requiere_revision_humana": True}
        response = {
            "model": "mistral-small-latest",
            "choices": [{"finish_reason": "tool_calls", "message": {"role": "assistant", "content": "", "tool_calls": [
                {"id": "call1", "type": "function",
                 "function": {"name": "entregar_respuesta", "arguments": json.dumps(answer, ensure_ascii=False)}},
            ]}}],
            "usage": {"prompt_tokens": 12, "completion_tokens": 4},
        }
        keys = {"DEMO_REPLAY": "0", "MISTRAL_API_KEY": "token-de-prueba", "OPENROUTER_API_KEY": "token-de-prueba"}
        with patch.dict(os.environ, keys), patch("domino.runtime.providers.urlopen",
                                                 side_effect=lambda *a, **k: BytesIO(json.dumps(response).encode())) as send:
            evaluation_id, _ = self.evaluate(f"{self.project}/evaluations", {"version": 1})
            request = send.call_args_list[0].args[0]
            body = json.loads(request.data)
            self.assertEqual(request.full_url, ENDPOINTS["mistral"])
            self.assertEqual(request.get_header("Authorization"), "Bearer token-de-prueba")
            self.assertEqual(body["model"], "mistral-small-latest")
            self.assertEqual(body["tool_choice"], "any")
            self.assertEqual(body["tools"][-1]["function"]["name"], "entregar_respuesta")
            trace = self.http.get(f"/api/agent-runs/{evaluation_id}-regulatory").json()
            self.assertEqual(trace["output"]["summary"], answer["resumen"])
            self.assertEqual(trace["tokens_out"], 4)
            self.assertEqual(trace["provider"], "mistral")

        with patch.dict(os.environ, keys), patch("domino.runtime.providers.backoff", return_value=0), \
                patch("domino.runtime.providers.urlopen", side_effect=HTTPError(ENDPOINTS["mistral"], 429, "", {}, None)):
            evaluation_id, events = self.evaluate(f"{self.project}/evaluations", {"version": 1})
            self.assertIn("llm_unavailable", events)
            trace = self.http.get(f"/api/agent-runs/{evaluation_id}-regulatory").json()
            self.assertEqual(trace["status"], "partial")
            self.assertIn("CIP", trace["output"]["summary"])
            self.assertNotIn("token-de-prueba", json.dumps(trace))


class LiveControlsTest(TestCase):
    """Controles en vivo del PDF: acopio libre, decisión humana justificada y plano sanitario retirado."""

    project = DemoTest.project
    setUp = DemoTest.setUp
    evaluate = DemoTest.evaluate

    def storage(self, cost, **params):
        response = self.http.get(f"{self.project}/closure/storage", params={"acopio_uf": cost, **params})
        self.assertEqual(response.status_code, 200, response.text)
        return response.json()

    def test_any_storage_cost_matches_the_pdf_table_and_drafts_a_query(self):
        rows = {cost: self.storage(cost) for cost in (300, 350, 375, 400)}
        self.assertEqual([round(rows[c]["metrics"]["margen_ratio"] * 100, 2) for c in (300, 350, 400)],
                         [15.24, 15.0, 14.76])
        self.assertEqual([rows[c]["verdict"] for c in (300, 350, 375)],
                         ["revisar_con_equipo", "limite_exacto", "pedir_otra_alternativa"])
        self.assertEqual(rows[375]["metrics"]["costo_extra_uf"], 17875)
        self.assertEqual(rows[375]["max_acopio_uf"], 350)
        self.assertIsNone(rows[300]["query"])
        self.assertIn("350 UF", rows[375]["query"]["cuerpo"])
        self.assertEqual(rows[375]["reference"]["acopio_uf"], 300)
        self.assertTrue(all(item["source"] for item in rows[375]["inputs"]))
        self.assertEqual(self.http.get(f"{self.project}/closure/storage", params={"acopio_uf": -1}).status_code, 422)
        self.assertEqual(self.http.get(f"{self.project}/closure/storage",
                                       params={"acopio_uf": 300, "alternative_id": "Z"}).status_code, 404)

    def test_rejection_needs_a_reason_and_decisions_keep_the_version(self):
        candidate_id, _ = self.evaluate(f"{self.project}/evaluations", {"version": 2})
        option_id = f"{candidate_id}-B"
        self.http.post(f"/api/alternatives/{option_id}/select", json={"reviewer": "OT"}).raise_for_status()
        reviews = f"/api/evaluations/{candidate_id}/reviews"
        bare = {"reviewer": "OT", "alternative_id": option_id, "decision": "rechazada"}
        self.assertEqual(self.http.post(reviews, json=bare).status_code, 422)
        self.http.post(reviews, json={**bare, "comment": "Falta el plano sanitario."}).raise_for_status()
        listed = self.http.get(f"{self.project}/reviews").json()
        self.assertEqual(listed["approved_version_id"], "rev_A")
        self.assertEqual(listed["reviews"][0]["version_id"], "rev_C")
        self.assertEqual(listed["reviews"][0]["previous_approved_version_id"], "rev_A")

    def test_withdrawing_the_sanitary_plan_leaves_the_review_pending(self):
        self.evaluate(f"{self.project}/evaluations", {"version": 1})
        response = self.http.put(f"{self.project}/documents/plano_sanitario", json={"present": False})
        self.assertEqual(response.status_code, 202, response.text)
        evaluation_id = response.json()["evaluation_id"]
        self.http.get(f"/api/evaluations/{evaluation_id}/stream").raise_for_status()
        result = self.http.get(f"/api/evaluations/{evaluation_id}").json()
        pending = [item for item in result["findings"] if item["target"] == "plano_sanitario" and item["kind"] == "missing_info"]
        self.assertEqual(len(pending), 1)
        self.assertTrue(pending[0]["needs"])
        self.assertEqual(result["status"], "info_insuficiente")
        self.assertEqual(self.http.get(f"{self.project}/documents").json()[0]["present"], False)

        restored = self.http.put(f"{self.project}/documents/plano_sanitario", json={"present": True}).json()
        self.http.get(f"/api/evaluations/{restored['evaluation_id']}/stream").raise_for_status()
        again = self.http.get(f"/api/evaluations/{restored['evaluation_id']}").json()
        self.assertFalse([item for item in again["findings"]
                          if item["kind"] == "missing_info" and item["target"] == "plano_sanitario"])
        self.assertEqual(self.http.put(f"{self.project}/documents/otro", json={"present": False}).status_code, 404)
