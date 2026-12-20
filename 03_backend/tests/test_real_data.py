"""Datos reales aplicados a los agentes de dominio. Usa una foto sintética: los datos reales no van al repo."""

from copy import deepcopy
import json
import os
from pathlib import Path
import sys
import tempfile
from unittest import TestCase
from unittest.mock import patch

os.environ.setdefault("KB_SOURCE", "off")

from fastapi.testclient import TestClient  # noqa: E402

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
sys.path.insert(0, str(Path(__file__).resolve().parents[2]))

from data.agente_match import cargar_datos  # noqa: E402
from data.agentes_dominio import verificar_suelo  # noqa: E402
from data.datos_reales import aplicar, mercado_desde_foto, supuestos_mercado  # noqa: E402
from domino.agent import tools  # noqa: E402
from domino.api.main import app  # noqa: E402
from domino.kb import snapshot as kb_snapshot  # noqa: E402


def unit(value):
    return {"uf_por_m2": value, "precio_uf": 5000, "superficie_m2": 50}


def building(ident, distance, units, floors=None, destination="residencial"):
    return {"id": ident, "nombre": f"Edificio {ident}", "distancia_m": distance, "pisos": floors, "destino": destination,
            "estado": "en_venta", "fuente_nombre": "fuente sintética", "url_fuente": None, "fecha_dato": "2026-12-19",
            "origen_dato": "sintetico", "unidades": [unit(value) for value in units]}


PHOTO = {
    "origen_foto": "neon", "consultado": "2026-12-19T00:00:00+00:00",
    "parametros": {
        "margen_minimo_constructora_pct": {"clave": "margen_minimo_constructora_pct", "valor": 15, "fuente": "Supuesto",
                                           "url_fuente": None, "origen_dato": "pendiente_validacion_mentor",
                                           "fecha_referencia": "2026-12-19"},
        "uf_fecha_demo": {"clave": "uf_fecha_demo", "valor": 40000.5, "fuente": "SII (sintético)", "url_fuente": None,
                          "origen_dato": "sintetico", "fecha_referencia": "2026-12-19"},
        "ratio_costo_construccion_sobre_venta_pct": {"valor": None, "valor_rango": [35, 50],
                                                     "origen_dato": "pendiente_validacion_mentor"},
    },
    "comunas": {"Providencia": {
        "normas": {"EA5": [
            {"rule_id": "INC", "pisos_max_base": None, "altura_max_base_m": None, "constructibilidad_max": None},
            {"rule_id": "BASE", "pisos_max_base": 5, "altura_max_base_m": 16, "constructibilidad_max": 1.2,
             "ocupacion_suelo_max": 0.3, "ocupacion_suelo_pisos_superiores": 0.4, "subdivision_minima_m2": 800,
             "cita_exacta": "Ordenanza sintética, art. 1", "cita_textual_breve": "", "pagina_pdf": 1,
             "url_fuente": None, "origen_dato": "sintetico", "requiere_revision_humana": False},
        ]},
        "edificios": [building("E1", 100, [100, 110, 120], floors=6), building("E2", 200, [130, 140]),
                      building("E3", 300, [150, 160]), building("E4", 400, [999]),   # 1 unidad: precio desconocido
                      building("E5", 900, [200, 210])],                                # fuera del radio
    }},
}


class ApplyTest(TestCase):
    def setUp(self):
        self.case = cargar_datos()

    def test_without_photo_case_stays_simulated(self):
        result = aplicar(self.case, None)
        self.assertEqual(result["ubicacion"], self.case["ubicacion"])
        self.assertIsNone(result["fuentes_datos"]["foto"])
        self.assertTrue(all(items == [] for items in result["fuentes_datos"]["por_agente"].values()))

    def test_photo_sets_norm_margin_and_uf_with_sources(self):
        result = aplicar(self.case, PHOTO)
        self.assertEqual(result["ubicacion"]["norma_real"]["rule_id"], "BASE")
        self.assertEqual(result["parametros_comerciales"]["costo_maximo_permitido_uf"], 17850)
        self.assertEqual(result["valor_uf"]["clp"], 40000.5)
        sources = result["fuentes_datos"]["por_agente"]
        self.assertTrue(sources["Normativa"] and sources["Costos"] and sources["Mercado"])
        self.assertEqual(sources["Match"], [])
        self.assertNotIn("norma_real", self.case["ubicacion"])   # no modifica el caso original

    def test_model_view_is_unchanged_when_values_match(self):
        # Garantiza que las respuestas grabadas siguen sirviendo.
        with patch.object(tools, "_case", lambda: aplicar(cargar_datos(), PHOTO)):
            real = tools.dumps(tools.project_overview(tools.NoArgs()))
            evaluation = tools.dumps(tools.evaluate_alternative(tools.AlternativeArgs(alternativa_id="B", costo_acopio_uf=300)))
        with patch.object(tools, "_case", lambda: aplicar(cargar_datos(), None)):
            self.assertEqual(real, tools.dumps(tools.project_overview(tools.NoArgs())))
            self.assertEqual(evaluation, tools.dumps(
                tools.evaluate_alternative(tools.AlternativeArgs(alternativa_id="B", costo_acopio_uf=300))))


