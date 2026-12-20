"""Lee los PDF de la oficina técnica (formato GroundZero) que no traen líneas «campo: valor».

Cada lámina tiene un encabezado con el código del documento (ARQ-01, SAN-01, PRE-01…), el nombre del
proyecto y la comuna, y según su tipo trae el cuadro Base/Propuesta, la zona y el terreno, el plazo o las
partidas del presupuesto. Las reglas son fijas y reproducibles: el modelo de lenguaje no participa.
Cada dato guarda su localizador (página y etiqueta o fila) para conservar la evidencia.
"""

from copy import deepcopy
from datetime import date
import re

# Código de la lámina → documento que respalda una etapa de ingeniería y especialidad que declara.
DOCUMENT_CODES = {
    "ARQ": ("planos_arquitectura", "arquitectura"),
    "EST": ("planos_estructura", "estructura"),
    "SAN": ("plano_sanitario", "sanitario"),
    "ELE": ("plano_electrico", "electrico"),
    "EETT": ("eett", None),
    "PRE": ("presupuesto", None),
    # Láminas que no respaldan una etapa de ingeniería, pero sí deben quedar registradas como presentes.
    "00": ("ficha_proyecto", None),
    "PRO": ("carta_gantt", None),
    "ACT": ("acta_cierre", None),
    "ALT": ("alternativas", None),
    "RDI": ("solicitud_cambio", None),
}
TYPOLOGIES = {"residencial", "oficinas", "mixto", "equipamiento"}
UNITS = r"gl|m²|m2|m³|m3|ml|pto|un|u|kg|día|dias|días"
NUMBER = r"\d{1,3}(?:\.\d{3})+(?:,\d+)?|\d+(?:,\d+)?"

HEADER = re.compile(r"OFICINA\s+T[ÉE]CNICA\b.*?/\s*([A-ZÑ]+(?:-\d+)?|\d+)\s*$", re.IGNORECASE)
DATE = re.compile(r"\b(\d{2})\.(\d{2})\.(\d{4})\b")
GEOMETRY_ROW = re.compile(
    rf"^(Base|Ejecutado|Cambio)(?:\s*·\s*\S+)?\s+(\d+)\s+({NUMBER})(?:\s*m)?\s+({NUMBER})(?:\s*m²)?\s+({NUMBER})(?:\s*m²)?$")
LABELS = {
    "location.zona_prc": re.compile(r"\bZona(?:\s+de\s+estudio|\s+PRC)?\s+([A-Z]{1,4}\d{0,3}[A-Z]?)\b"),
    "terreno_m2": re.compile(rf"\bTerreno\s+({NUMBER})\s*m²"),
    "plazo_dias": re.compile(rf"\bPlazo\s+(?:propuesto|real)\s+({NUMBER})\s*d[ií]as"),
}
STACKED = {  # etiqueta en una línea y valor en la siguiente (los indicadores de la lámina)
    "plazo_dias": (re.compile(r"^(DURACI[ÓO]N|PLAZO DEL CAMBIO)$"), re.compile(rf"^({NUMBER})\s*d[ií]as$")),
}
BUDGET_ROW = re.compile(rf"^(\d{{2}})\s+(.+?)\s+({UNITS})\s+({NUMBER})\s+({NUMBER})\s+({NUMBER})$")


def number(text: str) -> int | float:
    value = float(text.replace(".", "").replace(",", ".")) if "," in text or re.fullmatch(r"\d{1,3}(?:\.\d{3})+", text) \
        else float(text)
    return int(value) if value.is_integer() else value


def header(lines: list[str]) -> tuple[str | None, int | None]:
    for index, line in enumerate(lines[:4]):
        match = HEADER.search(line)
        if match:
            return match.group(1).upper(), index
    return None, None


def read_layout(text: str, page: str, *, historical: bool = False) -> tuple[dict, dict, list[dict], str | None]:
    """Campos de la ficha, sus localizadores, partidas del presupuesto y fecha de la lámina."""
    lines = [re.sub(r"\s+", " ", line).strip() for line in text.splitlines() if line.strip()]
    code, at = header(lines)
    if code is None:
        return {}, {}, [], None
    fields, where = {}, {}

    def put(field, value, locator):
        if field not in fields:
            fields[field] = value
            where[field] = f"{page} · {locator}"

    if at + 1 < len(lines) and "/" in lines[at + 1]:
        name, _, commune = (part.strip() for part in lines[at + 1].partition("/"))
        if name:
            put("name", name, "encabezado")
        if commune:
            put("location.comuna", commune, "encabezado")
    for line in lines[at + 2:at + 5]:
        first = line.split("/")[0].strip().casefold()
        if first in TYPOLOGIES:
            put("typology", first, "subtítulo")
            break
    sheet_date = next((f"{m.group(3)}-{m.group(2)}-{m.group(1)}" for line in lines[:6] for m in [DATE.search(line)] if m), None)

    # Una ficha vigente describe la base. Un cierre tiene prioridad solo en el historial.
    rows = {m[1]: m for line in lines if (m := GEOMETRY_ROW.match(line))}
    selected = "Base"
    if historical:
        if "Ejecutado" in rows:
            selected = "Ejecutado"
        elif "Cambio" in rows and any("alcance ejecutado" in line.casefold() for line in lines[:6]):
            selected = "Cambio"
    if selected in rows:
        for field, raw in zip(("pisos", "altura_m", "superficie_planta_m2", "superficie_total_m2"),
                              rows[selected].groups()[1:]):
            put(field, number(raw), f"fila {selected}")

    for line in lines:
        for field, pattern in LABELS.items():
            match = pattern.search(line)
            if match:
                put(field, match.group(1) if field.startswith("location.") else number(match.group(1)), match.group(0))
    for index, line in enumerate(lines[:-1]):
        for field, (label, value) in STACKED.items():
            match = value.match(lines[index + 1]) if label.match(line) else None
            if match:
                put(field, number(match.group(1)), line.title())

    family = code.split("-")[0]
    if family in DOCUMENT_CODES:
        document, specialty = DOCUMENT_CODES[family]
        put("documentos_presentes", [document], "encabezado")
        if specialty:
            put("especialidades", [specialty], "encabezado")
    if family == "00":
        declared = next((line for line in lines if re.search(r"\bARQ\b.*\bPRE\b", line)), None)
        if declared:
            specialties = [DOCUMENT_CODES[key][1] for key in re.findall(r"\b(ARQ|EST|SAN|ELE)\b", declared)]
            put("especialidades", list(dict.fromkeys(specialties)), "control de antecedentes")

    items = []
    if family == "PRE":
        for line in lines:
            row = BUDGET_ROW.match(line)
            if row:
                code_item, item, unit, qty, unit_cost, _ = row.groups()
                items.append({"code": code_item, "name": item, "unit": unit, "qty": number(qty),
                              "unit_cost_uf": number(unit_cost), "locator": f"{page} · partida {code_item}"})
    return fields, where, items, sheet_date


