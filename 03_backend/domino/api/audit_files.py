"""File audit proposals. A change contains an exact location and the original value."""

from collections import defaultdict
from io import BytesIO
import logging
from pathlib import PurePosixPath
import re
from zipfile import ZipFile

from .file_feedback import LABELS, LARGE_FIELDS, MAX_ROWS, TYPOLOGIES, check_value, field_name, plain, problem, suggest, xlsx_problems
from .ingestion import field_value, label

EDITABLE = {".pdf", ".xlsx", ".docx", ".pptx"}
PDF, XLSX, WORD, PPT = ".pdf", ".xlsx", ".docx", ".pptx"
DOCX_TEXT = "{http://schemas.openxmlformats.org/wordprocessingml/2006/main}t"
PPTX_TEXT = "{http://schemas.openxmlformats.org/drawingml/2006/main}t"
DRAWINGS = {".dwg", ".dxf", ".dgn", ".ifc", ".rvt", ".rfa", ".pln"}
log = logging.getLogger(__name__)


def manual(filename, detail=None):
    suffix = PurePosixPath(filename).suffix.lower()
    is_drawing = suffix in DRAWINGS
    return {
        "name": filename, "editable": suffix in EDITABLE, "state": "manual", "changes": [],
        "findings": [problem(
            "aviso", "Archivo completo", detail or "El archivo requiere revisión en su herramienta de origen.",
            "Verifica la revisión y la escala de la lámina."
            if is_drawing else "Verifica la versión y registra las observaciones aplicables en su herramienta de origen.",
        ), *([problem("aviso", "Coordinación de láminas", "Validación de cotas y encuentros pendiente.",
                      "Contrasta cotas, niveles, ejes y encuentros con los planos de las especialidades.")]
              if is_drawing else [])],
    }


def guarded_zip(source):
    pack = ZipFile(BytesIO(source))
    files = pack.infolist()
    if len(files) > 2500 or sum(item.file_size for item in files) > 40 * 1024 * 1024:
        pack.close()
        raise ValueError("El archivo comprimido supera los límites de revisión.")
    return pack


def number_fix(field, value):
    if field == "typology":
        return TYPOLOGIES.get(label(value))
    match = re.fullmatch(r"(\d+(?:[.,]\d+)*)(?:\s*(uf|m²|m2|días|dias))?", value.strip(), flags=re.I)
    if not match:
        return None
    raw, unit = match.groups()
    expected = "uf" if field.endswith("_uf") else "m2" if field.endswith("_m2") else "dias" if field == "plazo_dias" else ""
    unit = unit.lower().replace("²", "2").replace("í", "i") if unit else ""
    if unit and unit != expected:
        return None
    if field in LARGE_FIELDS and re.fullmatch(r"\d{1,3}(?:\.\d{3})+", raw):
        raw = raw.replace(".", "")
    elif not unit:
        return None
    try:
        return field_value(field, raw)
    except (ValueError, OverflowError):
        return None


def correction(where, before, after, target, reason):
    return {"where": where, "before": before, "after": after, "target": target, "reason": reason}


def inspect_line(text, where, target):
    match = re.fullmatch(r"\s*([^:=]{1,65})\s*([:=])\s*(.{1,150})\s*", text)
    if not match:
        return [], []
    raw_label, separator, raw_value = (part.strip() for part in match.groups())
    field = field_name(raw_label)
    guess = suggest(label(raw_label)) if field not in LABELS else None
    if not guess and field not in LABELS:
        return [], []
    field = guess or field
    findings = check_value(field, raw_value, where, LABELS[field])
    if guess:
        findings.insert(0, problem("error", where, f"Etiqueta no reconocida: {raw_label}.", f"Usa {LABELS[field]}."))
    value = number_fix(field, raw_value) if findings else None
    if value is None and not guess:
        return findings, []
    new_label = LABELS[field] if guess else raw_label
    replacement = raw_value if value is None else plain(value) if isinstance(value, (int, float)) else value
    unit = re.search(r"\s+(UF|m²|m2|días|dias)$", raw_value, flags=re.I)
    if unit and value is not None:
        replacement += unit[0]
    return findings, [correction(where, text, f"{new_label}{separator} {replacement}", target,
                                 "Normalizar la etiqueta o el valor de la ficha.")]


