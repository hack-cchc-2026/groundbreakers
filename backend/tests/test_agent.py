"""Pruebas del agente sin red: ruteo, bucle con herramientas, verificaciones, grabación y correo."""

import json
import os
from pathlib import Path
import sys
import tempfile
import time
from unittest import TestCase
from unittest.mock import patch

from fastapi.testclient import TestClient

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from domino.agent import loop  # noqa: E402
from domino.agent.grounding import candidates, ungrounded  # noqa: E402
from domino.agent.tools import TOOLS  # noqa: E402
from domino.runtime import providers, router  # noqa: E402
from domino.runtime.providers import Completion, ModelConfig  # noqa: E402


def tool_call(name: str, arguments: dict, call_id: str = "c1") -> dict:
    return {"id": call_id, "type": "function",
            "function": {"name": name, "arguments": json.dumps(arguments, ensure_ascii=False)}}


class Script:
    """Modelo falso: devuelve mensajes preparados y guarda lo que recibió."""

    def __init__(self, *messages: dict):
        self.messages = list(messages)
        self.seen: list[tuple[ModelConfig, list[dict]]] = []

    def __call__(self, config, messages, tools):
        self.seen.append((config, [dict(item) for item in messages]))
        message = self.messages.pop(0)
        return Completion(message={"role": "assistant", "content": "", **message}, model=config.model,
                          finish_reason="tool_calls", tokens_in=10, tokens_out=5, latency_ms=1,
                          provider=config.provider)


def calls(*items: dict) -> dict:
    return {"tool_calls": list(items)}


SOLUTION = {
    "resumen": "B suma 800 m² con margen de 15,24 % y queda en revisión humana.",
    "recomendacion_id": "B",
    "alternativas": [
        {"id": "A", "veredicto": "descartada", "motivos": ["Excede la referencia EA5."]},
        {"id": "B", "veredicto": "recomendada", "motivos": ["Cumple superficie, norma, margen y plazo."]},
        {"id": "C", "veredicto": "descartada", "motivos": ["No alcanza la superficie pedida."]},
        {"id": "D", "veredicto": "descartada", "motivos": ["Margen bajo el mínimo."]},
    ],
    "acciones": ["Pedir el CIP del predio."],
}


class RouterTest(TestCase):
    def test_simple_goes_to_mistral_and_complex_to_openrouter(self):
        with patch.dict(os.environ, {}, clear=False):
            for name in router.DEFAULTS:
                os.environ.pop(name, None)
            simple, complex_ = router.candidates(router.SIMPLE), router.candidates(router.COMPLEX)
        self.assertEqual((simple[0].provider, simple[0].model), ("mistral", "mistral-small-latest"))
        self.assertEqual(complex_[0].provider, "openrouter")
        self.assertEqual(complex_[0].model, "anthropic/claude-sonnet-5.5")
        self.assertEqual(complex_[1].provider, "mistral")
        body = providers.build_body(complex_[0], [{"role": "user", "content": "hola"}], [])
        self.assertEqual(body["provider"], {"require_parameters": True})
        self.assertEqual(body["models"], ["openai/gpt-6.2-sol", "google/gemini-4-neon"])
        self.assertEqual(body["tool_choice"], "auto")
        self.assertEqual(providers.build_body(simple[0], [], [])["tool_choice"], "any")
        self.assertNotIn("provider", providers.build_body(simple[0], [], []))


class GroundingTest(TestCase):
    def test_reads_spanish_and_english_numbers(self):
        self.assertIn(17850.0, candidates("17.850"))
        self.assertIn(15.24, candidates("15,24"))
        self.assertIn(17850.0, candidates("17,850"))

    def test_flags_only_numbers_missing_from_sources(self):
        known = {17850.0, 15.24, 800.0}
        self.assertEqual(ungrounded(["Costo máximo 17.850 UF y margen 15,24 % en 2 opciones."], known), [])
        self.assertEqual(ungrounded(["El margen sube a 18,5 %."], known), ["18,5"])


class ToolTest(TestCase):
    def test_tools_validate_arguments_and_return_errors_to_the_model(self):
        self.assertIn("error", TOOLS["evaluar_alternativa"].execute('{"alternativa_id": "Z"}'))
        self.assertIn("error", TOOLS["evaluar_alternativa"].execute("no es json"))
        result = TOOLS["evaluar_alternativa"].execute({"alternativa_id": "B", "costo_acopio_uf": 300})
        self.assertEqual(result["costos_y_plazos"]["margen_venta_pct"], 15.24)

    def test_new_configuration_is_checked_without_inventing_cost(self):
        result = TOOLS["verificar_configuracion"].execute({"pisos": 6, "superficie_planta_m2": 400})
        self.assertFalse(result["cumple_referencia_ea5"])
        self.assertIn("cotización", result["costo"])
        self.assertEqual(result["alternativa_existente"], "A")


