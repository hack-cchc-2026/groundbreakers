from copy import deepcopy
import os
from pathlib import Path
import sys
from unittest import TestCase
from unittest.mock import patch

os.environ.setdefault("KB_SOURCE", "off")   # estas pruebas usan las comunas sintéticas

from fastapi.testclient import TestClient

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
sys.path.insert(0, str(Path(__file__).resolve().parents[2]))

from data.agente_mercado import analizar_mercado, cargar_mercado  # noqa: E402
from domino.agent.tasks import TASKS  # noqa: E402
from domino.agent.tools import case  # noqa: E402
from domino.api.main import app  # noqa: E402


def topics(result: dict) -> dict:
    return {item["tema"]: item for item in result["recomendaciones"]}


class MarketDomainTest(TestCase):
    def setUp(self):
        self.case, self.market = case(), cargar_mercado()

    def test_three_comunas_with_sources(self):
        for comuna in ("Providencia", "Ñuñoa", "Las Condes"):
            result = analizar_mercado(self.case, self.market, comuna)
            self.assertEqual(result["precios"]["estado"], "SUFICIENTE")
            self.assertEqual(result["origen_datos"], "sintetico")
            for item in result["entorno"]["edificios"]:
                self.assertTrue(item["fuente"] and item["localizador"] and item["fecha"])

    def test_unknown_distance_and_far_buildings_are_excluded(self):
        result = analizar_mercado(self.case, self.market, "Providencia")
        excluded = {item["id"]: item["motivo"] for item in result["entorno"]["excluidos"]}
        self.assertEqual(excluded["PRV-10"], "distancia desconocida")
        self.assertIn("fuera del radio", excluded["PRV-09"])
        self.assertNotIn("PRV-09", result["precios"]["comparables"])

    def test_null_price_is_unknown_not_zero(self):
        result = analizar_mercado(self.case, self.market, "Providencia")
        self.assertIn("PRV-05", result["precios"]["residenciales_sin_precio"])
        self.assertNotIn("PRV-05", result["precios"]["comparables"])
        self.assertGreater(result["precios"]["uf_m2"]["min"], 0)

    def test_offices_do_not_set_the_residential_price(self):
        result = analizar_mercado(self.case, self.market, "Providencia")
        self.assertNotIn("PRV-06", result["precios"]["comparables"])

    def test_no_comparables_means_no_value(self):
        market = deepcopy(self.market)
        for item in market["comunas"][0]["entorno"]:
            item["precio_uf_m2"] = None
        result = analizar_mercado(self.case, market, "Providencia")
        self.assertEqual(result["precios"]["estado"], "SIN_DATOS")
        self.assertIsNone(result["valor"])
        self.assertEqual(topics(result)["precio"]["nivel"], "INFORMATIVO")

    def test_empty_surroundings_is_absence_of_results(self):
        market = deepcopy(self.market)
        market["comunas"][0]["entorno"] = []
        result = analizar_mercado(self.case, market, "Providencia")
        self.assertEqual(result["entorno"]["edificios"], [])
        self.assertEqual(result["entorno"]["posicion"], "SIN_DATOS")
        self.assertNotIn("entorno", topics(result))

    def test_cost_over_margin_suggests_renegotiation_with_exact_price(self):
        # 17.900 UF con margen mínimo 15 %: precio mínimo 17.900 / 0,85 = 21.058,8 → 21.059 UF.
        result = analizar_mercado(self.case, self.market, "Providencia", "B", costo_total_uf=17900)
        self.assertEqual(result["precio_minimo_para_margen_uf"], 21059)
        self.assertEqual(topics(result)["precio"]["nivel"], "ACCION")

    def test_exact_margin_needs_no_new_price(self):
        result = analizar_mercado(self.case, self.market, "Providencia", "B", costo_total_uf=17850)
        self.assertEqual(result["precio_minimo_para_margen_uf"], 21000)
        self.assertNotEqual(topics(result)["precio"]["nivel"], "ACCION")

    def test_slope_alert_only_on_steep_site(self):
        self.assertIn("topografia", topics(analizar_mercado(self.case, self.market, "Las Condes")))
        self.assertNotIn("topografia", topics(analizar_mercado(self.case, self.market, "Providencia")))

    def test_unknown_comuna(self):
        with self.assertRaises(ValueError):
            analizar_mercado(self.case, self.market, "Arica")

    def test_tool_is_not_in_recorded_tasks(self):
        # Agregar la herramienta no cambia las claves de las respuestas grabadas.
        for task in TASKS.values():
            self.assertNotIn("analizar_mercado", task.tools)


class MarketApiTest(TestCase):
    def setUp(self):
        self.enterContext(patch.dict(os.environ, {"DEMO_REPLAY": "1"}))
        self.http = self.enterContext(TestClient(app))

    def test_comunas(self):
        response = self.http.get("/api/market/comunas")
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.json()["comunas"], ["Providencia", "Ñuñoa", "Las Condes"])

    def test_market_with_storage_cost(self):
        response = self.http.get("/api/market", params={"comuna": "Providencia", "alternative": "B",
                                                        "storage_cost_uf": 400})
        self.assertEqual(response.status_code, 200, response.text)
        body = response.json()
        self.assertEqual(body["costo_total_uf"], 17900)
        self.assertEqual(body["precio_minimo_para_margen_uf"], 21059)

    def test_unknown_comuna_is_404(self):
        self.assertEqual(self.http.get("/api/market", params={"comuna": "Arica"}).status_code, 404)

    def test_invalid_alternative_is_rejected(self):
        self.assertIn(self.http.get("/api/market", params={"alternative": "E"}).status_code, (400, 422))