def spreadsheet(source):
    from openpyxl import load_workbook

    with guarded_zip(source) as pack:
        complex_book = any(name.startswith(("xl/drawings/", "xl/externalLinks/", "_xmlsignatures/"))
                           for name in pack.namelist())
    if complex_book:
        return xlsx_problems(source), []
    workbook = load_workbook(BytesIO(source), read_only=False, rich_text=True)
    try:
        findings, changes = xlsx_problems(source), []
        for item in findings:
            sheet, separator, cell = item["donde"].rpartition("!")
            if not separator or sheet not in workbook.sheetnames or not re.fullmatch(r"[A-Z]+[0-9]+", cell):
                continue
            current = workbook[sheet][cell]
            if not isinstance(current.value, str) or current.data_type == "f" or current.row > MAX_ROWS:
                continue
            text = item["correccion"]
            named = re.match(r"Cambia (?:el encabezado(?: «[^»]*»)? (?:a|por)|la etiqueta a) «([^»]+)»", text)
            if named:
                replacement = named[1]
            else:
                raw_field = re.search(r"como valor de «([^»]+)»", item["texto"])
                field = field_name(raw_field[1]) if raw_field else ""
                if "tipología" in item["texto"].lower():
                    field = "typology"
                if "sin puntos" in text:
                    field = "superficie_total_m2"
                replacement = number_fix(field, current.value) if field in LABELS else None
            if replacement is not None and replacement != current.value:
                changes.append(correction(item["donde"], current.value, replacement, [sheet, cell], item["texto"]))
        return findings, changes
    finally:
        workbook.close()


def office_parts(pack, suffix):
    from lxml import etree

    names = pack.namelist()
    if any(name.startswith("_xmlsignatures/") for name in names):
        raise ValueError("El archivo contiene una firma digital. La corrección requiere revisión manual.")
    if suffix == WORD:
        parts = [("word/document.xml", "Cuerpo del documento", DOCX_TEXT)]
    else:
        parts = [(name, f"Diapositiva {re.fullmatch(r'ppt/slides/slide(\d+)\.xml', name)[1]}", PPTX_TEXT)
                 for name in names if re.fullmatch(r"ppt/slides/slide\d+\.xml", name)]
    for path, location, tag in parts:
        root = etree.fromstring(pack.read(path), parser=etree.XMLParser(resolve_entities=False, no_network=True))
        if root.getroottree().docinfo.doctype:
            raise ValueError("El archivo contiene una definición XML no admitida.")
        yield path, location, root, list(root.iter(tag))


def office(source, suffix):
    findings, changes = [], []
    with guarded_zip(source) as pack:
        for path, location, _, nodes in office_parts(pack, suffix):
            for index, node in enumerate(nodes[:1600]):
                found, proposed = inspect_line(node.text or "", f"{location}, bloque de texto {index + 1}", [path, index])
                findings.extend(found)
                changes.extend(proposed)
            if len(nodes) > 1600:
                findings.append(problem("aviso", location, "La revisión automática cubrió los primeros bloques de texto.",
                                        "Revisa los bloques restantes en la aplicación de origen."))
    return findings, changes


def pdf_spans(page):
    import pymupdf as fitz

    for block in page.get_text("dict", flags=fitz.TEXTFLAGS_DICT & ~fitz.TEXT_PRESERVE_IMAGES)["blocks"]:
        for line in block.get("lines", []):
            spans = line["spans"]
            if len(spans) == 1 and line["dir"] == (1.0, 0.0):
                yield spans[0]


def pdf(source):
    import pymupdf as fitz

    findings, changes = [], []
    with fitz.open(stream=source, filetype="pdf") as document:
        if document.needs_pass or document.get_sigflags() > 0:
            raise ValueError("PDF protegido o firmado. Solicita una copia de trabajo al responsable.")
        if len(document) > 60:
            findings.append(problem("aviso", "Páginas 61 en adelante", "La revisión automática cubre las primeras 60 páginas.",
                                    "Revisa las láminas restantes o divide el archivo."))
        for index in range(min(len(document), 60)):
            page = document[index]
            for pos, span in enumerate(pdf_spans(page)):
                found, proposed = inspect_line(span["text"], f"Página {index + 1}", [index, pos])
                findings.extend(found)
                for row in proposed:
                    font = max(7, span["size"] * .85)
                    if fitz.get_text_length(row["after"], fontsize=font) <= fitz.Rect(span["bbox"]).width:
                        changes.append(row)
            if not page.get_text().strip():
                findings.append(problem("aviso", f"Página {index + 1}", "Página sin texto seleccionable.",
                                        "Solicita el PDF de origen con texto seleccionable para revisar sus datos."))
    return findings, changes


