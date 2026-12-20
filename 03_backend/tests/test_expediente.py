"""Control del expediente: norma por comuna y zona, coherencia entre documentos y reemplazo de archivos.

Caso de aceptación: Patio El Avellanito (PR-A21), expediente sintético. ARQ-01 R01 declara 16,50 m frente al límite
de 16,00 m de EA5; ARQ-01 R02 baja a 15,50 m y deja desactualizada la memoria MEM-01.
"""

import json
import os
from pathlib import Path
import sys
from unittest import TestCase
from unittest.mock import patch

os.environ.setdefault("KB_SOURCE", "off")
os.environ.setdefault("MAIL_FEEDBACK", "0")

from fastapi.testclient import TestClient  # noqa: E402

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from data.agentes_dominio import evaluar_normativa_expediente  # noqa: E402
from domino.api import expediente, expediente_api  # noqa: E402
from domino.api.main import app  # noqa: E402

CASE = (Path(__file__).resolve().parents[2] / "04_frontend" / "src" / "test-fixtures" / "Providencia" / "01_Actuales"
        / "PR-A21_Patio_El_Avellanito")
ARQ, MEM = "PR-A21_ARQ-01_Corte_y_planta.pdf", "PR-A21_MEM-01_Memoria.pdf"
EA5 = {"rule_id": "PROV-EA5-BASE-01", "comuna": "Providencia", "zona": "EA5", "pisos_max_base": 5, "altura_max_base_m": 16,
       "constructibilidad_max": 1.2, "ocupacion_suelo_max": 0.3, "ocupacion_suelo_pisos_superiores": 0.4,
       "subdivision_minima_m2": 800, "cita_exacta": "Ordenanza Local Refundida PRCP 2007, art. 4.3.11, cuadro N°16, p. 49",
       "url_fuente": "https://providencia.cl/ordenanza.pdf", "pagina_pdf": 49, "origen_dato": "real"}
FOTO = {"origen_foto": "prueba", "comunas": {"Providencia": {"normas": {"EA5": [EA5]}}}}


def initial():
    return {path.name: path.read_bytes() for path in sorted(CASE.glob("*.pdf"))}


def doc(archivo, tipo, codigo=None, revision=None, **campos):
    return {"archivo": archivo, "sha256": archivo + str(sorted(campos.items())), "codigo": codigo, "tipo": tipo,
            "tipo_nombre": tipo, "revision": revision, "estado": "leido", "referencias": [], "revision_en": [],
            "campos": {k: {"valor": v, "pagina": 1, "ubicacion": "pág. 1", "texto": None, "target": None} for k, v in campos.items()}}


