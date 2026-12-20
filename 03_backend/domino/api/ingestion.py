"""Adapta los registros de ingesta al contrato de la ficha de la demo."""

from copy import deepcopy
from datetime import date
import logging
from math import isfinite
from pathlib import Path
import re
from tempfile import TemporaryDirectory
from unicodedata import combining, normalize

from data.ingesta import corregir_registro, ingestar_archivo

from .layout import dossier_details, layout_records

log = logging.getLogger(__name__)
MAX_UPLOAD_BYTES = 10 * 1024 * 1024
INGEST_EXTENSIONS = {".xlsx", ".xlsm", ".pdf"}

IDENTITY_FIELDS = ("name", "typology", "location.comuna")
TEXT_FIELDS = (*IDENTITY_FIELDS, "location.zona_prc", "location.direccion", "estructura")
LIST_FIELDS = ("materialidad", "especialidades", "documentos_presentes")
INTEGER_FIELDS = ("pisos", "subterraneos", "unidades", "estacionamientos", "plazo_dias")
NUMBER_FIELDS = (
    "terreno_m2", "altura_m", "altura_entrepiso_m", "superficie_planta_m2",
    "superficie_total_m2", "sup_media_unidad_m2", "presupuesto_total_uf", "location.lat", "location.lon",
)
SHEET_FIELDS = (*TEXT_FIELDS, *LIST_FIELDS, *INTEGER_FIELDS, *NUMBER_FIELDS)
BUDGET_FIELDS = ("code", "name", "unit", "qty", "unit_cost_uf")
REQUIRED_BUDGET_FIELDS = BUDGET_FIELDS[:-1]

ALIASES = {
    "nombre": "name", "nombre_del_proyecto": "name", "tipologia": "typology",
    "comuna": "location.comuna", "zona_prc": "location.zona_prc", "direccion": "location.direccion",
    "numero_de_pisos": "pisos", "n_de_pisos": "pisos", "altura": "altura_m", "altura_total": "altura_m",
    "altura_entrepiso": "altura_entrepiso_m", "superficie_terreno": "terreno_m2",
    "superficie_del_terreno": "terreno_m2", "superficie_de_planta": "superficie_planta_m2",
    "superficie_por_piso": "superficie_planta_m2", "superficie_construida": "superficie_total_m2",
    "superficie_total": "superficie_total_m2", "presupuesto_total": "presupuesto_total_uf",
    "plazo": "plazo_dias", "codigo": "code", "partida": "name", "descripcion": "name",
    "unidad": "unit", "cantidad": "qty", "precio_unitario_uf": "unit_cost_uf",
    "costo_unitario_uf": "unit_cost_uf",
}


def label(value) -> str:
    text = normalize("NFKD", str(value).strip().lower())
    return re.sub(r"[^\w.]+", "_", "".join(c for c in text if not combining(c))).strip("_")


def field_name(value) -> str:
    key = label(value)
    canonical = ALIASES.get(key, key)
    if canonical in SHEET_FIELDS or canonical in BUDGET_FIELDS:
        return canonical
    for unit in ("_m2", "_m", "_uf", "_dias"):
        alias = ALIASES.get(key.removesuffix(unit))
        if key.endswith(unit) and alias and alias.endswith(unit):
            return alias
    return canonical


