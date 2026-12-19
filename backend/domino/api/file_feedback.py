"""Diagnóstico de cada archivo subido: qué no se pudo leer y cómo corregirlo.

Usa las mismas reglas que la lectura de la ficha (`ingestion.py`): etiquetas, alias y formatos de
número. No usa un modelo de lenguaje. Cada problema indica la hoja o página, la celda o línea,
el valor tal como viene y la corrección concreta. El correo de feedback se arma con este resultado.
"""

from difflib import get_close_matches
from io import BytesIO
import logging
import re

from .ingestion import ALIASES, BUDGET_FIELDS, SHEET_FIELDS, field_name, field_value, label

log = logging.getLogger(__name__)

# Etiqueta que el lector reconoce para cada campo. Es la que se recomienda en las correcciones.
LABELS = {
    "name": "Nombre del proyecto", "typology": "Tipología", "location.comuna": "Comuna",
    "location.direccion": "Dirección", "location.zona_prc": "Zona PRC", "pisos": "Número de pisos",
    "subterraneos": "Subterráneos", "unidades": "Unidades", "estacionamientos": "Estacionamientos",
    "terreno_m2": "Superficie del terreno (m2)", "superficie_planta_m2": "Superficie de planta (m2)",
    "superficie_total_m2": "Superficie construida (m2)", "altura_m": "Altura total (m)",
    "altura_entrepiso_m": "Altura entrepiso (m)", "presupuesto_total_uf": "Presupuesto total (UF)",
    "plazo_dias": "Plazo (días)", "estructura": "Estructura", "materialidad": "Materialidad",
    "especialidades": "Especialidades",
}
BUDGET_LABELS = {"code": "Código", "name": "Partida", "unit": "Unidad", "qty": "Cantidad",
                 "unit_cost_uf": "Precio unitario UF"}
KEY_FIELDS = ("name", "location.comuna", "typology", "pisos", "superficie_total_m2", "presupuesto_total_uf",
              "plazo_dias")

# Etiquetas habituales en fichas de constructoras que el lector no reconoce, con el campo al que apuntan.
SYNONYMS = {
    "nombre_de_la_obra": "name", "nombre_obra": "name", "obra": "name", "proyecto": "name",
    "nombre_proyecto": "name", "ubicacion": "location.comuna", "localidad": "location.comuna",
    "comuna_region": "location.comuna", "tipo_de_proyecto": "typology", "tipo_proyecto": "typology",
    "tipo_de_edificacion": "typology", "destino": "typology", "uso": "typology", "tipo": "typology",
    "pisos_sobre_terreno": "pisos", "n_pisos": "pisos", "numero_pisos": "pisos", "cantidad_de_pisos": "pisos",
    "niveles": "pisos", "subsuelos": "subterraneos", "niveles_subterraneos": "subterraneos",
    "pisos_subterraneos": "subterraneos", "superficie_edificada": "superficie_total_m2",
    "m2_construidos": "superficie_total_m2", "superficie_total_construida": "superficie_total_m2",
    "superficie_predio": "terreno_m2", "terreno": "terreno_m2", "presupuesto": "presupuesto_total_uf",
    "monto_total": "presupuesto_total_uf", "valor_obra": "presupuesto_total_uf", "costo_total": "presupuesto_total_uf",
    "plazo_de_ejecucion": "plazo_dias", "plazo_de_obra": "plazo_dias", "duracion": "plazo_dias",
    "n_de_unidades": "unidades", "departamentos": "unidades", "viviendas": "unidades",
    "n_de_estacionamientos": "estacionamientos", "precio_unitario": "unit_cost_uf", "p_unitario": "unit_cost_uf",
    "precio_unit": "unit_cost_uf", "item": "code", "cod": "code", "cant": "qty", "un": "unit", "und": "unit",
}
TYPOLOGIES = {
    "habitacional": "residencial", "vivienda": "residencial", "viviendas": "residencial",
    "departamentos": "residencial", "casas": "residencial", "oficina": "oficinas", "corporativo": "oficinas",
    "uso_mixto": "mixto", "salud": "equipamiento", "educacional": "equipamiento", "educacion": "equipamiento",
    "cultural": "equipamiento", "deportivo": "equipamiento", "comercio": "equipamiento", "comercial": "equipamiento",
}
UNIT_SUFFIXES = ("_m2", "_m", "_uf", "_dias", "_meses", "_clp")
KNOWN_KEYS = {**{label(text): field for field, text in LABELS.items()},
              **{key: value for key, value in ALIASES.items() if value in SHEET_FIELDS}}