class AcceptanceTest(TestCase):
    """Los tres estados del flujo completo, a través de la API."""

    def setUp(self):
        self.client = TestClient(app)

    def evaluate(self, files, previous=None, foto=FOTO, decisions=None):
        data = {"anterior": json.dumps(previous)} if previous else {}
        if decisions:
            data["decisiones"] = json.dumps(decisions)
        with patch.object(expediente_api, "knowledge", return_value=foto):
            response = self.client.post("/api/expediente/evaluar", data=data,
                                        files=[("files", (name, body, "application/pdf")) for name, body in files.items()])
        self.assertEqual(response.status_code, 200, response.text)
        return response.json()

    def test_three_states(self):
        files = initial()
        first = self.evaluate(files)
        self.assertEqual(first["estado"], "NO CUMPLE")
        self.assertEqual((first["resumen"]["normativas"], first["resumen"]["documentales"]), (1, 0))
        height = next(c for c in first["normativa"]["controles"] if c["regla"] == "altura")
        self.assertEqual((height["estado"], height["valor"], height["limite"], height["exceso"]), ("NO CUMPLE", 16.5, 16.0, 0.5))
        self.assertEqual(height["fuentes"][0]["archivo"], ARQ)
        self.assertEqual(height["fuentes"][0]["revision"], "R01")
        self.assertIn("16,50 m", height["fuentes"][0]["texto"])
        self.assertIn("art. 4.3.11", first["normativa"]["norma"]["cita"])
        self.assertTrue(height["correccion"])
        others = [c for c in first["normativa"]["controles"] if c["regla"] != "altura"]
        self.assertTrue(others and all(c["estado"] == "CUMPLE" for c in others))

        files[ARQ] = (CASE / "revisiones" / "02_Reemplazo_del_plano" / ARQ).read_bytes()
        second = self.evaluate(files, first)
        self.assertEqual(second["estado"], "REQUIERE CORRECCIÓN")
        self.assertEqual((second["resumen"]["normativas"], second["resumen"]["documentales"]), (0, 1))
        modified = [d for d in second["cambios"]["documentos"] if d["estado"] == "modificado"]
        self.assertEqual([d["archivo"] for d in modified], [ARQ])
        self.assertEqual(modified[0]["campos"], [{"campo": "altura_m", "nombre": "Altura total", "antes": "16,50 m", "despues": "15,50 m"}])
        suggestion = second["discrepancias"][0]
        self.assertEqual((suggestion["documento"], suggestion["origen"]["codigo"], suggestion["origen"]["revision"]), (MEM, "ARQ-01", "R02"))
        self.assertEqual(suggestion["agente"], "Ingeniería")
        changes = {c["campo"]: c for c in suggestion["cambios"]}
        self.assertEqual((changes["altura_m"]["valor_actual"], changes["altura_m"]["valor_propuesto"]), ("16,50 m", "15,50 m"))
        self.assertEqual((changes["referencia"]["valor_actual"], changes["referencia"]["valor_propuesto"]), ("ARQ-01 R01", "ARQ-01 R02"))
        self.assertEqual(suggestion["revision_propuesta"], "R02")
        self.assertTrue(suggestion["aplicable"])
        ran = {a["agente"]: a["ejecutado"] for a in second["agentes"]}
        self.assertTrue(ran["Normativa"] and ran["Ingeniería"])
        self.assertFalse(ran["Costos"] or ran["Plazos"] or ran["Mercado"] or ran["Match"])

        response = self.client.post("/api/expediente/aplicar", data={"sugerencia": json.dumps(suggestion)},
                                    files={"file": (MEM, files[MEM], "application/pdf")})
        self.assertEqual(response.status_code, 200, response.text)
        self.assertEqual(response.headers["x-expediente-revision"], "R02")
        previous_mem = files[MEM]
        files[MEM] = response.content
        self.assertNotEqual(previous_mem, files[MEM])  # la versión anterior sigue disponible para quien la guarde

        third = self.evaluate(files, second)
        self.assertEqual(third["estado"], "VÁLIDO PARA LOS CONTROLES VERIFICADOS")
        self.assertEqual((third["resumen"]["normativas"], third["resumen"]["documentales"]), (0, 0))
        self.assertEqual(third["madurez"]["porcentaje"], 100)
        self.assertIn("No equivale a una aprobación municipal", third["aviso"])
        mem = next(d for d in third["documentos"] if d["archivo"] == MEM)
        self.assertEqual((mem["revision"], mem["campos"]["altura_m"]["valor"]), ("R02", 15.5))
        # La memoria no rige la altura: Normativa conserva su resultado y solo se repite la coherencia.
        self.assertTrue(third["normativa"].get("reutilizado"))
        ran = {a["agente"]: a["ejecutado"] for a in third["agentes"]}
        self.assertEqual([k for k, v in ran.items() if v], ["Ingeniería"])

    def test_corrected_memo_matches_backup(self):
        """La memoria que produce la aprobación declara lo mismo que la copia de respaldo de la carpeta 03."""
        backup = expediente.read_document(MEM, (CASE / "revisiones" / "03_Memoria_corregida" / MEM).read_bytes())
        files = initial()
        files[ARQ] = (CASE / "revisiones" / "02_Reemplazo_del_plano" / ARQ).read_bytes()
        suggestion = self.evaluate(files)["discrepancias"][0]
        corrected = self.client.post("/api/expediente/aplicar", data={"sugerencia": json.dumps(suggestion)},
                                     files={"file": (MEM, files[MEM], "application/pdf")}).content
        result = expediente.read_document(MEM, corrected)
        self.assertEqual({k: v["valor"] for k, v in result["campos"].items()}, {k: v["valor"] for k, v in backup["campos"].items()})
        self.assertEqual((result["revision"], result["referencias"][0]["revision"]), (backup["revision"], "R02"))

    def test_unchanged_file_reruns_nothing(self):
        files = initial()
        first = self.evaluate(files)
        again = self.evaluate(files, first)
        self.assertTrue(all(d["estado"] == "sin_cambios" for d in again["cambios"]["documentos"]))
        self.assertTrue(again["normativa"].get("reutilizado"))
        self.assertFalse(any(a["ejecutado"] for a in again["agentes"]))

    def test_upload_order_does_not_change_the_ruling_document(self):
        files = initial()
        files[ARQ] = (CASE / "revisiones" / "02_Reemplazo_del_plano" / ARQ).read_bytes()
        forward = self.evaluate(files)
        backward = self.evaluate(dict(reversed(list(files.items()))))
        self.assertEqual(forward["vigentes"]["altura_m"]["valor"], 15.5)
        self.assertEqual(backward["vigentes"]["altura_m"]["valor"], 15.5)
        self.assertEqual(backward["discrepancias"][0]["documento"], MEM)

    def test_rejected_suggestion_keeps_the_discrepancy(self):
        files = initial()
        files[ARQ] = (CASE / "revisiones" / "02_Reemplazo_del_plano" / ARQ).read_bytes()
        found = self.evaluate(files)
        rejected = self.evaluate(files, decisions={found["discrepancias"][0]["id"]: {"estado": "rechazada"}})
        self.assertEqual(rejected["estado"], "REQUIERE CORRECCIÓN")
        self.assertEqual(rejected["discrepancias"][0]["decision"]["estado"], "rechazada")

    def test_apply_refuses_a_changed_original(self):
        files = initial()
        files[ARQ] = (CASE / "revisiones" / "02_Reemplazo_del_plano" / ARQ).read_bytes()
        suggestion = self.evaluate(files)["discrepancias"][0]
        response = self.client.post("/api/expediente/aplicar", data={"sugerencia": json.dumps(suggestion)},
                                    files={"file": (MEM, files[ARQ], "application/pdf")})
        self.assertEqual(response.status_code, 409)

    def test_two_revisions_of_one_document_keep_the_latest(self):
        files = initial()
        files["PR-A21_ARQ-01_R02.pdf"] = (CASE / "revisiones" / "02_Reemplazo_del_plano" / ARQ).read_bytes()
        result = self.evaluate(files)
        self.assertEqual(result["vigentes"]["altura_m"]["valor"], 15.5)
        self.assertEqual(result["superpuestos"][0]["archivo"], ARQ)

    def test_without_knowledge_base_uses_published_demo_rule_or_reports_unknown(self):
        result = self.evaluate(initial(), foto=None)
        self.assertEqual(result["normativa"]["norma"]["base"], "contrato de la demo")
        self.assertEqual(result["estado"], "NO CUMPLE")