class LoopTest(TestCase):
    def setUp(self):
        self.enterContext(patch.dict(os.environ, {"DEMO_REPLAY": "0", "AGENT_RECORD": "0"}))

    def test_solution_uses_tools_gets_corrected_and_keeps_tool_metrics(self):
        wrong = {**SOLUTION, "alternativas": [{**item, "veredicto": "admisible"} if item["id"] == "D" else item
                                              for item in SOLUTION["alternativas"]]}
        script = Script(
            calls(tool_call("consultar_caso", {})),
            calls(tool_call("comparar_alternativas", {"costo_acopio_uf": 300})),
            calls(tool_call("entregar_respuesta", wrong)),
            calls(tool_call("entregar_respuesta", SOLUTION)),
        )
        result = loop.run("proponer_solucion", {"solicitud": "Sumar 800 m²", "escenario": {"costo_acopio_uf": 300}},
                          caller=script)
        self.assertEqual(result.status, "ok")
        self.assertEqual(result.provider, "openrouter")
        self.assertEqual(result.output["recomendacion_id"], "B")
        metrics = {item["id"]: item["metricas"] for item in result.output["alternativas"]}
        self.assertEqual(metrics["B"]["margen_venta_pct"], 15.24)
        correction = script.seen[3][1][-1]
        self.assertEqual(correction["role"], "tool")
        self.assertIn("D:", correction["content"])
        self.assertEqual(result.tokens_out, 20)

    def test_invented_numbers_are_sent_back(self):
        invented = {**SOLUTION, "resumen": "B deja un margen de 19,9 %."}
        script = Script(
            calls(tool_call("comparar_alternativas", {"costo_acopio_uf": 300})),
            calls(tool_call("entregar_respuesta", invented)),
            calls(tool_call("entregar_respuesta", SOLUTION)),
        )
        result = loop.run("proponer_solucion", {"solicitud": "x", "escenario": {"costo_acopio_uf": 300}}, caller=script)
        self.assertEqual(result.status, "ok")
        self.assertIn("19,9", script.seen[2][1][-1]["content"])

    def test_text_answer_is_nudged_and_unknown_tools_are_refused(self):
        answer = {"tipo": "cambio_geometria", "pisos": 6, "motivo": "Más superficie."}
        script = Script(
            {"content": "Son 6 pisos."},
            calls(tool_call("borrar_todo", {})),
            calls(tool_call("entregar_respuesta", answer)),
        )
        result = loop.run("interpretar_solicitud", {"solicitud": "Dos pisos más", "linea_base": {"pisos": 4}},
                          caller=script)
        self.assertEqual(result.output["pisos"], 6)
        self.assertEqual(result.provider, "mistral")
        self.assertIn("Herramienta desconocida", script.seen[2][1][-1]["content"])

    def test_without_keys_the_task_returns_the_deterministic_result(self):
        with patch.dict(os.environ, {"MISTRAL_API_KEY": "", "OPENROUTER_API_KEY": ""}):
            result = loop.run("responder_cierre_vial", {
                "alternativa_id": "B", "aviso": {"segment_id": "acceso-camiones", "semanas_cierre": [3, 4]},
                "entregas": {"segment_id": "acceso-camiones", "semanas": [3, 4]},
            })
        self.assertEqual(result.status, "fallback")
        self.assertEqual(result.output["estrategia_recomendada"], "anticipar_acopio")
        self.assertEqual(result.output["costo_acopio_uf"], 300)
        self.assertTrue(all("sin clave" in item for item in result.errors))

    def test_closure_on_another_segment_needs_no_action(self):
        inputs = {"alternativa_id": "B", "aviso": {"segment_id": "acceso-secundario", "semanas_cierre": [3, 4]},
                  "entregas": {"segment_id": "acceso-camiones", "semanas": [3, 4]}}
        bad = {"hay_cruce": True, "estrategia_recomendada": "anticipar_acopio", "costo_acopio_uf": 300,
               "resumen": "Hay cruce.", "acciones": ["Acopiar."]}
        good = {"hay_cruce": False, "estrategia_recomendada": "sin_accion", "costo_acopio_uf": None,
                "resumen": "El cierre es en otro tramo.", "acciones": ["Seguir monitoreando."]}
        script = Script(calls(tool_call("entregar_respuesta", bad)), calls(tool_call("entregar_respuesta", good)))
        result = loop.run("responder_cierre_vial", inputs, caller=script)
        self.assertEqual(result.output["estrategia_recomendada"], "sin_accion")


