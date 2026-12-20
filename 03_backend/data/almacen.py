import json
import sqlite3
from datetime import datetime, timezone
from pathlib import Path

DEFAULT_DB_PATH = Path(__file__).resolve().parent / "groundbreakers.db"


class AlmacenProyecto:
    def __init__(self, db_path: str | Path = DEFAULT_DB_PATH):
        self.db_path = str(db_path)
        self.conn = sqlite3.connect(self.db_path)
        self.conn.row_factory = sqlite3.Row
        self._crear_tablas()

    def _crear_tablas(self) -> None:
        self.conn.executescript(
            """
            CREATE TABLE IF NOT EXISTS versiones (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                project_id TEXT NOT NULL,
                version_id TEXT NOT NULL,
                descripcion TEXT NOT NULL,
                es_aprobada INTEGER NOT NULL DEFAULT 0,
                responsable TEXT,
                snapshot_json TEXT NOT NULL,
                creado_en TEXT NOT NULL,
                UNIQUE(project_id, version_id)
            );
            CREATE TABLE IF NOT EXISTS documentos_index (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                project_id TEXT NOT NULL,
                fuente TEXT NOT NULL,
                ubicacion TEXT NOT NULL,
                revision TEXT NOT NULL,
                fecha TEXT NOT NULL,
                estado_dato TEXT NOT NULL,
                contenido_json TEXT NOT NULL,
                texto_busqueda TEXT NOT NULL
            );
            """
        )
        self.conn.commit()

    def guardar_version(
        self,
        project_id: str,
        version_id: str,
        snapshot: dict,
        descripcion: str = "",
        es_aprobada: bool = False,
        responsable: str | None = None,
    ) -> dict:
        ahora = datetime.now(timezone.utc).isoformat()
        self.conn.execute(
            """
            INSERT INTO versiones
            (project_id, version_id, descripcion, es_aprobada, responsable, snapshot_json, creado_en)
            VALUES (?, ?, ?, ?, ?, ?, ?)
            """,
            (
                project_id,
                version_id,
                descripcion,
                1 if es_aprobada else 0,
                responsable,
                json.dumps(snapshot, ensure_ascii=False),
                ahora,
            ),
        )
        self.conn.commit()
        return {"project_id": project_id, "version_id": version_id, "es_aprobada": es_aprobada}

    def aprobar_version(self, project_id: str, version_id: str, responsable: str) -> None:
        self.conn.execute(
            "UPDATE versiones SET es_aprobada = 0 WHERE project_id = ?", (project_id,)
        )
        cur = self.conn.execute(
            """
            UPDATE versiones SET es_aprobada = 1, responsable = ?
            WHERE project_id = ? AND version_id = ?
            """,
            (responsable, project_id, version_id),
        )
        if cur.rowcount == 0:
            raise ValueError(f"Versión no encontrada: {project_id} / {version_id}")
        self.conn.commit()

    def obtener_ultima_aprobada(self, project_id: str) -> dict | None:
        row = self.conn.execute(
            """
            SELECT version_id, descripcion, responsable, snapshot_json, creado_en
            FROM versiones
            WHERE project_id = ? AND es_aprobada = 1
            ORDER BY id DESC LIMIT 1
            """,
            (project_id,),
        ).fetchone()
        if not row:
            return None
        return {
            "version_id": row["version_id"],
            "descripcion": row["descripcion"],
            "responsable": row["responsable"],
            "creado_en": row["creado_en"],
            "snapshot": json.loads(row["snapshot_json"]),
        }

    def listar_versiones(self, project_id: str) -> list[dict]:
        rows = self.conn.execute(
            """
            SELECT version_id, descripcion, es_aprobada, responsable, creado_en
            FROM versiones WHERE project_id = ? ORDER BY id ASC
            """,
            (project_id,),
        ).fetchall()
        return [
            {
                "version_id": r["version_id"],
                "descripcion": r["descripcion"],
                "es_aprobada": bool(r["es_aprobada"]),
                "responsable": r["responsable"],
                "creado_en": r["creado_en"],
            }
            for r in rows
        ]

    def indexar_registros(self, project_id: str, registros: list[dict]) -> int:
        filas = []
        for reg in registros:
            trz = reg["trazabilidad"]
            texto = " ".join(str(v) for v in reg["datos"].values() if v is not None).lower()
            filas.append(
                (
                    project_id,
                    trz["fuente"],
                    trz["ubicacion"],
                    trz["revision"],
                    trz["fecha"],
                    reg["estado_dato"],
                    json.dumps(reg, ensure_ascii=False),
                    texto,
                )
            )
        self.conn.executemany(
            """
            INSERT INTO documentos_index
            (project_id, fuente, ubicacion, revision, fecha, estado_dato, contenido_json, texto_busqueda)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?)
            """,
            filas,
        )
        self.conn.commit()
        return len(filas)

    def buscar_documentos(self, project_id: str, consulta: str) -> list[dict]:
        patron = f"%{consulta.strip().lower()}%"
        rows = self.conn.execute(
            """
            SELECT contenido_json FROM documentos_index
            WHERE project_id = ? AND texto_busqueda LIKE ?
            ORDER BY id ASC
            """,
            (project_id, patron),
        ).fetchall()
        return [json.loads(r["contenido_json"]) for r in rows]

    def close(self) -> None:
        self.conn.close()