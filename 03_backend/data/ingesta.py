import csv
import io
import json
import re
from pathlib import Path

BASE_DIR = Path(__file__).resolve().parent.parent


def _convertir_valor(valor):
    if valor is None:
        return ""
    if not isinstance(valor, str):
        return valor
    texto = valor.strip()
    if re.fullmatch(r"-?\d+", texto):
        return int(texto)
    if re.fullmatch(r"-?\d+\.\d+", texto):
        return float(texto)
    if re.fullmatch(r"-?\d+,\d+", texto):
        return float(texto.replace(",", "."))
    return texto


def _construir_registro(
    fila: dict,
    fuente: str,
    ubicacion: str,
    revision: str,
    fecha_defecto: str,
) -> dict:
    fila_norm = {k: _convertir_valor(v) for k, v in fila.items()}
    campos_faltantes = [
        k for k, v in fila_norm.items() if v is None or str(v).strip() == ""
    ]
    return {
        "datos": fila_norm,
        "estado_dato": "PENDIENTE" if campos_faltantes else "CONFIRMADO",
        "campos_faltantes": campos_faltantes,
        "unidad": fila_norm.get("unidad") or None,
        "historial_correcciones": [],
        "trazabilidad": {
            "fuente": fuente,
            "ubicacion": ubicacion,
            "fecha": str(fila_norm.get("fecha") or fecha_defecto),
            "revision": revision,
        },
    }


def corregir_registro(
    registro: dict,
    campo: str,
    nuevo_valor,
    responsable: str,
    motivo: str,
    fecha_correccion: str = "2026-12-19",
) -> dict:
    """Devuelve una copia corregida conservando el valor original y el motivo."""
    copia = json.loads(json.dumps(registro))
    valor_anterior = copia["datos"].get(campo)
    copia["datos"][campo] = _convertir_valor(nuevo_valor)
    copia.setdefault("historial_correcciones", []).append(
        {
            "campo": campo,
            "valor_anterior": valor_anterior,
            "valor_nuevo": copia["datos"][campo],
            "responsable": responsable,
            "motivo": motivo,
            "fecha": fecha_correccion,
        }
    )
    faltantes = [
        k for k, v in copia["datos"].items() if v is None or str(v).strip() == ""
    ]
    copia["campos_faltantes"] = faltantes
    copia["estado_dato"] = "PENDIENTE" if faltantes else "CONFIRMADO"
    return copia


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
        from openpyxl.utils import get_column_letter
    except ImportError as exc:
        raise ImportError(
            "Para leer .xlsx y .xlsm instala openpyxl: pip install openpyxl"
        ) from exc

    wb = load_workbook(ruta_xlsx, data_only=True, read_only=True, keep_vba=False)
    registros = []
    try:
        for ws in wb.worksheets:
            rows = ws.values
            headers = [
                str(value).strip() if value is not None else f"col_{i}"
                for i, value in enumerate(next(rows, ()), start=1)
            ]
            for row_idx, row in enumerate(rows, start=2):
                if all(value is None or str(value).strip() == "" for value in row):
                    continue
                fila = dict(zip(headers, row))
                registro = _construir_registro(
                    fila=fila,
                    fuente=ruta_xlsx.name,
                    ubicacion=f"{ws.title}!A{row_idx}",
                    revision=revision,
                    fecha_defecto=fecha_defecto,
                )
                registro["trazabilidad"]["ubicaciones_campos"] = {
                    campo: f"{ws.title}!{get_column_letter(col)}{row_idx}"
                    for col, campo in enumerate(headers[:len(row)], start=1)
                }
                registros.append(registro)
    finally:
        wb.close()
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
    elif ext in (".xlsx", ".xlsm"):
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
                "historial_correcciones": [],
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