def audit(filename, content):
    suffix = PurePosixPath(filename).suffix.lower()
    if suffix not in EDITABLE or not content:
        return manual(filename)
    try:
        findings, changes = spreadsheet(content) if suffix == XLSX else pdf(content) if suffix == PDF else office(content, suffix)
    except Exception as exc:
        log.warning("Auditoría %s no disponible (%s)", suffix, type(exc).__name__)
        detail = str(exc) if type(exc) is ValueError and str(exc).startswith(("PDF protegido", "El archivo contiene")) else None
        return manual(filename, detail or "El archivo no se pudo abrir o requiere una copia de trabajo.")
    unique = {}
    for change in changes:
        unique.setdefault(tuple(change["target"]), change)
    return {"name": filename, "editable": True, "state": "findings" if findings else "clean", "findings": findings[:30],
            "changes": [{**change, "id": str(index)} for index, change in enumerate(list(unique.values())[:30], 1)]}


def improve(filename, source, changes):
    suffix = PurePosixPath(filename).suffix.lower()
    output = BytesIO()
    if suffix == XLSX:
        from openpyxl import load_workbook

        workbook = load_workbook(BytesIO(source), rich_text=True)
        try:
            for change in changes:
                sheet, cell = change["target"]
                current = workbook[sheet][cell]
                if current.value != change["before"] or current.data_type == "f":
                    raise ValueError("La celda de origen no coincide con la revisión auditada.")
                current.value = change["after"]
            workbook.save(output)
        finally:
            workbook.close()
    elif suffix == PDF:
        import pymupdf as fitz

        with fitz.open(stream=source, filetype="pdf") as doc:
            pages = defaultdict(list)
            for change in changes:
                pages[change["target"][0]].append(change)
            for page_id, selected in pages.items():
                page = doc[page_id]
                spans = list(pdf_spans(page))
                replacements = []
                for change in selected:
                    span = spans[change["target"][1]]
                    if span["text"] != change["before"]:
                        raise ValueError("El texto original del PDF cambió.")
                    bounds = fitz.Rect(span["bbox"])
                    mid = (bounds.y0 + bounds.y1) / 2
                    page.add_redact_annot(fitz.Rect(bounds.x0, mid - .2, bounds.x1, mid + .2), fill=False)
                    replacements.append((span, change["after"]))
                page.apply_redactions(images=0, graphics=0)
                for span, replacement in replacements:
                    width = fitz.Rect(span["bbox"]).width
                    size = min(span["size"], width / fitz.get_text_length(replacement, fontname="hebo" if "bold" in span["font"].lower() else "helv", fontsize=1))
                    # Conserva el peso y el color del texto original con las fuentes base del PDF.
                    page.insert_text(span["origin"], replacement, fontsize=size,
                                     fontname="hebo" if "bold" in span["font"].lower() else "helv",
                                     color=fitz.sRGB_to_pdf(span["color"]))
                if any(replacement not in page.get_text() for _, replacement in replacements):
                    raise ValueError("No se pudo verificar la corrección del PDF.")
            doc.save(output, garbage=3, deflate=True)
    elif suffix in {WORD, PPT}:
        from lxml import etree

        by_part = defaultdict(list)
        for change in changes:
            by_part[change["target"][0]].append(change)
        with guarded_zip(source) as pack, ZipFile(output, "w") as result:
            replacements = {}
            for path, _, root, nodes in office_parts(pack, suffix):
                if path not in by_part:
                    continue
                for change in by_part[path]:
                    node = nodes[change["target"][1]]
                    if node.text != change["before"]:
                        raise ValueError("El texto de origen no coincide con la revisión auditada.")
                    node.text = change["after"]
                replacements[path] = etree.tostring(root, encoding="UTF-8", xml_declaration=True)
            if replacements.keys() != by_part.keys():
                raise ValueError("No se encontró la sección auditada.")
            for info in pack.infolist():
                result.writestr(info, replacements[info.filename] if info.filename in replacements else pack.read(info))
    else:
        raise ValueError("Este formato requiere edición en su herramienta de origen.")
    return output.getvalue()
