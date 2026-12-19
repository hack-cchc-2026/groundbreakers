"""Láminas PDF de la oficina técnica: se leen por su formato, sin líneas «campo: valor»."""

from pathlib import Path
import sys
from unittest import TestCase

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
sys.path.insert(0, str(Path(__file__).resolve().parents[2]))

from domino.api.ingestion import records_to_sheet  # noqa: E402
from domino.api.layout import read_layout  # noqa: E402

HEAD = "GroundZero /   OFICINA TÉCNICA PR-X01    /    {code}\nEdificio Prueba   /   Ñuñoa\n{title}\n{kind}\n" \
       "SIMULACIÓN   /   SIN VALIDEZ TÉCNICA NI CONTRACTUAL 10.12.2026     /     R01     /     1 de 1\n"
FICHA = HEAD.format(code="00", title="Ficha del proyecto", kind="Residencial    /    En estudio") + """\
Estado Pisos Altura Planta tipo Superficie total
Base 4 12 m 350 m² 1.400 m²
Propuesta 5 15 m 350 m² 1.750 m²
Zona de estudio EA5 Terreno 1.700 m²
Plazo máximo 42 días Plazo propuesto 39 días
Adjuntos de ingeniería y oferta / ARQ, EST, SAN, EETT, PRE.
"""
PRESUPUESTO = HEAD.format(code="PRE-01", title="Presupuesto del cambio", kind="Valores netos en UF") + """\
Ítem Partida Un. Cant. P. unitario Parcial UF
01 Instalación y protección de áreas gl 1 510,06 510,06
06 Redes sanitarias pto 29 23,45 680,05
03 Obra gruesa y refuerzos m² 1.350 5,10 6.885,00
"""
GANTT = HEAD.format(code="PRO-01", title="Carta Gantt del cambio", kind="Programa propuesto") + """\
DURACIÓN
39 días
01 Revisión de antecedentes — 25.01.2027 29.01.2027 5
"""


def page(text: str, name: str = "lamina.pdf") -> dict:
    return {"datos": {"texto": text}, "campos_faltantes": [],
            "trazabilidad": {"fuente": name, "ubicacion": "pág. 1", "revision": "rev_A", "fecha": "2026-12-19"}}


class LayoutTest(TestCase):
    def test_project_sheet_reads_base_row_zone_land_and_declared_specialties(self):
        fields, where, items, sheet_date = read_layout(FICHA, "pág. 1")
        self.assertEqual(fields["name"], "Edificio Prueba")
        self.assertEqual(fields["location.comuna"], "Ñuñoa")
        self.assertEqual(fields["typology"], "residencial")
        # La ficha base es la fila Base, no la propuesta.
        self.assertEqual((fields["pisos"], fields["altura_m"], fields["superficie_planta_m2"], fields["superficie_total_m2"]),
                         (4, 12, 350, 1400))
        self.assertEqual((fields["location.zona_prc"], fields["terreno_m2"], fields["plazo_dias"]), ("EA5", 1700, 39))
        self.assertEqual(fields["especialidades"], ["arquitectura", "estructura", "sanitario"])
        self.assertEqual(fields["documentos_presentes"], ["ficha_proyecto"])
        self.assertEqual(where["pisos"], "pág. 1 · fila Base")
        self.assertEqual((items, sheet_date), ([], "2026-12-10"))

    def test_budget_rows_become_items_with_their_locator(self):
        sheet, _ = records_to_sheet([page(PRESUPUESTO, "PRE-01.pdf")], {"location": {}, "data_origin": "sintetico"},
                                    "PRE-01.pdf", "sintetico")
        self.assertEqual([(item["code"], item["unit"], item["qty"], item["unit_cost_uf"]) for item in sheet["budget_items"]],
                         [("01", "gl", 1, 510.06), ("06", "pto", 29, 23.45), ("03", "m²", 1350, 5.1)])
        self.assertEqual(sheet["field_evidence"]["budget_items.1.qty"][0]["locator"], "pág. 1 · partida 06")
        self.assertEqual(sheet["field_evidence"]["budget_items.1.qty"][0]["date"], "2026-12-10")
        self.assertEqual(sheet["documentos_presentes"], ["presupuesto"])

    def test_gantt_gives_the_duration_and_is_not_taken_as_specifications(self):
        sheet, _ = records_to_sheet([page(GANTT)], {"location": {}, "data_origin": "sintetico"}, "PRO-01.pdf", "sintetico")
        self.assertEqual(sheet["plazo_dias"], 39)
        self.assertEqual(sheet["documentos_presentes"], ["carta_gantt"])
        self.assertEqual(sheet["budget_items"], [])

    def test_text_without_the_sheet_header_is_ignored(self):
        self.assertEqual(read_layout("Base 4 12 350 1.400\nTerreno 900 m²", "pág. 1"), ({}, {}, [], None))
        with self.assertRaises(ValueError):
            records_to_sheet([page("Un texto cualquiera sin datos")], {"location": {}, "data_origin": "sintetico"},
                             "nota.pdf", "sintetico")