def layout_records(record: dict, *, historical: bool = False) -> list[dict]:
    """Convierte la página de un PDF con formato de lámina en registros como los de una planilla."""
    trace = record["trazabilidad"]
    fields, where, items, sheet_date = read_layout(str(record["datos"].get("texto", "")), trace["ubicacion"], historical=historical)
    if not fields and not items:
        return []
    base_trace = deepcopy(trace)
    if sheet_date:
        try:
            base_trace["fecha"] = date.fromisoformat(sheet_date).isoformat()
        except ValueError:
            pass
    records = []
    if fields:
        records.append({"datos": fields, "campos_faltantes": [],
                        "trazabilidad": {**base_trace, "ubicaciones_campos": where, "lamina": True}})
    for item in items:
        locator = item.pop("locator")
        records.append({"datos": item, "campos_faltantes": [],
                        "trazabilidad": {**base_trace, "ubicaciones_campos": dict.fromkeys(item, locator), "lamina": True}})
    return records


def dossier_details(records: list[dict], filename: str) -> dict:
    """Metadatos del cambio. No forman parte del presupuesto de la obra base."""
    details = {}
    for record in records:
        lines = [" ".join(line.split()) for line in str(record["datos"].get("texto", "")).splitlines() if line.strip()]
        code, at = header(lines)
        if not code:
            continue
        page = record["trazabilidad"]["ubicacion"]
        stamp = next((DATE.search(row) for row in lines if "SIMULACIÓN" in row and DATE.search(row)), None)
        issued = f"{stamp[3]}-{stamp[2]}-{stamp[1]}" if stamp else None

        rev = re.search(r"/ (R\d+) /", " ".join(lines[:6]))
        def add(key, value, label):
            details[key] = {"valor": value, "fuente": {"archivo": filename, "ubicacion": f"{page} · {label}",
                                                       "fecha": issued, "revision": rev[1] if rev else None}}

        project = re.search(r"\b([A-Z]{2}-[HA]\d+)\s*/", lines[at])
        if project:
            add("codigo", project[1], "encabezado")
        if code == "ACT-01":
            text = " ".join(lines)
            change = re.search(rf"Ajuste sanitario de ({NUMBER}) UF\b", text)
            if change:
                add("ajuste_sanitario_uf", number(change[1]), "Desglose de variaciones")
            issue = re.search(r"02 Incidencia registrada (.+?) 03 Acuerdo ejecutado", text)
            if issue:
                add("hallazgo", issue[1].rstrip("."), "Incidencia registrada")
        if code == "RDI-01":
            text = " ".join(lines)
            for key, label, boundary in (
                ("solicitud", "Alcance solicitado", r"02 Aviso recibido"),
                ("aviso", "Aviso recibido", r"03 Revisión solicitada"),
                ("revision_solicitada", "Revisión solicitada", r"Condición Solicitado Respaldo"),
            ):
                section = re.search(rf"\b\d{{2}} {label} (.+?) {boundary}", text, re.IGNORECASE)
                if section:
                    add(key, section[1][:600], label)
            for key, label, unit in (("meta_m2", "Aumento neto", "m²"), ("plazo_max_dias", "Plazo máximo", "días")):
                clause = re.search(rf"{label} ({NUMBER}) {unit}", text, re.IGNORECASE)
                if clause:
                    add(key, number(clause[1]), label)
        if code == "PRE-01":
            # Los abonos son ajustes firmados aparte. El contrato de precio unitario exige >= 0.
            for line in lines:
                credit = re.fullmatch(rf"(\d{{2}}) (.+?) ({UNITS}) ({NUMBER}) -({NUMBER}) -({NUMBER})", line)
                if credit:
                    add("abono_" + credit[1], -number(credit[6]), "partida " + credit[1])
        for i, line in enumerate(lines[:-1]):
            if (code, line) in {("00", "COSTO DEL CAMBIO"), ("PRE-01", "COSTO TOTAL")}:
                amount = re.fullmatch(rf"({NUMBER}) UF", lines[i+1])
                if amount:
                    add("costo_cambio_uf", number(amount[1]), line)
    return details