class LandTest(TestCase):
    def setUp(self):
        self.place = aplicar(cargar_datos(), PHOTO)["ubicacion"]
        self.b = {"id": "B", "pisos": 5, "superficie_planta_m2": 480}

    def test_unknown_land_is_not_verifiable(self):
        result = verificar_suelo(self.b, self.place)
        self.assertEqual(result["estado"], "NO_VERIFICABLE")
        self.assertEqual(result["terreno_requerido_m2"], 2000)        # 2.400 m² / 1,2
        self.assertEqual(result["regla_determinante"], "constructibilidad")

    def test_known_land_decides_exactly(self):
        self.place["superficie_terreno_m2"] = 2000
        self.assertEqual(verificar_suelo(self.b, self.place)["estado"], "CUMPLE")
        self.place["superficie_terreno_m2"] = 1999
        self.assertEqual(verificar_suelo(self.b, self.place)["estado"], "CONFLICTO")

    def test_rounds_up_land_requirement(self):
        result = verificar_suelo({"id": "C", "pisos": 4, "superficie_planta_m2": 400}, self.place)
        self.assertEqual(result["terreno_requerido_m2"], 1334)        # 1.600 / 1,2 = 1.333,3 → 1.334

    def test_null_coefficients_are_skipped(self):
        self.place["norma_real"].update(constructibilidad_max=None, ocupacion_suelo_max=None,
                                        ocupacion_suelo_pisos_superiores=None, subdivision_minima_m2=None)
        self.assertIsNone(verificar_suelo(self.b, self.place))

    def test_no_real_norm_means_no_check(self):
        self.assertIsNone(verificar_suelo(self.b, cargar_datos()["ubicacion"]))


class MarketFromPhotoTest(TestCase):
    def test_price_is_median_of_units_and_single_unit_is_unknown(self):
        market = mercado_desde_foto(PHOTO, "Providencia", {})
        prices = {item["id"]: item["precio_uf_m2"] for item in market["entorno"]}
        self.assertEqual(prices["E1"], 110)
        self.assertEqual(prices["E2"], 135)
        self.assertIsNone(prices["E4"])
        self.assertIsNone(market["topografia"])

    def test_commune_without_data(self):
        self.assertIsNone(mercado_desde_foto(PHOTO, "Ñuñoa", {}))
        self.assertIsNone(mercado_desde_foto({"comunas": {"Ñuñoa": {"edificios": []}}}, "Ñuñoa", {}))

    def test_market_agent_uses_real_commune(self):
        with patch.object(tools, "real_data", lambda: PHOTO):
            tools._market.cache_clear()
            try:
                result = tools.analyze_market(tools.MarketArgs(comuna="Providencia"))
            finally:
                tools._market.cache_clear()
        self.assertEqual(result["origen_datos"], "real")
        self.assertEqual(result["precios"]["comparables"], ["E1", "E2", "E3"])
        self.assertEqual(result["entorno"]["posicion"], "INSUFICIENTE")   # solo 1 edificio con pisos conocidos
        self.assertIn("pendiente de validar", result["recomendaciones"][0]["mensaje"])

    def test_assumed_range_comes_from_photo(self):
        result = supuestos_mercado(PHOTO, {"relacion_contrato_venta_pct": {"min": 1, "max": 2}})
        self.assertEqual(result["relacion_contrato_venta_pct"], {"min": 35, "max": 50})


class SnapshotTest(TestCase):
    def tearDown(self):
        kb_snapshot.snapshot.cache_clear()

    def test_off_returns_nothing(self):
        with patch.dict(os.environ, {"KB_SOURCE": "off"}):
            self.assertIsNone(kb_snapshot.reload())

    def test_cache_mode_reads_local_copy(self):
        with tempfile.TemporaryDirectory() as folder:
            path = Path(folder) / "kb.json"
            path.write_text(json.dumps(PHOTO), encoding="utf-8")
            with patch.object(kb_snapshot, "CACHE", path), patch.dict(os.environ, {"KB_SOURCE": "cache"}):
                self.assertEqual(kb_snapshot.reload()["origen_foto"], "copia_local")

    def test_auto_falls_back_to_copy_when_neon_fails(self):
        def fail():
            raise RuntimeError("sin red")
        with tempfile.TemporaryDirectory() as folder:
            path = Path(folder) / "kb.json"
            path.write_text(json.dumps(PHOTO), encoding="utf-8")
            with patch.object(kb_snapshot, "CACHE", path), patch.object(kb_snapshot, "fetch", fail), \
                    patch.dict(os.environ, {"KB_SOURCE": "auto"}):
                self.assertEqual(kb_snapshot.reload()["origen_foto"], "copia_local")
            with patch.object(kb_snapshot, "CACHE", Path(folder) / "no.json"), patch.object(kb_snapshot, "fetch", fail), \
                    patch.dict(os.environ, {"KB_SOURCE": "auto"}):
                self.assertIsNone(kb_snapshot.reload())


class DataSourcesApiTest(TestCase):
    def test_simulated_without_knowledge_base(self):
        with patch.dict(os.environ, {"DEMO_REPLAY": "1"}), patch.object(tools, "_case", lambda: aplicar(cargar_datos(), None)):
            body = TestClient(app).get("/api/agents/data-sources").json()
        self.assertTrue(all(item["estado"] == "simulado" for item in body["agentes"]))
        self.assertTrue(all(value is None for value in body["normativa"]["verificacion_suelo"].values()))

    def test_real_sources_listed(self):
        with patch.dict(os.environ, {"DEMO_REPLAY": "1"}), patch.object(tools, "_case", lambda: aplicar(cargar_datos(), PHOTO)):
            body = TestClient(app).get("/api/agents/data-sources").json()
        states = {item["agente"]: item["estado"] for item in body["agentes"]}
        self.assertEqual(states["Normativa"], "real")
        self.assertEqual(states["Match"], "simulado")
        self.assertEqual(body["normativa"]["verificacion_suelo"]["B"]["terreno_requerido_m2"], 2000)
