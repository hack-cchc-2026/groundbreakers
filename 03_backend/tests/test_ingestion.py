from io import BytesIO
import os
from pathlib import Path
import sys
from unittest import TestCase
from unittest.mock import patch
from zipfile import ZipFile

from fastapi.testclient import TestClient
from openpyxl import Workbook
from pypdf import PdfWriter
from pypdf.generic import DecodedStreamObject, DictionaryObject, NameObject

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from domino.api.main import app


def excel() -> bytes:
    book = Workbook()
    sheet = book.active
    sheet.title = "Ficha"
    sheet.append(["nombre", "pisos", "altura_m", "estacionamientos", "superficie_planta_m2", "fecha"])
    sheet.append(["Edificio de ensayo", 6, None, 0, 410, "2026-12-18"])
    costs = book.create_sheet("Presupuesto")
    costs.append(["código", "partida", "unidad", "cantidad", "precio_unitario_uf"])
    for index in range(12):
        costs.append([f"P-{index + 1}", f"Partida {index + 1}", "m3", index + 1, 2.5])
    output = BytesIO()
    book.save(output)
    return output.getvalue()


def pdf(*pages: list[str]) -> bytes:
    writer = PdfWriter()
    for lines in pages:
        page = writer.add_blank_page(width=300, height=300)
        font = DictionaryObject({NameObject("/Type"): NameObject("/Font"),
                                 NameObject("/Subtype"): NameObject("/Type1"),
                                 NameObject("/BaseFont"): NameObject("/Helvetica")})
        page[NameObject("/Resources")] = DictionaryObject({
            NameObject("/Font"): DictionaryObject({NameObject("/F1"): font}),
        })
        stream = DecodedStreamObject()
        commands = " T* ".join(f"({line}) Tj" for line in lines)
        stream.set_data(f"BT /F1 12 Tf 16 TL 24 260 Td {commands} ET".encode("ascii"))
        page.replace_contents(stream)
    output = BytesIO()
    writer.write(output)
    return output.getvalue()