class ReplayTest(TestCase):
    def test_recorded_run_replays_without_network(self):
        answer = {"tipo": "cambio_geometria", "pisos": 6, "motivo": "Más superficie."}

        def fake_complete(config, messages, tools, retries=2):
            return Completion(message={"role": "assistant", "content": "",
                                       "tool_calls": [tool_call("entregar_respuesta", answer)]},
                              model=config.model, finish_reason="tool_calls", tokens_in=7, tokens_out=3,
                              latency_ms=5, provider=config.provider)

        inputs = {"solicitud": "Dos pisos más", "linea_base": {"pisos": 4}}
        with tempfile.TemporaryDirectory() as folder:
            with patch.dict(os.environ, {"DEMO_REPLAY": "0", "AGENT_RECORD": "1", "AGENT_REPLAY_DIR": folder,
                                         "MISTRAL_API_KEY": "k"}), patch.object(loop, "complete", fake_complete):
                recorded = loop.run("interpretar_solicitud", inputs)
            self.assertEqual(len(list(Path(folder).glob("*.json"))), 1)
            with patch.dict(os.environ, {"DEMO_REPLAY": "1", "AGENT_REPLAY_DIR": folder}), \
                    patch.object(loop, "complete", side_effect=AssertionError("sin red en reproducción")):
                replayed = loop.run("interpretar_solicitud", inputs)
                missing = loop.run("interpretar_solicitud", {**inputs, "solicitud": "Otra cosa"})
        self.assertEqual(replayed.output, recorded.output)
        self.assertEqual((replayed.source, replayed.provider), ("replay", "mistral"))
        self.assertEqual(missing.status, "fallback")


class ApiAgentTest(TestCase):
    project = "/api/projects/PRJ-PROV-001"

    def setUp(self):
        self.tmp = Path(self.enterContext(tempfile.TemporaryDirectory()))
        (self.tmp / "destinatarios.json").write_text(json.dumps({"trabajadores": [
            {"id": "ana", "nombre": "Ana", "correo": "ana@example.com", "rol": "OT", "grupos": ["equipo"]},
        ]}), encoding="utf-8")
        self.enterContext(patch.dict(os.environ, {
            "DEMO_REPLAY": "1", "AGENT_REPLAY_DIR": str(self.tmp / "replay"), "MAIL_AUTO": "1",
            "MAIL_TRANSPORT": "outbox", "MAIL_OUTBOX_DIR": str(self.tmp / "outbox"), "MAIL_API_URL": "",
            "MAIL_RECIPIENTS_FILE": str(self.tmp / "destinatarios.json"), "GMAIL_SENDER": "equipo@example.com",
        }))
        from domino.api.main import app
        self.http = self.enterContext(TestClient(app))
        self.http.post("/api/demo/reset").raise_for_status()

    def ledger(self) -> dict:
        path = self.tmp / "outbox" / "despachos.json"
        return json.loads(path.read_text(encoding="utf-8"))["events"] if path.exists() else {}

    def test_status_lists_tiers_and_tasks(self):
        status = self.http.get("/api/agent/status").json()
        self.assertEqual(status["models"]["simple"][0]["provider"], "mistral")
        self.assertEqual(status["models"]["complex"][0]["provider"], "openrouter")
        self.assertIn("proponer_solucion", {task["name"] for task in status["tasks"]})
        self.assertNotIn("API_KEY", json.dumps(status))

    def test_change_in_text_uses_the_agent_and_events_send_one_mail_each(self):
        answer = {"tipo": "cambio_geometria", "pisos": 5, "superficie_planta_m2": 480, "motivo": "Sumar superficie."}

        def fake(config, messages, tools, retries=2):
            return Completion(message={"role": "assistant", "content": "",
                                       "tool_calls": [tool_call("entregar_respuesta", answer)]},
                              model=config.model, finish_reason="tool_calls", tokens_in=1, tokens_out=1,
                              latency_ms=1, provider=config.provider)

        with patch.dict(os.environ, {"DEMO_REPLAY": "0", "MISTRAL_API_KEY": "k", "MAIL_AUTO": "0"}), \
                patch.object(loop, "complete", fake):
            reply = self.http.post(f"{self.project}/change-requests",
                                   json={"text": "Agreguen un piso y amplíen la planta a 480 m²"})
            self.assertEqual(reply.status_code, 202, reply.text)
            self.http.get(f"/api/evaluations/{reply.json()['evaluation_id']}/stream")
        body = reply.json()
        self.assertEqual(body["version"], 3)
        self.assertEqual(body["interpretation"]["pisos"], 5)
        self.assertEqual(self.http.post(f"{self.project}/change-requests",
                                        json={"changes": [{"param": "pisos", "before": 4, "after": 9}]}).status_code, 422)

        evaluation_id = self.http.post(f"{self.project}/evaluations", json={"version": 1}).json()["evaluation_id"]
        self.http.get(f"/api/evaluations/{evaluation_id}/stream")
        closure = {"project_id": "PRJ-PROV-001", "type": "external_event", "source": "simulado",
                   "payload": {"segment_id": "acceso-secundario", "start_day": 15, "end_day": 28,
                               "evidence": {"ref": "aviso"}}}
        self.http.post("/api/events/external", json=closure)
        for _ in range(50):
            if any(item.get("sent") for item in self.ledger().values()):
                break
            time.sleep(0.05)
        sent = [item for item in self.ledger().values() if item.get("sent")]
        self.assertEqual(len(sent), 1)
        self.assertEqual(sent[0]["kind"], "evaluation_finished")
        self.assertEqual(sent[0]["recipients"], ["ana"])

    def test_solution_job_returns_checked_result(self):
        job = self.http.post("/api/agent/solutions", json={"scenario": {"costo_acopio_uf": 300}}).json()
        for _ in range(50):
            result = self.http.get(f"/api/agent/jobs/{job['job_id']}").json()
            if result["status"] != "running":
                break
            time.sleep(0.05)
        self.assertEqual(result["output"]["recomendacion_id"], "B")
        self.assertEqual(result["tier"], "complex")


