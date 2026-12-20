import unittest
from pathlib import Path
from unittest.mock import patch

from fastapi.testclient import TestClient

from domino.api.main import app


class InitialReviewTest(unittest.TestCase):
    def test_initial_proposals_follow_rdi_and_preserve_source(self):
        fixtures = Path(__file__).resolve().parents[2] / "04_frontend" / "src" / "test-fixtures"
        rdi = next(fixtures.rglob("NU-A02_RDI-01_Solicitud.pdf"))
        with TestClient(app) as client, patch.dict("os.environ", {"MAIL_FEEDBACK": "0"}):
            dossier = client.post("/api/ingest/preview", files={"files": (rdi.name, rdi.read_bytes(), "application/pdf")})
            self.assertEqual(dossier.status_code, 200, dossier.text)
            change = dossier.json()["cambio"]
            response = client.post("/api/agent/project-review", json={
                "nombre": "Los Avellanos", "ubicacion": "Ñuñoa", "modelo": "obra",
                "alcance_documentado": change["solicitud"], "aviso": change["aviso"],
                "revision_solicitada": change["revision_solicitada"], "meta_superficie": change["meta_m2"],
            })
        self.assertEqual(response.status_code, 200, response.text)
        review = response.json()
        self.assertEqual(review["constraints"][0]["value"], 240)
        self.assertEqual(review["cases"][0]["evidence"]["archivo"], rdi.name)
        self.assertIn("tableros", review["cases"][1]["description"])
        self.assertIn("medidores", review["options"][0]["detail"])

    def test_typology_produces_distinct_proposals_without_inventing_cases(self):
        with TestClient(app) as client:
            base = {"nombre": "Obra nueva", "ubicacion": "Buin"}
            bridge = client.post("/api/agent/project-review", json={**base, "modelo": "puente"}).json()
            clinic = client.post("/api/agent/project-review", json={**base, "modelo": "clinica"}).json()
        self.assertEqual(bridge["cases"], [])
        self.assertEqual(clinic["cases"], [])
        self.assertIn("tablero", bridge["options"][0]["detail"])
        self.assertIn("pacientes", clinic["options"][0]["detail"])
        self.assertEqual(bridge["constraints"], [])