AMBIGUOUS = re.compile(r"\d{1,3}(?:\.\d{3})+")
# Campos donde un valor de miles es normal: ahí «8.450» casi siempre significa ocho mil cuatrocientos cincuenta.
LARGE_FIELDS = ("terreno_m2", "superficie_planta_m2", "superficie_total_m2", "sup_media_unidad_m2", "presupuesto_total_uf")
MAX_ROWS = 400
MAX_PROBLEMS = 25


def problem(level: str, where: str, text: str, fix: str = "", field: str | None = None) -> dict:
    """`field`: dato que el error deja sin leer ("*" si son todos). Si la lectura lo encuentra igual, el error sobra."""
    item = {"nivel": level, "donde": where, "texto": text, "correccion": fix}
    return {**item, "campo": field} if field else item


def suggest(key: str, budget: bool = False) -> str | None:
    """Campo al que probablemente apunta una etiqueta no reconocida."""
    stems = [key, *(key.removesuffix(suffix) for suffix in UNIT_SUFFIXES if key.endswith(suffix))]
    for stem in stems:
        field = SYNONYMS.get(stem)
        if field and (field in BUDGET_LABELS if budget else field in SHEET_FIELDS):
            return field
    if budget:
        return None
    close = get_close_matches(key, KNOWN_KEYS, n=1, cutoff=0.82)
    return KNOWN_KEYS[close[0]] if close else None


def display(value) -> str:
    text = str(value).strip().replace("\n", " ")
    return text if len(text) <= 60 else text[:57] + "…"


def plain(value: float) -> str:
    return str(int(value)) if float(value).is_integer() else str(value).replace(".", ",")


def number_hint(field: str, raw: str) -> str:
    """Propone cómo escribir un número que el lector no entendió o leyó con otra escala."""
    text = raw.strip().lower()
    months = re.fullmatch(r"(\d+(?:[.,]\d+)?)\s*mes(?:es)?", text)
    if field == "plazo_dias" and months:
        days = round(float(months.group(1).replace(",", ".")) * 30)
        return f"Escribe el plazo en días: {days} (≈ {months.group(1)} meses de 30 días)."
    digits = re.sub(r"(?i)\b(uf|m2|m²|mts?2?|m|d[ií]as|clp|\$)\b|\$", "", raw).strip()
    if re.fullmatch(r"\d{1,3}(?:\.\d{3})+(?:,\d+)?|\d+(?:,\d+)?", digits):
        value = float(digits.replace(".", "").replace(",", "."))
        return f"Escribe solo el número, sin unidad ni puntos de miles: {plain(value)}."
    return "Escribe solo el número, sin texto ni unidad (la unidad va en la etiqueta)."


def check_value(field: str, raw, where: str, name: str) -> list[dict]:
    """Errores y avisos del valor de un campo reconocido."""
    if raw is None or isinstance(raw, str) and not raw.strip():
        return [problem("aviso", where, f"«{name}» está vacío.", f"Completa el valor de «{name}» o borra la fila.")]
    try:
        value = field_value(field, raw)
    except (ValueError, OverflowError) as error:
        if field == "typology":
            guess = TYPOLOGIES.get(label(raw))
            fix = (f"Escribe «{guess}»." if guess else "") + " Las tipologías aceptadas son residencial, oficinas, mixto o equipamiento."
            return [problem("error", where, f"La tipología «{display(raw)}» no se reconoce.", fix.strip())]
        reason = "No es un número." if str(error).startswith("could not convert") else str(error)
        fix = number_hint(field, str(raw)) if isinstance(raw, str) else ""
        return [problem("error", where, f"No se pudo leer «{display(raw)}» como valor de «{name}». {reason}", fix)]
    number = re.sub(r"(?i)\s*(uf|m2|m²)$", "", raw.strip()) if isinstance(raw, str) else ""
    if field in LARGE_FIELDS and AMBIGUOUS.fullmatch(number) and value < 1000:
        whole = number.replace(".", "")
        return [problem("aviso", where, f"«{display(raw)}» se leyó como {plain(value)}: el lector toma el punto como "
                        f"decimal, no como separador de miles.",
                        f"Si el valor es {number} (miles), escribe {whole}, sin puntos.")]
    return []