def field_value(field: str, value):
    """Normaliza valores de documento y correcciones con las mismas reglas."""
    if value is None or isinstance(value, str) and value.strip().casefold() in ("", "-", "—", "n/d", "null"):
        return None
    if field in LIST_FIELDS:
        values = re.split(r"[,;]", value) if isinstance(value, str) else value
        if not isinstance(values, list) or any(not isinstance(item, str) for item in values):
            raise ValueError("Se esperaba una lista de textos.")
        return [item.strip() for item in values if item.strip()]
    if field in (*TEXT_FIELDS, "code", "unit"):
        if field == "code" and type(value) in (int, float):
            value = str(value)
        if not isinstance(value, str):
            raise ValueError("Se esperaba un texto.")
        value = value.strip()
        if field == "typology":
            value = label(value)
            if value not in ("residencial", "oficinas", "mixto", "equipamiento"):
                raise ValueError("La tipología debe ser residencial, oficinas, mixto o equipamiento.")
        return value
    if isinstance(value, str):
        unit = next((suffix for suffix in ("m2", "m", "uf", "dias") if field.endswith(f"_{suffix}")), None)
        value = normalize("NFKD", value).lower().replace("di\u0301as", "dias").strip()
        if unit:
            value = re.sub(rf"\s*{unit}$", "", value)
        if "," in value:
            if not re.fullmatch(r"-?(?:\d+|\d{1,3}(?:\.\d{3})+),\d+", value):
                raise ValueError("El número tiene separadores inválidos.")
            value = value.replace(".", "").replace(",", ".")
        value = float(value)
    if type(value) not in (int, float) or not isfinite(value):
        raise ValueError("Se esperaba un número finito.")
    if field not in ("location.lat", "location.lon") and value < 0:
        raise ValueError("Se esperaba un valor positivo o cero.")
    if value == 0 and (field == "pisos" or field.endswith(("_m", "_m2"))):
        raise ValueError("Se esperaba un valor mayor que cero.")
    if field in INTEGER_FIELDS:
        if int(value) != value:
            raise ValueError("Se esperaba un número entero.")
        return int(value)
    return value


def read_field(sheet: dict, field: str):
    section, _, key = field.partition(".")
    return sheet.get(section, {}).get(key) if key else sheet.get(section)


def write_field(sheet: dict, field: str, value) -> None:
    section, _, key = field.partition(".")
    if key:
        sheet[section][key] = value
    else:
        sheet[section] = value


def document_evidence(trace: dict, raw_field: str, filename: str, data_origin: str) -> dict:
    evidence = {
        "source_type": "document",
        "ref": f"{filename}@{trace['revision']}",
        "locator": trace.get("ubicaciones_campos", {}).get(raw_field, trace["ubicacion"]),
        "data_origin": data_origin,
    }
    try:
        evidence["date"] = date.fromisoformat(trace["fecha"][:10]).isoformat()
    except ValueError:
        pass
    return evidence


def record_cells(record: dict) -> list[tuple[str, str, object]]:
    values = record["datos"]
    missing = record["campos_faltantes"]
    if Path(record["trazabilidad"]["fuente"]).suffix.lower() == ".pdf" and "texto" in values:
        pairs = (re.split(r"[:=]", line, maxsplit=1) for line in str(values.get("texto", "")).splitlines())
        return [(field_name(key), "texto", value.strip()) for key, value in (p for p in pairs if len(p) == 2)]
    keys = {label(key): key for key in values}
    field_column = keys.get("campo") or keys.get("field")
    value_column = keys.get("valor") or keys.get("value")
    if field_column and value_column:
        value = None if value_column in missing else values[value_column]
        return [(field_name(values[field_column]), value_column, value)]
    return [(field_name(key), key, None if key in missing else values.get(key))
            for key in dict.fromkeys([*values, *missing])]