class IngestionTest(TestCase):
    project = "/api/projects/PRJ-PROV-001"

    def setUp(self):
        self.enterContext(patch.dict(os.environ, {"DEMO_REPLAY": "1", "INGEST_FALLBACK": "0", "MAIL_AUTO": "0"}))
        self.http = self.enterContext(TestClient(app))
        self.http.post("/api/demo/reset").raise_for_status()

    def upload(self, filename, content, **form):
        return self.http.post(f"{self.project}/documents/upload", files={"file": (filename, content)}, data=form)

    def get_sheet(self, **params):
        return self.http.get(f"{self.project}/sheet", params=params).raise_for_status().json()

    def evaluate(self):
        result = self.http.post(f"{self.project}/evaluations", json={"version": 1}).raise_for_status().json()
        evaluation_id = result["evaluation_id"]
        self.http.get(f"/api/evaluations/{evaluation_id}/stream").raise_for_status()
        evaluation = self.http.get(f"/api/evaluations/{evaluation_id}").raise_for_status().json()
        trace = self.http.get(f"/api/agent-runs/{evaluation_id}-regulatory").raise_for_status().json()
        return evaluation, trace

    def test_match_uses_the_corrected_sheet_and_preserves_previous_rankings(self):
        sheet = self.upload("expediente.pdf", pdf(["Pisos: 4", "Superficie total: 1600"])).raise_for_status().json()
        path = f"{self.project}/matches"
        before = self.http.get(path).raise_for_status().json()
        self.assertEqual([item["historical_project_id"] for item in before], ["H02", "H01", "H04"])

        revised = self.http.post(f"{self.project}/sheet/corrections", json={
            "campo": "superficie_total_m2", "nuevo_valor": 1260, "responsable": "Oficina técnica",
            "motivo": "Cuadro de superficies verificado", "version_id": sheet["version_id"],
        }).raise_for_status().json()
        after = self.http.get(path).raise_for_status().json()
        self.assertEqual(after[0]["historical_project_id"], "H09")
        self.assertEqual(after[0]["score"], 1.0)
        self.assertEqual(self.http.get(path, params={"version_id": sheet["version_id"]}).json(), before)
        self.assertEqual(self.http.get(path, params={"version_id": "desconocida"}).status_code, 404)

        evaluation, _ = self.evaluate()
        trace = self.http.get(f"/api/agent-runs/{evaluation['id']}-match").raise_for_status().json()
        output = trace["output"]["detail"]
        self.assertEqual(trace["input"]["version_id"], revised["version_id"])
        self.assertEqual(evaluation["matches"], after)
        self.assertEqual([item["historical_project_id"] for item in output["excluded"]], ["X01"])
        self.assertEqual(output["history_summary"]["sanitary_adjustment_count"], 7)
        self.assertEqual(output["history_summary"]["mean_adjustment_uf"], 850)

    def test_match_without_same_typology_leaves_history_unknown(self):
        self.upload("expediente.pdf", pdf(["Tipologia: equipamiento"])).raise_for_status()
        self.assertEqual(self.http.get(f"{self.project}/matches").json(), [])
        evaluation, _ = self.evaluate()
        output = self.http.get(f"/api/agent-runs/{evaluation['id']}-match").raise_for_status().json()["output"]["detail"]
        self.assertEqual(evaluation["matches"], [])
        self.assertEqual(output["matches"], [])
        self.assertEqual(output["findings"], [])
        self.assertIsNone(output["history_summary"])

    def test_excel_sets_version_one_with_exact_cells_and_twelve_budget_items(self):
        content = excel()
        upload = self.upload("expediente.xlsx", content, revision="rev_X", fecha="2026-12-19", data_origin="simulado")
        result = upload.raise_for_status().json()
        self.assertFalse(result.pop("fallback"))
        self.assertEqual(self.get_sheet(), result)
        self.assertEqual(result["version"], 1)
        self.assertRegex(result["version_id"], r"^rev_[A-Z]+$")
        sheet = result["sheet"]
        self.assertEqual(sheet["name"], "Edificio de ensayo")
        self.assertEqual(sheet["pisos"], 6)
        self.assertEqual(sheet["estacionamientos"], 0)
        self.assertIn("altura_m", result["campos_faltantes"])
        self.assertNotIn("estacionamientos", result["campos_faltantes"])
        self.assertIsNone(sheet["altura_m"])
        evidence = sheet["field_evidence"]
        self.assertEqual(evidence["pisos"], [{
            "source_type": "document", "ref": "expediente.xlsx@rev_X", "locator": "Ficha!B2",
            "data_origin": "simulado", "date": "2026-12-18",
        }])
        self.assertEqual(evidence["altura_m"][0]["locator"], "Ficha!C2")
        self.assertEqual(evidence["budget_items.11.qty"][0]["locator"], "Presupuesto!D13")
        self.assertEqual(len(sheet["budget_items"]), 12)
        self.assertEqual(sheet["budget_items"][-1]["unit_cost_uf"], 2.5)
        retry = self.upload("expediente.xlsx", content, revision="rev_X", fecha="2026-12-19", data_origin="simulado")
        self.assertEqual(retry.json()["version_id"], result["version_id"])

        evaluation, trace = self.evaluate()
        self.assertEqual(evaluation["version_id"], result["version_id"])
        self.assertEqual(trace["input"]["sheet"], sheet)
        self.assertIn("altura_m", trace["output"]["findings"][0]["needs"])
        self.assertIn("Excede", trace["output"]["findings"][0]["title"])
        self.assertEqual(self.http.get(self.project).json()["approved_version_id"], "rev_A")

    def test_pdf_page_locations_corrections_and_previous_versions(self):
        eett = pdf(["Nombre: Torre de ensayo", "Pisos: 4"], [
            "Altura: 12 m", "Superficie de planta: 400 m2", "Superficie total: 1600 m2", "Unidades:",
        ])
        first = self.upload("eett.pdf", eett, revision="02", fecha="2026-12-17").raise_for_status().json()
        expected = {"name": "Torre de ensayo", "pisos": 4, "altura_m": 12,
                    "superficie_planta_m2": 400, "superficie_total_m2": 1600}
        self.assertEqual({field: first["sheet"][field] for field in expected}, expected)
        sources = first["sheet"]["field_evidence"]
        self.assertEqual(sources["pisos"][0]["locator"], "pág. 1")
        self.assertEqual(sources["altura_m"][0]["locator"], "pág. 2")
        self.assertEqual(sources["altura_m"][0]["ref"], "eett.pdf@02")
        self.assertIn("unidades", first["campos_faltantes"])
        self.assertEqual(sources["unidades"][0]["locator"], "pág. 2")

        path = f"{self.project}/sheet/corrections"
        correction = {"campo": "altura_m", "nuevo_valor": "13,5 m", "version_id": first["version_id"],
                      "responsable": "Oficina técnica", "motivo": "Cota revisada"}
        updated = self.http.post(path, json=correction)
        self.assertEqual(updated.status_code, 201, updated.text)
        current = updated.json()
        self.assertNotEqual(current["version_id"], first["version_id"])
        self.assertEqual(current["version"], 1)
        self.assertEqual(current["sheet"]["altura_m"], 13.5)
        self.assertEqual(current["sheet"]["field_evidence"]["altura_m"][-1], sources["altura_m"][0])
        entry = current["historial_correcciones"][0]
        self.assertEqual((entry["valor_anterior"], entry["valor_nuevo"]), (12, 13.5))
        self.assertEqual((entry["responsable"], entry["motivo"]), ("Oficina técnica", "Cota revisada"))
        self.assertEqual(entry["version_anterior_id"], first["version_id"])
        self.assertTrue(entry["fecha"])
        self.assertEqual(self.http.post(path, json=correction).status_code, 409)
        self.assertEqual(self.get_sheet(version_id=first["version_id"])["sheet"]["altura_m"], 12)

        correction.update(campo="unidades", nuevo_valor=0, version_id=current["version_id"])
        current = self.http.post(path, json=correction).raise_for_status().json()
        self.assertNotIn("unidades", current["campos_faltantes"])
        self.assertEqual(current["historial_correcciones"][1]["valor_nuevo"], 0)
        correction.update(nuevo_valor=-1, version_id=current["version_id"])
        self.assertEqual(self.http.post(path, json=correction).status_code, 422)
        self.assertEqual(self.get_sheet(), current)
        _, trace = self.evaluate()
        self.assertEqual(trace["input"]["sheet"]["altura_m"], 13.5)

    def test_failed_upload_reactivates_mock_and_preserves_the_previous_sheet(self):
        fallback = self.get_sheet()
        active = self.upload("expediente.xlsx", excel()).raise_for_status().json()
        for filename, content in (("roto.xlsx", b"corrupto"), ("roto.pdf", pdf(["Texto sin campos"])),
                                  ("no-admitido.txt", b"texto")):
            with self.subTest(filename=filename):
                result = self.upload(filename, content).raise_for_status().json()
                self.assertTrue(result["fallback"])
                self.assertTrue(result["aviso"])
                self.assertEqual(self.get_sheet(), fallback)
        self.assertEqual(self.get_sheet(version_id=active["version_id"])["sheet"]["pisos"], 6)
        _, trace = self.evaluate()
        self.assertEqual(trace["input"]["sheet"], fallback["sheet"])
        with patch.dict(os.environ, {"INGEST_FALLBACK": "1"}):
            self.assertTrue(self.upload("expediente.xlsx", excel()).raise_for_status().json()["fallback"])
        self.http.post("/api/demo/reset").raise_for_status()
        self.assertEqual(self.http.get(f"{self.project}/sheet", params={"version_id": active["version_id"]}).status_code, 404)


