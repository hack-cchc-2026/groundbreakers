"""Informe consolidado: el correo y el PDF dicen lo mismo que la app, en los cinco escenarios de PR-A21.

Dos fixtures en 04_frontend/tests/fixtures:
- informe-evaluaciones-pr-a21.json: evaluaciones reales del expediente (este archivo las genera con
  `python 03_backend/tests/test_informe.py --escribir`). La corrección se aplica igual que /api/expediente/aplicar.
- informe-reportes-pr-a21.json: los informes que arma la app con esas evaluaciones y sus casos
  (04_frontend/tests/informe.test.js los genera con UPDATE_INFORME=1 y comprueba que no cambien).

Aquí cada informe de la app pasa por /api/notify/informe con transporte outbox (sin red) y se compara con el correo
y el PDF que salieron: estado general, cifras, casos, valores y que nunca concluya «sin hallazgos» con algo abierto.
"""

from email import message_from_bytes, policy
from io import BytesIO
import json
import os
from pathlib import Path
import re
import sys
from tempfile import TemporaryDirectory
from unittest import TestCase
from unittest.mock import patch

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from domino.api import audit_files, expediente  # noqa: E402
from domino.api.expediente_api import knowledge  # noqa: E402
from domino.notify import informe  # noqa: E402

ROOT = Path(__file__).resolve().parents[2]
CASE = ROOT / "04_frontend" / "src" / "test-fixtures" / "Providencia" / "01_Actuales" / "PR-A21_Patio_El_Avellanito"
FIXTURES = ROOT / "04_frontend" / "tests" / "fixtures"
EVALUATIONS = FIXTURES / "informe-evaluaciones-pr-a21.json"
REPORTS = FIXTURES / "informe-reportes-pr-a21.json"
ARQ, MEM, SAN = "PR-A21_ARQ-01_Corte_y_planta.pdf", "PR-A21_MEM-01_Memoria.pdf", "PR-A21_SAN-01_Sanitario.pdf"
FORBIDDEN = ("sin hallazgos", "todo en orden", "proyecto válido")
WORKERS = {"trabajadores": [{"id": "a", "nombre": "Ana Equipo", "correo": "ana@example.com", "rol": "Equipo",
                             "grupos": ["equipo"]}]}


def slim(evaluation):
    return {"documentos": [{k: d[k] for k in ("archivo", "codigo", "revision", "sha256", "campos")}
                           for d in evaluation["documentos"]],
            "vigentes": evaluation["vigentes"], "normativa": evaluation["normativa"]}


def evaluate(files, previous=None, decisions=None):
    docs = [expediente.read_document(name, content) for name, content in sorted(files.items())]
    return expediente.evaluate(docs, knowledge(), previous and slim(previous), decisions) | {"sin_lectura": [], "superpuestos": []}


def evaluations():
    """Las cinco evaluaciones del flujo de la app: crear, plano nuevo, cambio irrelevante, corrección y verificación."""
    files = {path.name: path.read_bytes() for path in CASE.glob("*.pdf")}
    inicial = evaluate(files)
    files[ARQ] = (CASE / "revisiones" / "02_Reemplazo_del_plano" / ARQ).read_bytes()
    plano = evaluate(files, inicial)
    # Cambio sin datos nuevos: el mismo PDF sanitario con otra huella (un comentario al final del archivo).
    files[SAN] = files[SAN] + b"\n% GroundZero: copia guardada otra vez\n"
    irrelevante = evaluate(files, plano)
    [suggestion] = irrelevante["discrepancias"]
    files[MEM] = audit_files.improve(MEM, files[MEM], expediente.apply_targets(suggestion))  # como /expediente/aplicar
    decisions = {suggestion["id"]: {"estado": "aprobada", "revision": suggestion["revision_propuesta"]}}
    corregido = evaluate(files, irrelevante, decisions)
    verificado = evaluate(files, None, decisions)
    return {"inicial": inicial, "plano_r02": plano, "cambio_irrelevante": irrelevante, "correccion": corregido,
            "verificacion": verificado}