def records_to_sheet(records: list[dict], baseline: dict, filename: str, data_origin: str) -> tuple[dict, set[str]]:
    sheet = {"location": {}, "field_evidence": {}, "budget_items": [], "data_origin": data_origin}
    evidence = sheet["field_evidence"]
    for field in SHEET_FIELDS:
        value = read_field(baseline, field) if field in IDENTITY_FIELDS else [] if field in LIST_FIELDS else None
        write_field(sheet, field, value)

    document_source = None
    missing = set()
    # Las láminas PDF sin «campo: valor» se leen por su formato (encabezado, cuadros y partidas).
    records = [item for record in records for item in (
        [record, *layout_records(record, historical=data_origin == "historico")] if "texto" in record["datos"] else [record])]
    for record in records:
        cells = record_cells(record)
        budget_row = {"code", "qty"}.issubset(field for field, _, _ in cells)
        fields = BUDGET_FIELDS if budget_row else SHEET_FIELDS
        item, item_evidence = {"data_origin": data_origin}, {}
        for field, raw_field, raw_value in cells:
            if field not in fields:
                continue
            try:
                value = field_value(field, raw_value)
            except (ValueError, OverflowError):
                value = None
            source = document_evidence(record["trazabilidad"], raw_field, filename, data_origin)
            if budget_row:
                item[field] = value
                item_evidence[field] = [source]
            elif field not in evidence or field in missing:
                if value is None:
                    missing.add(field)
                    if field not in IDENTITY_FIELDS:
                        evidence[field] = [source]
                else:
                    missing.discard(field)
                    write_field(sheet, field, value)
                    evidence[field] = [source]
                    document_source = document_source or source
        if budget_row and all(item.get(field) is not None for field in REQUIRED_BUDGET_FIELDS):
            index = len(sheet["budget_items"])
            item.setdefault("unit_cost_uf", None)
            sheet["budget_items"].append(item)
            evidence.setdefault("budget_items", []).extend(item_evidence["code"])
            evidence.update({f"budget_items.{index}.{field}": source for field, source in item_evidence.items()})
            document_source = document_source or item_evidence["code"][0]
    if not document_source:
        raise ValueError("El documento no contiene campos reconocibles con datos.")

    for field in IDENTITY_FIELDS:
        if field not in evidence:
            evidence[field] = [{
                "source_type": "document", "ref": "mock_data.json",
                "locator": f"project_version.sheet.{field}", "data_origin": baseline["data_origin"],
            }]
    if not sheet["documentos_presentes"]:
        sheet["documentos_presentes"] = [
            "eett" if Path(filename).suffix.lower() == ".pdf" else
            "presupuesto" if sheet["budget_items"] else "expediente",
        ]
        evidence["documentos_presentes"] = [document_source]
    return sheet, missing


def extract_sheet(content: bytes, filename: str, revision: str, document_date: date,
                  data_origin: str, baseline: dict, *, details: dict | None = None) -> tuple[dict, set[str]]:
    with TemporaryDirectory() as directory:
        path = Path(directory) / f"expediente{Path(filename).suffix.lower()}"
        path.write_bytes(content)
        try:
            result = ingestar_archivo(path, revision=revision, fecha_defecto=document_date.isoformat())
        except Exception as error:
            log.warning("Falló la lectura del expediente: %s", type(error).__name__)
            raise ValueError("No se pudo leer el expediente.") from error
        if details is not None:
            details.update(dossier_details(result["registros"], filename))
        return records_to_sheet(result["registros"], baseline, filename, data_origin)


PREVIEW_SKIPPED = ("documentos_presentes",)


def preview_fields(sheet: dict, filename: str) -> dict[str, dict]:
    """Campos que el archivo trae con valor, cada uno con el lugar del documento de donde salió."""
    found = {}
    for field in SHEET_FIELDS:
        value = read_field(sheet, field)
        source = next((item for item in sheet["field_evidence"].get(field, []) if item.get("source_type") == "document"), None)
        if field in PREVIEW_SKIPPED or value in (None, []) or not source:
            continue
        found[field] = {"valor": value, "fuente": {"archivo": filename, "ubicacion": source["locator"]}}
    return found


def sheet_response(version: dict, history: list[dict], declared_missing: set[str]) -> dict:
    sheet = version["sheet"]
    missing = [
        field for field in SHEET_FIELDS
        if field in declared_missing or read_field(sheet, field) is None
    ]
    missing.extend(f"budget_items.{index}.unit_cost_uf" for index, item in enumerate(sheet.get("budget_items", []))
                   if item["unit_cost_uf"] is None)
    return {**version, "campos_faltantes": missing, "historial_correcciones": history}


