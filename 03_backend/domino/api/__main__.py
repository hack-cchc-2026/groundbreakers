"""Inicia la API de demo con las variables del `.env` de la raíz.

    PYTHONPATH=03_backend python -m domino.api

Las variables definidas en la línea de comandos ganan sobre el archivo, así que
`DEMO_REPLAY=1 make api` corre con respuestas grabadas aunque `.env` diga otra cosa.
"""

import os

import uvicorn

from ..runtime.env import load_dotenv


def main() -> None:
    load_dotenv()
    uvicorn.run("domino.api.main:app", host=os.getenv("API_HOST", "127.0.0.1"),
                port=int(os.getenv("API_PORT", "8000")))


if __name__ == "__main__":
    main()