def is_header(row: tuple) -> bool:
    """Una fila de encabezados: dos columnas reconocidas, o «Valor» junto a otra columna con texto."""
    cells = [cell for cell in row if cell is not None and str(cell).strip()]
    keys = [label(cell) for cell in cells]
    known = sum(key in ("campo", "field", "valor", "value") or field_name(cell) in (*SHEET_FIELDS, *BUDGET_FIELDS)
                for key, cell in zip(keys, cells))
    return known >= 2 or any(key in ("valor", "value") for key in keys) and len(cells) >= 2


def column(index: int) -> str:
    letters = ""
    index += 1
    while index:
        index, rest = divmod(index - 1, 26)
        letters = chr(65 + rest) + letters
    return letters


def xlsx_problems(content: bytes) -> list[dict]:
    from openpyxl import load_workbook

    workbook = load_workbook(BytesIO(content), read_only=True, data_only=True)
    problems = []
    try:
        for sheet in workbook.worksheets:
            rows = []
            for row in sheet.iter_rows(values_only=True, max_row=MAX_ROWS):
                rows.append(row)
            filled = [index for index, row in enumerate(rows) if any(c is not None and str(c).strip() for c in row)]
            if not filled:
                continue
            first = rows[filled[0]]
            title = display(next(c for c in first if c is not None and str(c).strip()))
            start = next((index for index in range(min(len(rows), 12)) if is_header(rows[index])), None)
            if start is None:
                # Una carta Gantt o una hoja de notas no es un error: solo no aporta datos a la ficha.
                headers = ", ".join(f"«{display(c)}»" for c in first if c is not None and str(c).strip())
                problems.append(problem(
                    "aviso", f"Hoja «{sheet.title}»",
                    f"No trae datos de la ficha: sus columnas ({headers[:120]}) no corresponden a campos que lea el agente.",
                    "Si esta hoja debía traer datos del proyecto, usa los encabezados «Campo» y «Valor» en la fila 1."))
                continue
            if start > 0:
                problems.append(problem(
                    "error", f"Hoja «{sheet.title}», " + (f"filas 1 a {start}" if start > 1 else "fila 1"),
                    (f"Hay {start} filas de título" if start > 1 else "Hay una fila de título")
                    + f" antes de los encabezados (fila 1: «{title}»). "
                    "El lector toma la fila 1 como encabezado, así que no lee esta hoja.",
                    (f"Borra las filas 1 a {start}" if start > 1 else "Borra la fila 1")
                    + f" para que los encabezados de la fila {start + 1} queden en la fila 1."))
            problems += table_problems(sheet.title, rows, start)
    finally:
        workbook.close()
    return problems