def text_of(pdf_bytes):
    from pypdf import PdfReader
    return " ".join(" ".join((page.extract_text() or "").split()) for page in PdfReader(BytesIO(pdf_bytes)).pages)


class Evaluaciones(TestCase):
    def test_fixture_matches_the_live_evaluator(self):
        stored = json.loads(EVALUATIONS.read_text(encoding="utf-8"))
        for name, live in evaluations().items():
            with self.subTest(name):
                self.assertEqual(stored[name]["estado"], live["estado"])
                self.assertEqual(stored[name]["resumen"], live["resumen"])
                # La revisión corregida no es idéntica byte a byte (fechas internas del PDF): se comparan los datos leídos.
                read = lambda e: [(d["archivo"], d["revision"], {k: v["valor"] for k, v in d["campos"].items()})  # noqa: E731
                                  for d in e["documentos"]]
                self.assertEqual(read(stored[name]), read(live))

    def test_expected_results_of_each_step(self):
        stored = json.loads(EVALUATIONS.read_text(encoding="utf-8"))
        [altura] = [c for c in stored["inicial"]["normativa"]["controles"] if c["estado"] == "NO CUMPLE"]
        self.assertEqual((altura["valor"], altura["limite"], altura["exceso"]), (16.5, 16.0, 0.5))
        [memoria] = stored["plano_r02"]["discrepancias"]
        self.assertEqual((memoria["codigo"], memoria["cambios"][0]["valor_actual"], memoria["cambios"][0]["valor_propuesto"]),
                         ("MEM-01", "16,50 m", "15,50 m"))
        self.assertEqual(stored["cambio_irrelevante"]["resumen"], stored["plano_r02"]["resumen"])
        self.assertEqual(stored["correccion"]["estado"], "VÁLIDO PARA LOS CONTROLES VERIFICADOS")
        self.assertEqual(stored["verificacion"]["estado"], "VÁLIDO PARA LOS CONTROLES VERIFICADOS")


class Estados(TestCase):
    def report(self, **changes):
        base = {"evento": {"tipo": "creacion", "at": 1},
                "proyecto": {"id": "p", "nombre": "Obra"}, "evaluacion": {"completa": True, "documentos": 1}}
        return informe.Informe.model_validate(base | changes)

    def finding(self, tipo):
        return {"clave": tipo, "tipo": tipo, "agente": "Normativa", "prioridad": "Alta", "titulo": "x", "explicacion": "x"}

    def test_rules_in_order(self):
        case = lambda **c: {"numero": 1, "titulo": "Caso", **c}  # noqa: E731
        self.assertEqual(informe.estado_general(self.report(evaluacion={"completa": False})), informe.INCOMPLETA)
        self.assertEqual(informe.estado_general(self.report(casos={"abiertos": [case(prioridad="Crítica")]},
                                                            hallazgos=[self.finding("normativa")])), informe.CRITICO)
        self.assertEqual(informe.estado_general(self.report(hallazgos=[self.finding("documental"), self.finding("normativa")])),
                         informe.NORMATIVO)
        self.assertEqual(informe.estado_general(self.report(hallazgos=[self.finding("documental")])), informe.CORRECCIONES)
        self.assertEqual(informe.estado_general(self.report(hallazgos=[self.finding("informacion")])), informe.INSUFICIENTE)
        self.assertEqual(informe.estado_general(self.report(evaluacion={"completa": True, "sin_lectura": ["Plano.dwg"]})),
                         informe.INSUFICIENTE)
        self.assertEqual(informe.estado_general(self.report(casos={"abiertos": [case(estado="ok")]})), informe.HUMANA)
        self.assertEqual(informe.estado_general(self.report()), informe.VALIDO)

    def test_only_links_to_this_app_are_kept(self):
        good = "https://groundzero-cchc.vercel.app/#/auditorias/" + "0" * 8 + "-0000-0000-0000-" + "0" * 12 + "/1/" + "a" * 43
        report = self.report(auditoria=[{"nombre": "a.pdf", "estado": "Con observaciones", "url": good},
                                        {"nombre": "b.pdf", "estado": "Con observaciones", "url": "https://evil.example/x"}])
        self.assertEqual(informe.allowed_links(report, "https://groundzero-cchc.vercel.app"), [good, None])


