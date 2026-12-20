"""Conexión a Neon. La URL sale de `DATABASE_URL` (`.env` o el entorno) y nunca se imprime."""

from contextlib import contextmanager
import os
from pathlib import Path

from ..runtime.env import load_dotenv

SCHEMA = Path(__file__).with_name("schema.sql")


class Unavailable(RuntimeError):
    """La base de conocimiento no está configurada o no responde."""


def url(*, direct: bool = False) -> str:
    load_dotenv()
    value = os.environ.get("DATABASE_URL_UNPOOLED" if direct else "DATABASE_URL", "").strip()
    if not value and direct:
        value = os.environ.get("DATABASE_URL", "").strip()
    if not value:
        raise Unavailable("Falta DATABASE_URL: la base de conocimiento no está configurada.")
    return value


@contextmanager
def connect(*, direct: bool = False):
    """Conexión con filas como dict. Al salir confirma la transacción, o la deshace si hubo error."""
    try:
        import psycopg
        from psycopg.rows import dict_row
    except ImportError as error:  # pragma: no cover - depende del entorno
        raise Unavailable("Falta el paquete psycopg (pip install -r 03_backend/requirements.txt).") from error
    try:
        connection = psycopg.connect(url(direct=direct), row_factory=dict_row, connect_timeout=10)
    except psycopg.OperationalError as error:
        raise Unavailable("La base de conocimiento no responde.") from error
    with connection:
        yield connection


def apply_schema(connection) -> None:
    connection.execute(SCHEMA.read_text(encoding="utf-8"))