def table_problems(sheet: str, rows: list[tuple], start: int) -> list[dict]:
    header = [label(cell) if cell is not None else "" for cell in rows[start]]
    where = lambda col, row: f"{sheet}!{column(col)}{row + 1}"  # noqa: E731
    problems = []
    value_col = next((i for i, key in enumerate(header) if key in ("valor", "value")), None)
    name_col = next((i for i, key in enumerate(header) if key in ("campo", "field")), None)
    if value_col is not None and name_col is None:
        # Tabla de etiqueta y valor con otro nombre («Parámetro», «Descripción», «Ítem»): no se lee.
        name_col = max((i for i in range(value_col) if rows[start][i] is not None and str(rows[start][i]).strip()),
                       default=None)
    if value_col is not None and name_col is not None and header[name_col] not in ("campo", "field"):
        problems.append(problem("error", where(name_col, start),
                                f"La columna de etiquetas se llama «{display(rows[start][name_col])}». El lector solo "
                                "reconoce una tabla de etiqueta y valor con los encabezados «Campo» y «Valor».",
                                f"Cambia el encabezado «{display(rows[start][name_col])}» por «Campo»."))
    if name_col is not None and value_col is not None:
        ignored = []
        for index in range(start + 1, len(rows)):
            row = rows[index]
            raw_label = row[name_col] if name_col < len(row) else None
            raw_value = row[value_col] if value_col < len(row) else None
            if raw_label is None or not str(raw_label).strip():
                continue
            field = field_name(raw_label)
            if field in SHEET_FIELDS:
                problems += check_value(field, raw_value, where(value_col, index), str(raw_label).strip())
                continue
            guess = suggest(label(raw_label))
            if guess:
                fix = f"Cambia la etiqueta a «{LABELS[guess]}»."
                if guess == "location.comuna" and isinstance(raw_value, str) and "," in raw_value:
                    fix += f" En el valor deja solo la comuna: «{raw_value.split(',')[0].strip()}»."
                elif raw_value is not None:
                    fix += "".join(" " + item["correccion"] for item in check_value(guess, raw_value, "", LABELS[guess]))
                problems.append(problem("error", where(name_col, index),
                                        f"La etiqueta «{display(raw_label)}» no se reconoce, así que su valor no se lee.", fix,
                                        guess))
            else:
                ignored.append(display(raw_label))
        if ignored:
            problems.append(problem("aviso", f"Hoja «{sheet}»", "Estas etiquetas no corresponden a datos de la ficha y se "
                                    "ignoran: " + ", ".join(f"«{item}»" for item in ignored[:6])
                                    + (f" y {len(ignored) - 6} más" if len(ignored) > 6 else "") + "."))
        return problems

    fields = [field_name(cell) if cell is not None else "" for cell in rows[start]]
    budget = {"code", "qty"}.issubset(fields)
    for col, key in enumerate(header):
        if not key or fields[col] in (*SHEET_FIELDS, *BUDGET_FIELDS):
            continue
        guess = suggest(key, budget=budget)
        if guess:
            target = BUDGET_LABELS[guess] if budget else LABELS[guess]
            problems.append(problem("error", where(col, start),
                                    f"La columna «{display(rows[start][col])}» no se reconoce.",
                                    f"Cambia el encabezado a «{target}»."))
    if budget:
        if "unit_cost_uf" not in fields:
            problems.append(problem("aviso", f"Hoja «{sheet}»", "No hay columna de precio unitario en UF: las partidas "
                                    "se leen sin precio.", "Agrega o renombra la columna como «Precio unitario UF»."))
        required = [field for field in ("code", "name", "unit", "qty") if field not in fields]
        if required:
            problems.append(problem("error", f"Hoja «{sheet}»", "Al presupuesto le faltan las columnas "
                                    + ", ".join(f"«{BUDGET_LABELS[f]}»" for f in required) + ".",
                                    "Sin ellas no se lee ninguna partida."))
        incomplete = [index + 1 for index in range(start + 1, len(rows))
                      if any(c is not None and str(c).strip() for c in rows[index])
                      and any(fields[col] in ("code", "qty") and (col >= len(rows[index]) or rows[index][col] is None)
                              for col in range(len(fields)))]
        if incomplete:
            rows_text = ", ".join(map(str, incomplete[:5])) + ("…" if len(incomplete) > 5 else "")
            problems.append(problem("aviso", f"Hoja «{sheet}»", (f"Las filas {rows_text} no tienen" if len(incomplete) > 1
                                    else f"La fila {rows_text} no tiene") + " código o cantidad, así que no se leen "
                                    "como partidas.",
                                    "Si son subtítulos o totales, está bien; si son partidas, completa código y cantidad."))
        return problems
    for index in range(start + 1, min(len(rows), start + 2)):
        for col, field in enumerate(fields):
            if field in SHEET_FIELDS and col < len(rows[index]):
                problems += check_value(field, rows[index][col], where(col, index), str(rows[start][col]).strip())
    return problems


