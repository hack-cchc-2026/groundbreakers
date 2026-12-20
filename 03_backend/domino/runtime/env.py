"""Carga del `.env` de la raíz del repositorio, compartida por la API, el agente y el servidor de correo."""

import os
from pathlib import Path

ROOT = Path(__file__).resolve().parents[3]


def load_dotenv(path: Path = ROOT / ".env") -> None:
    """Carga `CLAVE=valor` sin pisar variables ya definidas. Nunca imprime valores.

    Una variable pasada en la línea de comandos (por ejemplo `DEMO_REPLAY=1 make api`) gana
    sobre el archivo. Las comillas simples o dobles alrededor del valor se quitan.
    """
    if not path.exists():
        return
    for line in path.read_text(encoding="utf-8").splitlines():
        key, sep, value = line.strip().partition("=")
        if sep and key and not key.startswith("#"):
            os.environ.setdefault(key.strip(), value.strip().strip("'\""))