class RulesTest(TestCase):
    """Reglas genéricas: ninguna comuna ni límite está fijo en el código."""

    def values(self, **campos):
        return expediente.current_values([doc("FICHA.pdf", "ficha", **{k: v for k, v in campos.items() if k.startswith("location")}),
                                          doc("ARQ-01.pdf", "plano", "ARQ-01", "R01", **{k: v for k, v in campos.items() if not k.startswith("location")})])

    def test_other_commune_and_zone_use_their_own_rule(self):
        foto = {"comunas": {"Ñuñoa": {"normas": {"Z-3": [{"rule_id": "NU-Z3", "pisos_max_base": 7, "altura_max_base_m": 21,
                                                           "cita_exacta": "PRC Ñuñoa, art. 9", "origen_dato": "real"}]}}}}
        values = self.values(**{"location.comuna": "Ñuñoa", "location.zona_prc": "Z-3", "pisos": 6, "altura_m": 19.6})
        result = expediente.normativa(values, foto)
        self.assertEqual(result["estado"], "CUMPLE")
        self.assertEqual(result["norma"]["regla_id"], "NU-Z3")
        result = expediente.normativa(self.values(**{"location.comuna": "Ñuñoa", "location.zona_prc": "Z-3", "pisos": 8,
                                                     "altura_m": 22.4}), foto)
        self.assertEqual({c["regla"]: c["estado"] for c in result["controles"]}, {"altura": "NO CUMPLE", "pisos": "NO CUMPLE"})

    def test_zone_without_rule_is_not_verifiable(self):
        result = expediente.normativa(self.values(**{"location.comuna": "Valdivia", "location.zona_prc": "ZU-1", "pisos": 3,
                                                     "altura_m": 9.0}), FOTO)
        self.assertEqual(result["estado"], "NO VERIFICABLE")
        self.assertIn("Valdivia", result["resumen"])

    def test_missing_zone_is_not_verifiable(self):
        result = expediente.normativa(self.values(**{"location.comuna": "Providencia", "pisos": 5, "altura_m": 16.5}), FOTO)
        self.assertEqual(result["estado"], "NO VERIFICABLE")
        self.assertIn("zona", result["resumen"])

    def test_height_is_never_inferred_from_floors(self):
        values = self.values(**{"location.comuna": "Providencia", "location.zona_prc": "EA5", "pisos": 5, "terreno_m2": 1800,
                                "superficie_planta_m2": 320, "superficie_total_m2": 1600})
        height = next(c for c in expediente.normativa(values, FOTO)["controles"] if c["regla"] == "altura")
        self.assertEqual((height["estado"], height["valor"]), ("NO VERIFICABLE", None))

    def test_exact_limit_complies_and_fractions_are_exact(self):
        result = evaluar_normativa_expediente({"altura_m": {"valor": 16.0}, "pisos": {"valor": 5},
                                               "superficie_total_m2": {"valor": 2160}, "terreno_m2": {"valor": 1800}}, EA5)
        states = {c["regla"]: c["estado"] for c in result["controles"]}
        self.assertEqual((states["altura"], states["constructibilidad"]), ("CUMPLE", "CUMPLE"))
        over = evaluar_normativa_expediente({"superficie_total_m2": {"valor": 2161}, "terreno_m2": {"valor": 1800}}, EA5)
        self.assertEqual(next(c for c in over["controles"] if c["regla"] == "constructibilidad")["estado"], "NO CUMPLE")

    def test_document_dependencies_follow_the_ruling_document(self):
        docs = [doc("ARQ-01.pdf", "plano", "ARQ-01", "R03", altura_m=12.0, superficie_total_m2=900),
                doc("MEM-01.pdf", "memoria", "MEM-01", "R01", altura_m=12.0, superficie_total_m2=950),
                doc("PRE-01.xlsx", "presupuesto", "PRE-01", None, presupuesto_total_uf=1000),
                doc("FICHA.pdf", "ficha", presupuesto_total_uf=1200)]
        found = {d["documento"]: d for d in expediente.coherence(docs)}
        self.assertEqual(set(found), {"MEM-01.pdf", "FICHA.pdf"})
        self.assertEqual(found["MEM-01.pdf"]["cambios"][0]["valor_propuesto"], "900 m²")
        self.assertEqual(found["FICHA.pdf"]["agente"], "Costos")
        self.assertFalse(found["MEM-01.pdf"]["aplicable"])  # sin línea editable: se corrige en la herramienta de origen

    def test_conflict_without_ruling_document_has_no_proposal(self):
        docs = [doc("MEM-01.pdf", "memoria", "MEM-01", "R01", plazo_dias=120), doc("FICHA.pdf", "ficha", plazo_dias=150)]
        found = expediente.coherence(docs)
        self.assertEqual(len(found), 2)
        self.assertTrue(all(not d["cambios"] and d["sin_rector"] for d in found))


class OtherProjectsTest(TestCase):
    def test_existing_fixtures_still_evaluate(self):
        root = CASE.parents[2]
        for folder in sorted(root.glob("*/01_Actuales/*")):
            files = [p for p in folder.glob("*.pdf")]
            docs = [expediente.read_document(p.name, p.read_bytes()) for p in files]
            result = expediente.evaluate(docs, FOTO)
            self.assertIn(result["estado"], {"NO CUMPLE", "REQUIERE CORRECCIÓN", "NO VERIFICABLE",
                                             "VÁLIDO PARA LOS CONTROLES VERIFICADOS"}, folder.name)