class CorreoIgualALaApp(TestCase):
    """Cada informe que arma la app sale por correo con el mismo contenido, en el cuerpo y en el PDF."""

    def setUp(self):
        self.tmp = Path(self.enterContext(TemporaryDirectory()))
        (self.tmp / "destinatarios.json").write_text(json.dumps(WORKERS), encoding="utf-8")
        self.enterContext(patch.dict(os.environ, {
            "DEMO_REPLAY": "1", "MAIL_AUTO": "0", "MAIL_FEEDBACK": "1", "MAIL_FEEDBACK_SYNC": "1",
            "MAIL_FEEDBACK_GROUP": "equipo", "MAIL_TRANSPORT": "outbox", "MAIL_OUTBOX_DIR": str(self.tmp / "out"),
            "MAIL_RECIPIENTS_FILE": str(self.tmp / "destinatarios.json"), "AUDIT_PUBLIC_URL": "http://127.0.0.1:5173"}))
        from fastapi.testclient import TestClient
        from domino.api.main import app
        self.http = self.enterContext(TestClient(app))

    def mails(self):
        return [message_from_bytes(path.read_bytes(), policy=policy.default)
                for path in sorted((self.tmp / "out").glob("*.eml"), key=lambda p: p.stat().st_mtime_ns)]

    def send(self, report):
        reply = self.http.post("/api/notify/informe", json=report)
        self.assertEqual(reply.status_code, 202, reply.text)
        return reply.json()

    def test_each_scenario_mail_and_pdf_match_the_app(self):
        reports = json.loads(REPORTS.read_text(encoding="utf-8"))
        self.assertEqual([r["nombre"] for r in reports],
                         ["creacion", "plano_r02", "cambio_irrelevante", "correccion_verificada", "evaluacion_fallida"])
        for index, item in enumerate(reports, 1):
            report = item["informe"]
            with self.subTest(item["nombre"]):
                reply = self.send(report)
                self.assertEqual(reply["correo"]["estado"], "enviado")
                self.assertEqual(reply["estado"], report["estado"])  # misma regla en la app y en la API
                mails = self.mails()
                self.assertEqual(len(mails), index)
                mail = mails[-1]
                body = mail.get_body(preferencelist=("plain",)).get_content()
                [attachment] = list(mail.iter_attachments())
                self.assertEqual(attachment.get_filename(), "informe-consolidado.pdf")
                pdf = text_of(attachment.get_payload(decode=True))
                flat = " ".join(body.split())
                self.assertIn(report["estado"], mail["Subject"])
                self.assertIn("Estado general: " + report["estado"], flat)
                self.assertIn(report["estado"], pdf)
                opened, closed = report["casos"]["abiertos"], report["casos"]["cerrados"]
                for label, count in (("Incumplimientos normativos", sum(h["tipo"] == "normativa" for h in report["hallazgos"])),
                                     ("Discrepancias documentales", sum(h["tipo"] == "documental" for h in report["hallazgos"]))):
                    shown = count if report["evaluacion"]["completa"] else "sin evaluar"
                    self.assertIn(f"{label}: {shown}", flat)
                    self.assertIn(f"{label} ({count if report['evaluacion']['completa'] else 'sin evaluar'})", pdf)
                self.assertIn(f"Casos abiertos ({len(opened)})", pdf)
                self.assertIn(f"Casos cerrados ({len(closed)})", pdf)
                for case in opened + closed:
                    self.assertIn(f"Caso {case['numero']:03d}", pdf)
                for finding in report["hallazgos"]:
                    for value in (finding["valor"], finding["esperado"], finding["agente"], finding["prioridad"]):
                        if value:
                            self.assertIn(value, flat + " " + pdf)
                    self.assertIn(f"Caso {finding['caso']:03d}", flat)
                lowered = (mail["Subject"] + " " + flat + " " + pdf).lower()
                if report["estado"] != informe.VALIDO:
                    for phrase in FORBIDDEN:
                        self.assertNotIn(phrase, lowered)
                    self.assertNotIn("no existen problemas pendientes", lowered)
                self.check_scenario(item["nombre"], report, flat, pdf)

    def check_scenario(self, name, report, body, pdf):
        if name == "creacion":
            self.assertEqual(report["estado"], informe.NORMATIVO)
            [finding] = report["hallazgos"]
            self.assertEqual((finding["valor"], finding["esperado"]), ("16,50 m", "16,00 m"))
            self.assertIn("excede en 0,50 m", body)
            self.assertIn("Casos abiertos: 1", body)
            self.assertIn("Queda 1 caso abierto en el proyecto.", body)
        if name == "plano_r02":
            self.assertEqual(report["estado"], informe.CORRECCIONES)
            self.assertIn("Casos resueltos con este cambio: Caso 001.", body)
            self.assertIn("Casos nuevos o reabiertos: Caso 002.", body)
            self.assertIn("R01 → R02", body)
            self.assertIn("Altura total: 16,50 m → 15,50 m", body)
            self.assertIn("16,50 m", pdf)
            self.assertIn("15,50 m", pdf)
            self.assertIn("MEM-01", body)
        if name == "cambio_irrelevante":
            self.assertEqual(report["estado"], informe.CORRECCIONES)
            self.assertIn("No se detectaron problemas nuevos con este cambio.", body)
            self.assertIn("Siguen abiertos de antes: Caso 002.", body)
            self.assertIn("No cambió ningún dato que usen los agentes.", body)
        if name == "correccion_verificada":
            self.assertEqual(report["estado"], informe.VALIDO)
            self.assertEqual((len(report["casos"]["abiertos"]), len(report["casos"]["cerrados"])), (0, 2))
            self.assertIn("Casos resueltos con este cambio: Caso 002.", body)
            self.assertIn("No existen problemas pendientes en los controles verificados.", body)
            self.assertIn("Incumplimientos normativos: 0", body)
            self.assertIn("Discrepancias documentales: 0", body)
            self.assertIn("Agentes ejecutados: Normativa, Ingeniería, Costos, Plazos, Mercado y Match", body)
            self.assertIn("Agentes que se activaron con el cambio: Ingeniería.", body)
        if name == "evaluacion_fallida":
            self.assertEqual(report["estado"], informe.INCOMPLETA)
            self.assertIn("No terminó la evaluación del expediente", body)
            self.assertIn("Incumplimientos normativos: sin evaluar", body)
            self.assertNotIn("No se detectaron problemas nuevos", body)
            self.assertIn("No se puede afirmar que no existan problemas pendientes", body)
            self.assertIn("Caso 002", pdf)

    def test_same_report_is_sent_once(self):
        report = json.loads(REPORTS.read_text(encoding="utf-8"))[1]["informe"]
        first, second = self.send(report), self.send(report)
        self.assertEqual(first["clave"], second["clave"])
        self.assertEqual(len(self.mails()), 1)
        other = {**report, "evento": {**report["evento"], "tipo": "reevaluacion"}}
        self.assertNotEqual(self.send(other)["clave"], first["clave"])
        self.assertEqual(len(self.mails()), 2)

    def test_malformed_reports_are_rejected(self):
        self.assertEqual(self.http.post("/api/notify/informe", json={"evento": {"tipo": "otro", "at": 1}}).status_code, 422)
        self.assertFalse((self.tmp / "out").exists() and list((self.tmp / "out").glob("*.eml")))


if __name__ == "__main__" and "--escribir" in sys.argv:
    EVALUATIONS.write_text(json.dumps(evaluations(), ensure_ascii=False, indent=1) + "\n", encoding="utf-8")
    print("Escrito", EVALUATIONS.relative_to(ROOT))
