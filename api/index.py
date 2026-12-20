"""Función de Vercel: lectura de archivos y correos de feedback de GroundZero.

Expone la lectura de expedientes, la revisión inicial, el feedback de casos y el informe consolidado, que no
guardan estado. El resto de la
API (agentes, workspace, evaluaciones) mantiene estado en memoria y sigue corriendo en local.
El correo sale dentro de la petición (MAIL_FEEDBACK_SYNC=1) porque la función se congela al responder.
Variables en Vercel: ver 03_backend/domino/notify/AGENTE_CORREO.md, sección «En Vercel».
"""

import os
from pathlib import Path
import sys

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "03_backend"))

for key, value in {
    "MAIL_FEEDBACK_SYNC": "1",
    "MAIL_OUTBOX_DIR": "/tmp/groundzero-correo",  # registro de envíos; el resto del disco es de solo lectura
    "DEMO_REPLAY": "1",
    "MAIL_AUTO": "0",
    "KB_SOURCE": "off",
}.items():
    os.environ.setdefault(key, value)

from fastapi import FastAPI  # noqa: E402

from domino.api import main  # noqa: E402
from domino.api.audits import router as audits_router  # noqa: E402
from domino.api.expediente_api import router as expediente_router  # noqa: E402

# Una app aparte para las operaciones que no guardan estado de la demo.
app = FastAPI(title="GroundZero · archivos y feedback", openapi_url=None, docs_url=None, redoc_url=None)
app.post("/api/ingest/preview")(main.preview_ingest)
app.post("/api/agent/project-review")(main.project_review)
app.post("/api/notify/caso", status_code=202)(main.case_feedback)
app.post("/api/notify/informe", status_code=202)(main.consolidated_report)
app.include_router(audits_router)
app.include_router(expediente_router)
for error, handler in main.app.exception_handlers.items():
    app.add_exception_handler(error, handler)