def pdf_problems(content: bytes) -> list[dict]:
    from pypdf import PdfReader

    reader = PdfReader(BytesIO(content))
    problems, recognized, pages_with_text = [], 0, 0
    for number, page in enumerate(reader.pages, start=1):
        text = (page.extract_text() or "").strip()
        if not text:
            continue
        pages_with_text += 1
        for line in text.splitlines():
            parts = re.split(r"[:=]", line, maxsplit=1)
            if len(parts) != 2 or not parts[0].strip() or len(parts[0].split()) > 6:
                continue
            raw_label, raw_value = parts[0].strip(), parts[1].strip()
            field = field_name(raw_label)
            if field in SHEET_FIELDS:
                recognized += 1
                problems += check_value(field, raw_value, f"pág. {number}", raw_label)
                continue
            guess = next((SYNONYMS[stem] for stem in (label(raw_label), *(label(raw_label).removesuffix(s)
                          for s in UNIT_SUFFIXES)) if SYNONYMS.get(stem) in SHEET_FIELDS), None)
            if guess:
                fix = f"Escribe la línea como «{LABELS[guess]}: …»."
                if guess == "location.comuna" and "," in raw_value:
                    fix += f" Deja solo la comuna: «{raw_value.split(',')[0].strip()}»."
                problems.append(problem("error", f"pág. {number}", f"La línea «{display(line)}» usa una etiqueta que no "
                                        "se reconoce.", fix, guess))
    if not pages_with_text:
        return [problem("error", "Todo el documento", "El PDF no tiene texto seleccionable (parece escaneado) y el "
                        "lector no hace OCR.", "Sube el PDF exportado desde el archivo original o una ficha en XLSX.")]
    if not recognized and not problems:
        problems.append(problem("error", "Todo el documento", "No hay líneas «Etiqueta: valor» con datos de la ficha.",
                                "Agrega un cuadro resumen con una línea por dato, por ejemplo "
                                "«Nombre del proyecto: Edificio Alameda» o «Comuna: Ñuñoa».", "*"))
    return problems


def diagnose(content: bytes, filename: str) -> list[dict]:
    """Problemas del archivo, del más grave al más leve. Nunca lanza: un archivo raro no rompe la carga."""
    suffix = filename.rsplit(".", 1)[-1].lower() if "." in filename else ""
    try:
        problems = xlsx_problems(content) if suffix == "xlsx" else pdf_problems(content) if suffix == "pdf" else []
    except Exception as error:  # archivo dañado o protegido: el diagnóstico es secundario
        log.warning("No se pudo diagnosticar %s: %s", suffix, type(error).__name__)
        return [problem("error", "Todo el documento", "El archivo no se pudo abrir (dañado, protegido con clave o en "
                        "otro formato).", "Ábrelo y guárdalo de nuevo como XLSX o PDF sin clave.")]
    seen, unique = set(), []
    for item in problems:  # un PDF repite el rótulo en cada lámina: basta con la primera
        if (item["texto"], item["correccion"]) not in seen:
            seen.add((item["texto"], item["correccion"]))
            unique.append(item)
    problems = sorted(unique, key=lambda item: item["nivel"] != "error")
    return problems[:MAX_PROBLEMS]


STATES = {"leido": "Leído", "sin_datos": "No se leyó ningún dato", "sin_lectura": "Sin lectura automática"}


def show(value) -> str:
    """Valor con formato chileno: punto de miles y coma decimal."""
    if isinstance(value, list):
        return ", ".join(map(str, value))
    if isinstance(value, (int, float)) and not isinstance(value, bool):
        whole, _, decimals = f"{value:,.2f}".rstrip("0").rstrip(".").partition(".")
        return whole.replace(",", ".") + ("," + decimals if decimals else "")
    return str(value)