class PreviewTest(TestCase):
    """Proyecto nuevo: la API propone la ficha desde los archivos y no toca la ficha de la demo."""

    def setUp(self):
        self.enterContext(patch.dict(os.environ, {"DEMO_REPLAY": "1", "INGEST_FALLBACK": "0", "MAIL_AUTO": "0"}))
        self.http = self.enterContext(TestClient(app))
        self.http.post("/api/demo/reset").raise_for_status()

    def preview(self, *files):
        return self.http.post("/api/ingest/preview", files=[("files", item) for item in files])

    def test_macro_enabled_workbook_keeps_budget_evidence(self):
        book = Workbook()
        sheet = book.active
        sheet.title = "Ficha"
        sheet.append(["campo", "valor"])
        sheet.append(["presupuesto_total_uf", 104000])
        xlsx = BytesIO()
        book.save(xlsx)
        xlsm = BytesIO()
        # Un libro habilitado para macros puede carecer de un proyecto VBA.
        with ZipFile(xlsx) as source, ZipFile(xlsm, "w") as target:
            for entry in source.namelist():
                data = source.read(entry)
                if entry == "[Content_Types].xml":
                    data = data.replace(
                        b"application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml",
                        b"application/vnd.ms-excel.sheet.macroEnabled.main+xml",
                    )
                target.writestr(entry, data)
        with patch("domino.api.main.mail_files") as mail:
            result = self.http.post("/api/ingest/preview",
                                    files={"files": ("presupuesto.XLSM", xlsm.getvalue())},
                                    data={"contexto": "sincronizacion"}).raise_for_status().json()
            mail.assert_not_called()
        self.assertEqual(result["campos"]["presupuesto_total_uf"], {
            "valor": 104000,
            "fuente": {"archivo": "presupuesto.XLSM", "ubicacion": "Ficha!B2"},
        })

    def test_fields_come_with_file_and_cell_and_demo_sheet_is_untouched(self):
        before = self.http.get("/api/projects/PRJ-PROV-001/sheet").raise_for_status().json()["version_id"]
        result = self.preview(
            ("ficha.xlsx", excel()),
            ("eett.pdf", pdf(["estructura: Hormigon armado", "especialidades: arquitectura, calculo"])),
            ("Modelo.ifc", b"ISO-10303-21;"),
        ).raise_for_status().json()
        fields = result["campos"]
        self.assertEqual(fields["name"], {"valor": "Edificio de ensayo", "fuente": {"archivo": "ficha.xlsx", "ubicacion": "Ficha!A2"}})
        self.assertEqual(fields["pisos"]["valor"], 6)
        self.assertEqual(fields["estructura"]["fuente"]["archivo"], "eett.pdf")
        self.assertEqual(fields["especialidades"]["valor"], ["arquitectura", "calculo"])
        self.assertNotIn("altura_m", fields)  # celda vacía: no se inventa
        self.assertNotIn("location.comuna", fields)  # no viene de la ficha de la demo
        self.assertEqual(result["partidas_presupuesto"], 12)
        self.assertEqual([item["estado"] for item in result["archivos"]], ["leido", "leido", "sin_lectura"])
        after = self.http.get("/api/projects/PRJ-PROV-001/sheet").raise_for_status().json()["version_id"]
        self.assertEqual(before, after)

    def test_unreadable_file_is_reported_without_fields(self):
        result = self.preview(("vacio.pdf", pdf(["Sin campos reconocibles"]))).raise_for_status().json()
        self.assertEqual(result["campos"], {})
        self.assertEqual(result["archivos"][0]["estado"], "sin_datos")

    def test_too_many_files_are_rejected(self):
        self.assertEqual(self.preview(*[(f"f{index}.pdf", b"x") for index in range(13)]).status_code, 422)