class DemoReplayTest(TestCase):
    """El recorrido de la interfaz /demo con las respuestas grabadas: ninguna pieza del agente cae al cálculo sin modelo."""

    project = "/api/projects/PRJ-PROV-001"

    def setUp(self):
        self.enterContext(patch.dict(os.environ, {"DEMO_REPLAY": "1", "MAIL_AUTO": "0"}))
        os.environ.pop("AGENT_REPLAY_DIR", None)
        from domino.api.main import app
        self.http = self.enterContext(TestClient(app))
        self.http.post("/api/demo/reset").raise_for_status()

    def finished(self, evaluation_id: str) -> dict:
        self.http.get(f"/api/evaluations/{evaluation_id}/stream")
        return self.http.get(f"/api/evaluations/{evaluation_id}").json()

    def job(self, job_id: str) -> dict:
        for _ in range(200):
            result = self.http.get(f"/api/agent/jobs/{job_id}").json()
            if result["status"] != "running":
                return result
            time.sleep(0.05)
        self.fail(f"La tarea {job_id} no terminó.")

    def assert_recorded(self, trace: dict, provider: str) -> None:
        self.assertEqual((trace["status"], trace["source"], trace["provider"]), ("ok", "replay", provider), trace)

    def test_interface_flow_uses_recorded_answers(self):
        examples = self.http.get("/api/agent/status").json()["examples"]

        base = self.finished(self.http.post(f"{self.project}/evaluations", json={"version": 1}).json()["evaluation_id"])
        self.assert_recorded(base["summary_agent"], "mistral")
        self.assertTrue(base["summary"])

        change = self.http.post(f"{self.project}/change-requests", json={"text": examples["solicitud"]})
        self.assertEqual(change.status_code, 202, change.text)
        self.assert_recorded(change.json()["interpretation"]["agent"], "mistral")
        self.assertEqual(change.json()["version"], 2)
        proposal = self.finished(change.json()["evaluation_id"])
        self.assert_recorded(proposal["summary_agent"], "mistral")
        solution = self.job(proposal["agent_jobs"]["solution"])
        self.assert_recorded(solution["trace"], "openrouter")
        self.assertEqual(solution["output"]["recomendacion_id"], "B")

        picked = self.http.post(f"/api/alternatives/{proposal['id']}-B/select", json={"reviewer": "Oficina técnica"})
        self.assertEqual(picked.status_code, 200, picked.text)

        reading = self.http.post("/api/agent/interpret-notice", json={"text": examples["aviso"]}).json()
        self.assert_recorded(reading["agent"], "mistral")
        self.assertEqual((reading["closure"]["segment_id"], reading["closure"]["start_day"],
                          reading["closure"]["end_day"]), ("acceso-camiones", 15, 28))
        event = self.http.post("/api/events/external", json={
            "project_id": "PRJ-PROV-001", "type": "external_event", "source": "simulado", "payload": reading["closure"],
        }).json()
        self.assertTrue(event["event"]["relevant"])
        response = self.job(event["agent_job_id"])
        self.assert_recorded(response["trace"], "openrouter")
        self.assertEqual((response["output"]["estrategia_recomendada"], response["output"]["costo_acopio_uf"]),
                         ("anticipar_acopio", 300))
        closure = self.finished(event["evaluation_id"])
        self.assert_recorded(closure["summary_agent"], "mistral")