def files_mail(project: str | None, context: str, report: list[dict], fields: dict, budget_items: int,
               others: list[str]) -> tuple[str, str]:
    """Asunto y cuerpo del correo de feedback de una subida de archivos."""
    from ..notify.feedback import footer, wrap

    name = (project or "").strip() or (fields.get("name") or {}).get("valor")
    entries = [*report, *({"archivo": item, "estado": "sin_lectura",
                           "detalle": "Supera los 10 MiB y no se envió a lectura." if item.lower().endswith((".xlsx", ".pdf"))
                           else "El agente lee archivos XLSX y PDF; este queda guardado como original."}
                          for item in others)]
    errors = sum(1 for entry in entries if any(p["nivel"] == "error" for p in entry.get("problemas", [])))
    count = len(entries)
    noun = "archivo" if count == 1 else "archivos"
    verdict = "hay que corregir" if errors else "con avisos" if any(e.get("problemas") for e in entries) else "todo en orden"
    target = entries[0]["archivo"] if count == 1 else f"{count} {noun}"
    subject = f"GroundZero · {name or 'Proyecto nuevo'} · Revisión de {target}: {verdict}"
    action = (f"para crear el proyecto «{name}»" if name else "para crear un proyecto nuevo, todavía sin nombre") \
        if context == "creacion" else f"al expediente de «{name}»"
    lines = ["Hola:", "", wrap(f"{'Se subió' if count == 1 else 'Se subieron'} {count} {noun} {action}. Este es el resultado de la "
                               "lectura automática.",
                               ""), ""]
    read = sum(1 for entry in entries if entry["estado"] == "leido")
    lines += [wrap(f"Resumen: {read} de {count} {noun} leído{'s' if count != 1 else ''}, {errors} con problemas por "
                   f"corregir. Se leyeron {len(fields)} datos de la ficha y {budget_items} partidas de presupuesto.", ""),
              ""]
    for index, entry in enumerate(entries, start=1):
        state = STATES.get(entry["estado"], entry["estado"])
        if entry["estado"] == "leido":
            state += f": {entry.get('campos', 0)} datos" + (f" y {entry['partidas']} partidas" if entry.get("partidas") else "")
        lines += [f"{index}. {entry['archivo']}", f"   Estado: {state}."]
        if entry["estado"] != "leido" and entry.get("detalle") and not entry.get("problemas"):
            lines.append(wrap(entry["detalle"], "   "))
        for item in entry.get("problemas", []):
            kind = "Problema" if item["nivel"] == "error" else "Aviso"
            lines.append(wrap(f"{kind} ({item['donde']}): {item['texto']}", "   - ", "     "))
            if item.get("correccion"):
                lines.append(wrap(f"Corrección: {item['correccion']}", "     "))
        lines.append("")
    if fields:
        lines.append("Datos leídos")
        several = len({item.get("fuente", {}).get("archivo") for item in fields.values()}) > 1
        for field in sorted(fields, key=lambda key: list(LABELS).index(key) if key in LABELS else len(LABELS)):
            source = fields[field].get("fuente", {})
            where = (f"{source.get('archivo', '')}, " if several else "") + str(source.get("ubicacion", ""))
            lines.append(wrap(f"{LABELS.get(field, field)}: {show(fields[field]['valor'])} ({where})", "  - ", "    "))
        lines.append("")
    missing = [LABELS[field] for field in KEY_FIELDS if field not in fields]
    if context == "creacion" and missing:
        lines += ["Datos clave que no aparecen en los archivos",
                  wrap(", ".join(missing) + ". Agrégalos a la ficha con esas etiquetas o complétalos a mano en el "
                       "paso «Datos» del asistente."), ""]
    lines += ["Cómo seguir", wrap(
        "Corrige los problemas indicados y vuelve a subir el archivo: la nueva lectura llega en otro correo."
        if errors else "No hay que corregir nada para continuar." if not missing or context != "creacion" else
        "Los archivos se leen bien; solo faltan los datos clave indicados."), "", footer("la lectura de los archivos")]
    return subject, "\n".join(lines) + "\n"