def correct_sheet(version: dict, field: str, value, responsible: str, reason: str, timestamp: str,
                  version_id: str) -> tuple[dict, dict, bool]:
    sheet = deepcopy(version["sheet"])
    budget = re.fullmatch(r"budget_items\.(0|[1-9][0-9]{0,8})\.(\w+)", field)
    if budget:
        position, column = budget.groups()
        items = sheet.get("budget_items", [])
        if int(position) >= len(items) or column not in BUDGET_FIELDS:
            raise ValueError("La partida o columna indicada no existe en la ficha.")
        item = items[int(position)]
        previous = item[column]
    elif field in SHEET_FIELDS:
        column, previous = field, read_field(sheet, field)
    else:
        raise ValueError("El campo indicado no existe en la ficha.")

    value = field_value(column, value)
    if value is None and (field in IDENTITY_FIELDS or budget and column in REQUIRED_BUDGET_FIELDS):
        raise ValueError("El campo indicado requiere un valor.")
    missing = value is None

    corrected = corregir_registro({"datos": {field: previous}}, field, value, responsible, reason, timestamp)
    entry = corrected["historial_correcciones"][0]
    # El contrato representa datos escalares ausentes con null y colecciones vacías con [].
    if column in LIST_FIELDS and value is None:
        value = []
    entry.update(valor_nuevo=value, version_id=version_id, version_anterior_id=version["version_id"])
    if budget:
        item[column] = value
    else:
        write_field(sheet, field, value)
    evidence = sheet["field_evidence"].setdefault(field, [])
    evidence.insert(0, {
        "source_type": "external", "ref": f"correccion@{version_id}", "locator": field,
        "data_origin": sheet["data_origin"], "date": timestamp[:10],
    })
    return sheet, entry, missing


def from_document(sheet: dict, field: str) -> dict | None:
    """Fuente del campo cuando salió del archivo subido (no de la ficha del mock)."""
    return next((item for item in sheet["field_evidence"].get(field, [])
                 if item.get("source_type") == "document" and item.get("ref") != "mock_data.json"), None)


def merge_sheets(parts: list[tuple[dict, set[str], str]]) -> tuple[dict, set[str], list[dict]]:
    """Une las fichas leídas de varios archivos de un mismo expediente, en el orden en que se subieron.

    Gana el primer archivo que trae el dato; si otro archivo trae un valor distinto, queda como conflicto
    para que la persona lo revise. Las listas se suman sin repetir y las partidas de presupuesto se acumulan.
    """
    if not parts:
        raise ValueError("No hay archivos para unir.")
    first = parts[0][0]
    sheet = {"location": {}, "field_evidence": {}, "budget_items": [], "data_origin": first["data_origin"]}
    evidence, conflicts = sheet["field_evidence"], []
    for field in SHEET_FIELDS:
        if field in LIST_FIELDS:
            values, sources = [], []
            for part, _, _ in parts:
                items = read_field(part, field) or []
                if items:
                    values.extend(item for item in items if item not in values)
                    sources.extend(part["field_evidence"].get(field, []))
            write_field(sheet, field, values)
            if sources:
                evidence[field] = sources
            continue
        chosen = None
        for part, _, filename in parts:
            value, source = read_field(part, field), from_document(part, field)
            if value is None or source is None:
                continue
            if chosen is None:
                chosen = (value, filename)
                write_field(sheet, field, value)
                evidence[field] = part["field_evidence"][field]
            elif value != chosen[0]:
                conflicts.append({"campo": field, "valor_usado": chosen[0], "archivo_usado": chosen[1],
                                  "valor_descartado": value, "archivo": filename, "ubicacion": source["locator"]})
        if chosen is None:
            # Nadie trajo el dato: se conserva lo del primer archivo (identidad del mock o vacío con su fuente).
            write_field(sheet, field, read_field(first, field))
            if field in first["field_evidence"]:
                evidence[field] = first["field_evidence"][field]
    for part, _, _ in parts:
        offset = len(sheet["budget_items"])
        sheet["budget_items"].extend(part["budget_items"])
        evidence.setdefault("budget_items", []).extend(part["field_evidence"].get("budget_items", []))
        for key, source in part["field_evidence"].items():
            index, dot, rest = key.removeprefix("budget_items.").partition(".")
            if key.startswith("budget_items.") and dot and index.isdigit():
                evidence[f"budget_items.{int(index) + offset}.{rest}"] = source
    if not evidence.get("budget_items"):
        evidence.pop("budget_items", None)
    missing = set().union(*(found for _, found, _ in parts))
    missing = {field for field in missing if read_field(sheet, field) in (None, [])}
    return sheet, missing, conflicts
