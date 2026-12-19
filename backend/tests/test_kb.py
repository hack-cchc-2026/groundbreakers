"""Base de conocimiento: regla de suficiencia, validación del cargador, errores de conexión y citas del agente.

Sin red por defecto. `KB_LIVE_TESTS=1` agrega consultas reales contra Neon (necesita DATABASE_URL).
"""

import json
import os
from pathlib import Path
import sys
import tempfile
from unittest import TestCase, skipUnless
from unittest.mock import patch

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from domino.agent.tasks import Context, KnowledgeAnswer, decimal_es, knowledge_check, knowledge_fallback  # noqa: E402
from domino.agent.tools import TOOLS  # noqa: E402
from domino.kb import db, load, queries  # noqa: E402


def building(name: str, distance: int, units: int, *, destino="residencial", estado="en_venta") -> dict:
    return {"id": name, "nombre": name, "distancia_m": distance, "destino": destino, "estado": estado,
            "unidades": [{"uf_por_m2": 100 + 10 * index} for index in range(units)]}


class Sufficiency(TestCase):
    def test_three_priced_buildings_enable_the_estimate(self):
        result = queries.comparables([building("a", 100, 2), building("b", 200, 3), building("c", 590, 2)], 600)
        self.assertTrue(result["estimacion_valor_venta_habilitada"])
        self.assertEqual(result["residenciales_en_venta_con_precio"], 3)
        self.assertEqual(result["unidades_consideradas"], 7)
        self.assertEqual(result["uf_m2_rango_unidades"], [100, 120])

    def test_fewer_than_three_blocks_the_estimate_and_hides_figures(self):
        result = queries.comparables([building("a", 100, 2), building("b", 200, 2), building("c", 300, 1)], 600)
        self.assertFalse(result["estimacion_valor_venta_habilitada"])
        self.assertIn("No estimes valor de venta", result["alerta"])
        self.assertNotIn("uf_m2_mediana_unidades", result)

    def test_radius_offices_and_sold_buildings_do_not_count(self):
        result = queries.comparables([
            building("lejos", 700, 3), building("oficinas", 100, 3, destino="oficinas"),
            building("vendido", 100, 3, estado="vendido"), building("a", 100, 2), building("b", 150, 2),
        ], 600)
        self.assertEqual(result["total_edificios"], 4)
        self.assertEqual(result["residenciales_en_venta_con_precio"], 2)
        self.assertFalse(result["estimacion_valor_venta_habilitada"])

    def test_search_keeps_content_words(self):
        self.assertEqual(queries.any_terms("¿Cuántos estacionamientos exige la ordenanza?"), "estacionamientos")
        self.assertEqual(decimal_es(1.2, 2), "1,20")
        self.assertEqual(decimal_es(16), "16")


def write_kb(base: Path, *, origin="real", distance=120) -> None:
    (base / "00_manifest").mkdir(parents=True)
    province = base / "02_normativa_comunal" / "providencia"
    province.mkdir(parents=True)
    (base / "00_manifest" / "sources_manifest.json").write_text(json.dumps([{
        "id": "S1", "comuna": "Providencia", "capa": "normativa_comunal", "titulo": "Ordenanza", "origen_dato": "real",
        "fecha_extraccion": "2026-12-19", "vigencia": "vigente", "estado_extraccion": "ok"}]), encoding="utf-8")
    (province / "reglas_estructuradas.json").write_text(json.dumps([{
        "rule_id": "R1", "comuna": "Providencia", "zona": "EA5", "origen_dato": origin, "cita_exacta": "art. 4.3.11, p. 49",
        "source_id": "S1", "pisos_max_base": 5}]), encoding="utf-8")
    (province / "edificios_entorno.json").write_text(json.dumps({
        "comuna": "Providencia", "punto_referencia_id": "P1", "radio_busqueda_max_m": 600, "edificios": [{
            "id": "E1", "nombre": "Edificio", "direccion": "Calle 1", "distancia_al_predio_m": distance, "destino": "residencial",
            "estado": "en_venta", "origen_dato": "real", "fecha_dato": "2026-12-19",
            "unidades_muestra": [{"precio_uf": 5000, "superficie_m2": 40, "uf_por_m2": 125, "tipo_precio": "desde", "tipo_superficie": "util"}]}]}),
        encoding="utf-8")


