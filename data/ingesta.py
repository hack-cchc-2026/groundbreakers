import csv
import io
import json
from pathlib import Path

BASE_DIR = Path(__file__).resolve().parent.parent


def _construir_registro(
    fila: dict,
    fuente: str,
    ubicacion: str,
    revision: str,
    fecha_defecto: str,
) -> dict:
    campos_faltantes = [
        k for k, v in fila.items() if v is None or str(v).strip() == ""
    ]
    return {
        "datos": fila,
        "estado_dato": "PENDIENTE" if campos_faltantes else "CONFIRMADO",
        "campos_faltantes": campos_faltantes,
        "unidad": fila.get("unidad") or None,
        "trazabilidad": {
            "fuente": fuente,
            "ubicacion": ubicacion,
            "fecha": fila.get("fecha") or fecha_defecto,
            "revision": revision,
        },
    }


def ingestar_csv(
    ruta_csv: Path,
    revision: str = "rev_A",
    fecha_defecto: str = "2026-12-19",
) -> list[dict]:
    registros = []
    with open(ruta_csv, "r", encoding="utf-8-sig") as f:
        reader = csv.DictReader(f)
        for num_fila, fila in enumerate(reader, start=2):
            registros.append(
                _construir_registro(
                    fila=fila,
                    fuente=ruta_csv.name,
                    ubicacion=f"fila {num_fila}",
                    revision=revision,
                    fecha_defecto=fecha_defecto,
                )
            )
    return registros


def ingestar_csv_texto(
    contenido: str,
    nombre_fuente: str = "entrada_simulada.csv",
    revision: str = "rev_A",
    fecha_defecto: str = "2026-12-19",
) -> list[dict]:
    registros = []
    reader = csv.DictReader(io.StringIO(contenido.strip()))
    for num_fila, fila in enumerate(reader, start=2):
        registros.append(
            _construir_registro(
                fila=fila,
                fuente=nombre_fuente,
                ubicacion=f"fila {num_fila}",
                revision=revision,
                fecha_defecto=fecha_defecto,
            )
        )
    return registros


def ingestar_xlsx(
    ruta_xlsx: Path,
    revision: str = "rev_A",
    fecha_defecto: str = "2026-12-19",
) -> list[dict]:
    try:
        from openpyxl import load_workbook
    except ImportError as exc:
        raise ImportError(
            "Para leer .xlsx instala openpyxl: pip install openpyxl"
        ) from exc

    wb = load_workbook(ruta_xlsx, data_only=True)
    registros = []
    for ws in wb.worksheets:
        headers = [
            str(c.value).strip() if c.value is not None else f"col_{i}"
            for i, c in enumerate(ws[1], start=1)
        ]
        for row_idx, row in enumerate(ws.iter_rows(min_row=2), start=2):
            if all(c.value is None or str(c.value).strip() == "" for c in row):
                continue
            fila = {
                headers[i]: ("" if cell.value is None else str(cell.value).strip())
                for i, cell in enumerate(row)
                if i < len(headers)
            }
            registros.append(
                _construir_registro(
                    fila=fila,
                    fuente=ruta_xlsx.name,
                    ubicacion=f"{ws.title}!A{row_idx}",
                    revision=revision,
                    fecha_defecto=fecha_defecto,
                )
            )
    return registros


def ingestar_pdf(
    ruta_pdf: Path,
    revision: str = "rev_A",
    fecha_defecto: str = "2026-12-19",
) -> list[dict]:
    try:
        from pypdf import PdfReader
    except ImportError as exc:
        raise ImportError(
            "Para leer .pdf instala pypdf: pip install pypdf"
        ) from exc

    reader = PdfReader(str(ruta_pdf))
    registros = []
    for num_pag, page in enumerate(reader.pages, start=1):
        texto = (page.extract_text() or "").strip()
        registros.append(
            _construir_registro(
                fila={"texto": texto},
                fuente=ruta_pdf.name,
                ubicacion=f"pág. {num_pag}",
                revision=revision,
                fecha_defecto=fecha_defecto,
            )
        )
    return registros


def ingestar_archivo(
    ruta: Path,
    revision: str = "rev_A",
    fecha_defecto: str = "2026-12-19",
) -> dict:
    ext = ruta.suffix.lower()
    if ext == ".csv":
        items = ingestar_csv(ruta, revision=revision, fecha_defecto=fecha_defecto)
    elif ext == ".xlsx":
        items = ingestar_xlsx(ruta, revision=revision, fecha_defecto=fecha_defecto)
    elif ext == ".pdf":
        items = ingestar_pdf(ruta, revision=revision, fecha_defecto=fecha_defecto)
    elif ext == ".json":
        with open(ruta, "r", encoding="utf-8") as f:
            data = json.load(f)
        items = [
            {
                "datos": data,
                "estado_dato": "CONFIRMADO",
                "campos_faltantes": [],
                "unidad": None,
                "trazabilidad": {
                    "fuente": ruta.name,
                    "ubicacion": "raíz",
                    "fecha": fecha_defecto,
                    "revision": revision,
                },
            }
        ]
    else:
        raise ValueError(f"Formato no soportado: {ext}")

    pendientes = sum(1 for item in items if item["estado_dato"] == "PENDIENTE")
    return {
        "archivo": ruta.name,
        "total_registros": len(items),
        "registros_pendientes": pendientes,
        "registros": items,
    }


if __name__ == "__main__":
    csv_demo = """id,obra,partida,valor,unidad,fecha,observacion
OBRA-01,Edificio Los Leones 2024,Tuberia sanitaria,120,m,2024-06-12,Cruce con tabique
OBRA-02,Condominio Bilbao 2023,Excavacion sanitaria,,m3,2023-11-03,Cota omitida en plano
"""
    resultado = ingestar_csv_texto(csv_demo, nombre_fuente="historial_demo.csv")
    print(json.dumps(resultado, indent=2, ensure_ascii=False))