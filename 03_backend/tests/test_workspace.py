"""Espacio de trabajo vivo: el agente revisa casos y lee avisos con las respuestas grabadas (sin red)."""

import os
import time
import unittest
from unittest.mock import patch

from fastapi.testclient import TestClient

from domino.agent import loop as agent_loop
from domino.api.main import app
from domino.workspace import workspace


class WorkspaceTest(unittest.TestCase):
    def setUp(self):
        self.enterContext(patch.dict(os.environ, {"DEMO_REPLAY": "1", "WORKSPACE_FEED_SECONDS": "0", "MAIL_AUTO": "0"}))
        os.environ.pop("AGENT_REPLAY_DIR", None)
        workspace.reset()
        self.http = self.enterContext(TestClient(app))
        self.addCleanup(lambda: agent_loop.OBSERVERS.remove(workspace.observe)
                        if workspace.observe in agent_loop.OBSERVERS else None)

    def wait(self, condition, seconds=8.0):
        deadline = time.monotonic() + seconds
        while time.monotonic() < deadline:
            value = condition()
            if value:
                return value
            time.sleep(0.05)
        self.fail("El agente no terminó a tiempo.")

    def project(self, project_id):
        return self.http.get(f"/api/workspace/projects/{project_id}").json()

    def test_portfolio_comes_from_dataset_and_domain_agents(self):
        body = self.http.get("/api/workspace").json()
        self.assertEqual(body["mode"], "replay")
        self.assertEqual(body["data_origin"], "simulado")
        self.assertEqual([item["id"] for item in body["projects"]], ["p01", "p02", "p03", "p04", "p05", "p06"])
        providencia = body["projects"][0]
        self.assertEqual(providencia["computed_by"], "Costos y plazos")
        self.assertIn("17.800 UF", providencia["cost"])
        self.assertIn("15,24 %", providencia["cost"])
        self.assertIn("7 semanas", providencia["timing"])

    def test_reset_rebuilds_portfolio_with_public_references(self):
        photo = {"parametros": {"uf_fecha_demo": {
            "valor": 41000, "fecha_referencia": "2026-12-19", "origen_dato": "real",
        }}}
        with patch("domino.workspace.real_data", return_value=photo):
            first = self.http.post("/api/workspace/reset").json()
            second = self.http.post("/api/workspace/reset").json()
        self.assertEqual(first["projects"], second["projects"])
        self.assertEqual(first["cursor"], 0)
        self.assertEqual(first["notices"], [])
        providencia, clinica, *_ = second["projects"]
        self.assertEqual(providencia["data_origin"], "simulado")
        self.assertEqual(providencia["references"][0]["label"], "Unidad de Fomento · SII")
        self.assertIn("41.000,00", providencia["references"][0]["text"])
        self.assertIn("El Golf", clinica["overview"])
        self.assertEqual(clinica["references"][0]["label"], "Ubicación · Municipalidad de Las Condes")

    def test_agent_reviews_every_seed_case(self):
        self.http.get("/api/workspace")
        expected = {"p01": {3: "blocked", 2: "blocked", 1: "ok"}, "p02": {3: "blocked", 2: "missing", 1: "ok"},
                    "p04": {2: "blocked", 1: "ok"}, "p06": {2: "ok", 1: "ok"}}
        for project_id, states in expected.items():
            cases = self.wait(lambda: (rows := self.project(project_id)["cases"]) and
                              all(not row["pending"] for row in rows) and rows)
            for row in cases:
                self.assertFalse(row["fallback"], row["description"])
                self.assertEqual(row["agent"]["source"], "replay")
                self.assertEqual(row["report"]["status"], states[row["id"]], row["description"])
                self.assertGreaterEqual(len(row["options"]), 2)
                self.assertEqual(row["closed"], row["report"]["status"] == "ok")

    def test_initial_notices_are_read_by_the_agent(self):
        self.http.get("/api/workspace")
        notices = self.wait(lambda: len(items := self.http.get("/api/workspace/notices").json()["notices"]) == 3 and items)
        by_id = {item["id"]: item for item in notices}
        self.assertEqual(set(by_id), {"p01-acceso", "p03-ventanas", "p04-grua"})
        access = by_id["p01-acceso"]
        self.assertEqual((access["category"], access["priority"], access["weeks"]), ("Logística", "Alta", [3, 4]))
        self.assertEqual(access["origin"]["type"], "web")
        self.assertEqual(by_id["p03-ventanas"]["origin"]["type"], "email")
        for item in notices:
            self.assertEqual(item["agent"]["status"], "ok")
            self.assertIn("comparar_cifras", item["agent"]["tools"])
            self.assertGreaterEqual(len(item["options"]), 2)
            self.assertEqual(len(item["options"][0]), 3)

    def test_check_and_simulate_release_the_inbox(self):
        self.http.get("/api/workspace")
        self.wait(lambda: len(self.http.get("/api/workspace/notices").json()["notices"]) == 3)
        released = self.http.post("/api/workspace/monitor/check", json={}).json()
        self.assertEqual(released["released"], "p02-climatizacion")
        self.assertEqual(self.http.post("/api/workspace/projects/p01/monitor/simulate").json()["released"], ["p01-lluvia"])
        notices = self.wait(lambda: len(items := self.project("p01")["notices"]) == 2 and items)
        self.assertEqual({item["id"] for item in notices}, {"p01-acceso", "p01-lluvia"})
        self.assertEqual(self.http.post("/api/workspace/monitor/check", json={"project_id": "zz"}).status_code, 404)

    def test_review_endpoint_uses_agent_and_falls_back_without_recording(self):
        known = self.http.post("/api/workspace/reviews", json={
            "project_id": "p05", "description": "Compra de cuatro portones. La cotización es de 950 UF y el presupuesto es de 820 UF."})
        self.assertEqual(known.status_code, 202)
        done = self.wait(lambda: (row := self.http.get(f"/api/workspace/reviews/{known.json()['id']}").json())["status"] != "running" and row)
        self.assertEqual(done["status"], "ok")
        self.assertEqual(done["report"]["status"], "blocked")
        self.assertEqual(done["comparisons"][0]["exceso"], 130)
        unknown = self.http.post("/api/workspace/reviews", json={"project_id": "p05", "description": "Texto sin grabación."}).json()
        done = self.wait(lambda: (row := self.http.get(f"/api/workspace/reviews/{unknown['id']}").json())["status"] != "running" and row)
        self.assertEqual(done["status"], "fallback")
        self.assertIsNone(done["report"])

    def test_activity_shows_agents_and_subagents(self):
        self.http.get("/api/workspace")
        self.wait(lambda: len(self.http.get("/api/workspace/notices").json()["notices"]) == 3)
        activity = self.wait(lambda: [item for item in self.http.get("/api/workspace").json()["activity"]
                                      if item["task"] == "clasificar_aviso"])
        item = activity[0]
        self.assertEqual(item["source"], "replay")
        self.assertIn("Costos y plazos", item["subagents"])
        self.assertTrue(item["project_name"])
        names = {name for _, name, _ in workspace.since(0)}
        self.assertTrue({"activity", "case", "inbox", "notice"} <= names)

    def test_agent_archives_documents_by_project_and_source(self):
        self.http.get("/api/workspace")
        documents = self.wait(lambda: (rows := self.project("p01")["documents"])
                              and {"case", "notice", "diagnosis"} <= {row["kind"] for row in rows} and rows)
        diagnosis = next(row for row in documents if row["kind"] == "diagnosis")
        self.assertEqual(diagnosis["agent"]["source"], "deterministic")
        self.assertEqual([section["label"] for section in diagnosis["sections"]],
                         ["Expediente", "Match", "Normativa", "Ingeniería", "Costos y plazos"])
        self.assertIn("17.800 UF", diagnosis["sections"][-1]["text"])
        self.assertTrue(all(row["project"] == "p01" for row in documents))
        persisted = self.http.get("/api/workspace").json()["documents"]
        self.assertIn(diagnosis, persisted)
        events = [data for _, name, data in workspace.since(0) if name == "document"]
        self.assertEqual(sum(data["id"] == diagnosis["id"] for data in events), 1)

    def test_running_tasks_report_their_steps(self):
        self.http.get("/api/workspace")
        self.wait(lambda: len(self.http.get("/api/workspace/notices").json()["notices"]) == 3)
        events = [data for _, name, data in workspace.since(0) if name == "activity"]
        steps = [event["step"]["kind"] for event in events if event.get("phase") == "step"]
        self.assertIn("model", steps)
        self.assertIn("tool", steps)
        self.assertIn("verify", steps)
        starts = [event for event in events if event.get("phase") == "start" and event["task"] == "revisar_caso"]
        self.assertTrue(any("case" in event for event in starts))
        self.assertTrue(any("notice" in event for event in starts))

    def test_pasted_notice_without_recording_is_published_as_pending(self):
        self.http.get("/api/workspace")
        response = self.http.post("/api/workspace/inbox", json={
            "project_id": "p02", "texto": "Aviso nuevo sin grabación para la Clínica Los Andes. Revisar el acceso."})
        self.assertEqual(response.status_code, 202)
        notice = self.wait(lambda: next((item for item in self.http.get("/api/workspace/notices").json()["notices"]
                                         if item["id"] == response.json()["id"]), None))
        self.assertEqual(notice["agent"]["status"], "fallback")
        self.assertIn("no pudo clasificar", notice["impact"])


if __name__ == "__main__":
    unittest.main()