class Loader(TestCase):
    def test_valid_folder_is_collected(self):
        with tempfile.TemporaryDirectory() as folder:
            write_kb(Path(folder))
            bundle = load.collect(Path(folder))
        self.assertEqual(len(bundle["normas"]), 1)
        self.assertEqual(bundle["unidades"][0]["id"], "E1-U01")

    def test_unknown_origin_is_rejected(self):
        with tempfile.TemporaryDirectory() as folder:
            write_kb(Path(folder), origin="inventado")
            with self.assertRaises(load.Invalid):
                load.collect(Path(folder))

    def test_building_outside_radius_is_rejected(self):
        with tempfile.TemporaryDirectory() as folder:
            write_kb(Path(folder), distance=750)
            with self.assertRaises(load.Invalid):
                load.collect(Path(folder))

    def test_dry_run_writes_nothing(self):
        with tempfile.TemporaryDirectory() as folder:
            write_kb(Path(folder))
            with patch.object(db, "connect", side_effect=AssertionError("no debe conectar")):
                self.assertEqual(load.main(["--dir", folder, "--dry-run"]), 0)


class Unavailable(TestCase):
    def setUp(self):
        self.env = patch.dict(os.environ, {"DATABASE_URL": "", "DATABASE_URL_UNPOOLED": ""})
        self.env.start()
        self.dotenv = patch.object(db, "load_dotenv", lambda: None)
        self.dotenv.start()

    def tearDown(self):
        self.dotenv.stop()
        self.env.stop()

    def test_tools_return_an_error_instead_of_raising(self):
        for name in ("consultar_norma_zona", "comparables_entorno", "parametros_demo"):
            result = TOOLS[name].execute({})
            self.assertFalse(result["disponible"], name)
            self.assertIn("DATABASE_URL", result["error"])

    def test_fallback_asks_for_human_review(self):
        output = knowledge_fallback({"pregunta": "altura máxima EA5"})
        self.assertTrue(output["requiere_revision_humana"])
        self.assertIn("no está disponible", output["respuesta"])


class Citations(TestCase):
    def context(self, tool="buscar_ordenanza", result=None) -> Context:
        context = Context({"pregunta": "estacionamientos"})
        context.add(tool, {}, result or {"resultados": [{"articulo": "Art. 8.1.03.", "titulo": "Exigencias de estacionamiento.", "pagina_pdf": 93}]})
        return context

    def answer(self, **values) -> KnowledgeAnswer:
        return KnowledgeAnswer.model_validate({"respuesta": "Ver artículo.", "citas": ["Art. 8.1.03., p. 93"],
                                               "requiere_revision_humana": False, **values})

    def test_citation_from_a_tool_is_accepted(self):
        self.assertEqual(knowledge_check(self.answer(), self.context()), [])

    def test_invented_article_is_rejected(self):
        problems = knowledge_check(self.answer(citas=["Art. 9.9.99., p. 1"]), self.context())
        self.assertTrue(any("no vienen de las herramientas" in problem for problem in problems))

    def test_answer_without_knowledge_tools_is_rejected(self):
        problems = knowledge_check(self.answer(), Context({"pregunta": "x"}))
        self.assertTrue(any("Consulta la base" in problem for problem in problems))

    def test_sufficiency_flag_must_match_the_tool(self):
        context = self.context()
        context.add("comparables_entorno", {}, {"suficiencia": {"estimacion_valor_venta_habilitada": False}})
        problems = knowledge_check(self.answer(estimacion_venta_habilitada=True), context)
        self.assertTrue(any("estimacion_venta_habilitada debe ser false" in problem for problem in problems))


@skipUnless(os.environ.get("KB_LIVE_TESTS") == "1", "KB_LIVE_TESTS=1 para consultar Neon")
class Live(TestCase):
    def test_ea5_rule_has_its_citation(self):
        rules = queries.zone_rules("Providencia", "EA5")
        base = next(rule for rule in rules if rule["rule_id"] == "PROV-EA5-BASE-01")
        self.assertEqual((base["pisos_max_base"], base["altura_max_base_m"], base["pagina_pdf"]), (5, 16, 49))

    def test_search_finds_parking_article(self):
        self.assertEqual(queries.search_ordinance("estacionamientos exigidos", "Providencia", 1)[0]["articulo"], "Art. 8.1.03.")

    def test_loaded_surroundings_meet_the_threshold(self):
        data = queries.surroundings("Providencia")
        self.assertTrue(queries.comparables(data["edificios"], 600)["estimacion_valor_venta_habilitada"])
