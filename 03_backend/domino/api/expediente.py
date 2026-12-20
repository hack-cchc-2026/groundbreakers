"""Control del expediente: normativa por comuna y zona, coherencia entre documentos y sugerencias de cambio.

Reglas deterministas, sin modelo de lenguaje. Cada dato conserva archivo, huella SHA-256, revisión, página y
línea. Los límites salen de la base de conocimiento de la comuna y zona del proyecto. Una sugerencia nunca se
aplica sola: espera la aprobación de una persona y produce una revisión nueva del documento.
"""

from __future__ import annotations

from datetime import date
from fractions import Fraction
from hashlib import sha256
import json
import logging
from pathlib import Path, PurePosixPath
import re
from unicodedata import combining, normalize

from data.agentes_dominio import _cifra, evaluar_normativa_expediente

from .audit_files import pdf_spans
from .ingestion import extract_sheet, field_name, field_value, from_document, preview_fields

log = logging.getLogger(__name__)
ROOT = Path(__file__).resolve().parents[3]
DEMO_RULES = ROOT / "05_datos" / "mock_data.json"

AVISO = ("Controles automáticos sobre los documentos cargados. No equivale a una aprobación municipal ni reemplaza "
         "el Certificado de Informaciones Previas ni la revisión de las especialidades.")

# Tipo de documento según el prefijo de su código (ARQ-01) o, si no lo tiene, según el nombre del archivo.
KIND_BY_CODE = {
    "ARQ": "plano", "PLA": "plano", "MEM": "memoria", "EETT": "especificaciones", "ETG": "especificaciones",
    "ESP": "especificaciones", "PRE": "presupuesto", "PPTO": "presupuesto", "EST": "especialidad", "CAL": "especialidad",
    "SAN": "especialidad", "ELE": "especialidad", "CLI": "especialidad", "GAS": "especialidad", "PROG": "cronograma",
    "CRO": "cronograma", "CG": "cronograma",
}
KIND_BY_NAME = (("ficha", "ficha"), ("memoria", "memoria"), ("especificacion", "especificaciones"),
                ("presupuesto", "presupuesto"), ("oferta", "presupuesto"), ("gantt", "cronograma"),
                ("programa", "cronograma"), ("cronograma", "cronograma"), ("plano", "plano"), ("corte", "plano"),
                ("planta", "plano"), ("estructura", "especialidad"), ("sanitari", "especialidad"),
                ("electric", "especialidad"))
KIND_LABEL = {"plano": "Plano de arquitectura", "memoria": "Memoria descriptiva", "especificaciones": "Especificaciones técnicas",
              "presupuesto": "Presupuesto", "especialidad": "Documento de especialidad", "cronograma": "Cronograma",
              "ficha": "Ficha del proyecto", "otro": "Documento"}

# Grafo de dependencias: qué documento rige cada dato y qué agentes lo usan. Un cambio en el dato vuelve a
# ejecutar solo esos agentes; los documentos que lo repiten deben coincidir con el que rige.
FIELDS = {
    "altura_m": {"rige": ("plano",), "agente": "Ingeniería", "agentes": ("Normativa", "Ingeniería"), "unidad": " m", "dec": 2},
    "pisos": {"rige": ("plano",), "agente": "Ingeniería", "agentes": ("Normativa", "Ingeniería", "Costos", "Plazos"), "unidad": "", "dec": 0},
    "superficie_planta_m2": {"rige": ("plano",), "agente": "Ingeniería", "agentes": ("Normativa", "Costos", "Ingeniería"), "unidad": " m²", "dec": 0},
    "superficie_total_m2": {"rige": ("plano",), "agente": "Ingeniería", "agentes": ("Normativa", "Costos", "Mercado", "Match"), "unidad": " m²", "dec": 0},
    "terreno_m2": {"rige": ("ficha", "plano"), "agente": "Normativa", "agentes": ("Normativa",), "unidad": " m²", "dec": 0},
    "location.zona_prc": {"rige": ("ficha",), "agente": "Normativa", "agentes": ("Normativa",), "unidad": "", "dec": None},
    "location.comuna": {"rige": ("ficha",), "agente": "Normativa", "agentes": ("Normativa", "Mercado", "Match"), "unidad": "", "dec": None},
    "unidades": {"rige": ("plano", "ficha"), "agente": "Ingeniería", "agentes": ("Costos", "Mercado"), "unidad": "", "dec": 0},
    "presupuesto_total_uf": {"rige": ("presupuesto",), "agente": "Costos", "agentes": ("Costos",), "unidad": " UF", "dec": 0},
    "plazo_dias": {"rige": ("cronograma",), "agente": "Plazos", "agentes": ("Plazos",), "unidad": " días", "dec": 0},
}
NORMATIVA_FIELDS = ("location.comuna", "location.zona_prc", "pisos", "altura_m", "superficie_total_m2",
                    "superficie_planta_m2", "terreno_m2")
LABELS = {"altura_m": "Altura total", "pisos": "Número de pisos", "superficie_planta_m2": "Superficie por piso",
          "superficie_total_m2": "Superficie total", "terreno_m2": "Superficie del terreno", "location.zona_prc": "Zona PRC",
          "location.comuna": "Comuna", "unidades": "Unidades", "presupuesto_total_uf": "Presupuesto total",
          "plazo_dias": "Plazo"}
AGENTS = ("Normativa", "Ingeniería", "Costos", "Plazos", "Mercado", "Match")
CODE = re.compile(r"(?<![A-Z0-9])([A-Z]{2,5}-\d{2,3})(?![\d])")
REVISION = r"R\d{1,3}"
REFERENCE = re.compile(rf"(?<![A-Z0-9])([A-Z]{{2,5}}-\d{{2,3}})\s+({REVISION})(?!\d)")
LINE = re.compile(r"\s*([^:=]{1,65}?)\s*[:=]\s*(.{1,150}?)\s*")


def plain(text: str) -> str:
    return "".join(c for c in normalize("NFKD", text.lower()) if not combining(c))


def document_code(filename: str) -> str | None:
    match = CODE.search(PurePosixPath(filename).stem.replace("_", " "))
    return match[1] if match else None


def document_kind(filename: str, code: str | None) -> str:
    if code and code.split("-")[0] in KIND_BY_CODE:
        return KIND_BY_CODE[code.split("-")[0]]
    name = plain(filename)
    return next((kind for key, kind in KIND_BY_NAME if key in name), "otro")


def next_revision(revision: str | None) -> str | None:
    match = re.fullmatch(r"R(\d{1,3})", revision or "")
    return f"R{int(match[1]) + 1:0{len(match[1])}d}" if match else None


def same(a, b) -> bool:
    if isinstance(a, (int, float)) and isinstance(b, (int, float)):
        return Fraction(str(a)) == Fraction(str(b))
    if isinstance(a, str) and isinstance(b, str):
        return plain(a).strip() == plain(b).strip()
    return a == b


def show(field: str, value) -> str:
    if value is None:
        return "sin dato"
    spec = FIELDS.get(field, {})
    if isinstance(value, (int, float)) and spec.get("dec") is not None:
        return _cifra(value, spec["dec"]) + spec["unidad"]
    return str(value)


def pdf_lines(content: bytes) -> list[dict]:
    """Líneas de texto con su página. Las de un solo tramo horizontal llevan su posición editable, numerada
    igual que `audit_files.pdf_spans`, que es la que usa la corrección aprobada."""
    import pymupdf as fitz

    lines = []
    flags = fitz.TEXTFLAGS_DICT & ~fitz.TEXT_PRESERVE_IMAGES
    with fitz.open(stream=content, filetype="pdf") as document:
        for index in range(min(len(document), 60)):
            position = 0
            for block in document[index].get_text("dict", flags=flags)["blocks"]:
                for line in block.get("lines", []):
                    spans = line["spans"]
                    target = None
                    if len(spans) == 1 and line["dir"] == (1.0, 0.0):
                        target, position = [index, position], position + 1
                    lines.append({"pagina": index + 1, "texto": "".join(span["text"] for span in spans), "target": target})
    return lines


def read_document(filename: str, content: bytes, today: date | None = None) -> dict:
    """Lectura de un archivo: identidad, revisión, datos con su línea de origen y referencias a otros documentos."""
    today = today or date.today()
    digest = sha256(content).hexdigest()
    code = document_code(filename)
    doc = {"archivo": filename, "sha256": digest, "codigo": code, "tipo": document_kind(filename, code),
           "revision": None, "campos": {}, "referencias": [], "revision_en": [], "estado": "leido"}
    doc["tipo_nombre"] = KIND_LABEL[doc["tipo"]]
    suffix = PurePosixPath(filename).suffix.lower()
    try:
        sheet, _ = extract_sheet(content, filename, "rev_A", today, "real", {"location": {}, "data_origin": "real"})
        for key, item in preview_fields(sheet, filename).items():
            if key in FIELDS and from_document(sheet, key):
                doc["campos"][key] = {"valor": item["valor"], "pagina": None, "ubicacion": item["fuente"]["ubicacion"],
                                      "texto": None, "target": None}
    except ValueError:
        doc["estado"] = "sin_datos"
    if suffix != ".pdf":
        return doc
    try:
        lines = pdf_lines(content)
    except Exception as error:  # noqa: BLE001 - PDF dañado o protegido: queda con lo que leyó la ingesta
        log.warning("PDF sin líneas legibles (%s)", type(error).__name__)
        return doc
    for line in lines:
        text = line["texto"]
        match = LINE.fullmatch(text)
        if match:
            field = field_name(match[1])
            known = doc["campos"].get(field)
            if field in FIELDS and (known is None or known["texto"] is None):
                try:
                    value = field_value(field, match[2])
                except (ValueError, OverflowError):
                    value = None
                # La línea del PDF ubica el dato; si contradice la lectura de la ingesta, se conserva la ingesta.
                if value is not None and (known is None or same(known["valor"], value)):
                    doc["campos"][field] = {"valor": value, "pagina": line["pagina"], "ubicacion": f"pág. {line['pagina']}",
                                            "texto": text, "target": line["target"]}
        for ref_code, revision in REFERENCE.findall(text):
            if ref_code != code:
                doc["referencias"].append({"codigo": ref_code, "revision": revision, "pagina": line["pagina"],
                                           "texto": text, "target": line["target"]})
        if code and not doc["revision"]:
            own = re.search(rf"{re.escape(code)}\s*/\s*({REVISION})(?!\d)", text)
            if own:
                doc["revision"] = own[1]
    if doc["revision"]:
        token = re.compile(rf"(?<![\w-]){doc['revision']}(?!\d)")
        doc["revision_en"] = [line for line in lines if token.search(line["texto"]) and "/" in line["texto"]
                              and not REFERENCE.search(line["texto"])]
    return doc


def source_of(doc: dict, field: str) -> dict:
    item = doc["campos"][field]
    return {"archivo": doc["archivo"], "codigo": doc["codigo"], "revision": doc["revision"], "sha256": doc["sha256"],
            "pagina": item["pagina"], "ubicacion": item["ubicacion"], "texto": item["texto"]}


def ruling(docs: list[dict], field: str) -> tuple[dict | None, list[dict]]:
    """Documento que rige el dato y documentos que lo repiten. Sin documento rector, nadie prevalece."""
    holders = [doc for doc in docs if field in doc["campos"]]
    for kind in FIELDS[field]["rige"]:
        rulers = [doc for doc in holders if doc["tipo"] == kind]
        if rulers:
            return rulers[0], [doc for doc in holders if doc is not rulers[0]]
    return None, holders


def current_values(docs: list[dict]) -> dict:
    """Valor vigente de cada dato: el del documento que lo rige o, si ninguno lo rige, el único declarado."""
    values = {}
    for field in FIELDS:
        ruler, others = ruling(docs, field)
        if ruler:
            values[field] = {"valor": ruler["campos"][field]["valor"], "fuente": source_of(ruler, field)}
        elif others and all(same(doc["campos"][field]["valor"], others[0]["campos"][field]["valor"]) for doc in others):
            values[field] = {"valor": others[0]["campos"][field]["valor"], "fuente": source_of(others[0], field)}
    return values


def coherence(docs: list[dict]) -> list[dict]:
    """Discrepancias entre documentos, agrupadas por documento afectado y documento de origen."""
    by_code = {doc["codigo"]: doc for doc in docs if doc["codigo"]}
    groups: dict[tuple, dict] = {}

    def group(affected, origin, agent):
        key = (affected["archivo"], origin["archivo"] if origin else None)
        if key not in groups:
            groups[key] = {"documento": affected, "origen": origin, "agente": agent, "cambios": [], "sin_rector": []}
        return groups[key]

    for field, spec in FIELDS.items():
        ruler, others = ruling(docs, field)
        if ruler:
            wanted = ruler["campos"][field]["valor"]
            for doc in others:
                item = doc["campos"][field]
                if same(item["valor"], wanted):
                    continue
                label = LABELS[field]
                after = None
                if item["texto"]:
                    raw = LINE.fullmatch(item["texto"])
                    after = f"{raw[1]}: {show(field, wanted)}" if raw else None
                group(doc, ruler, spec["agente"])["cambios"].append({
                    "campo": field, "nombre": label, "pagina": item["pagina"], "ubicacion": item["ubicacion"],
                    "valor_actual": show(field, item["valor"]), "valor_propuesto": show(field, wanted),
                    "texto_actual": item["texto"], "texto_propuesto": after, "target": item["target"] if after else None,
                    "motivo": f"{ruler['codigo'] or ruler['archivo']}{' ' + ruler['revision'] if ruler['revision'] else ''} "
                              f"rige este dato y declara {show(field, wanted)}.",
                })
        else:
            values = {json.dumps(doc["campos"][field]["valor"]) for doc in others}
            if len(values) > 1:
                for doc in others:
                    group(doc, None, spec["agente"])["sin_rector"].append({
                        "campo": field, "nombre": LABELS[field], "valor_actual": show(field, doc["campos"][field]["valor"]),
                        "ubicacion": doc["campos"][field]["ubicacion"],
                        "motivo": "Los documentos declaran valores distintos y ninguno de ellos rige el dato."})
    # Referencias a revisiones de otro documento que ya no son las vigentes.
    for doc in docs:
        for ref in doc["referencias"]:
            target = by_code.get(ref["codigo"])
            if not target or not target["revision"] or target["revision"] == ref["revision"]:
                continue
            new_text = ref["texto"].replace(f"{ref['codigo']} {ref['revision']}", f"{ref['codigo']} {target['revision']}")
            group(doc, target, "Ingeniería")["cambios"].append({
                "campo": "referencia", "nombre": f"Referencia a {ref['codigo']}", "pagina": ref["pagina"],
                "ubicacion": f"pág. {ref['pagina']}", "valor_actual": f"{ref['codigo']} {ref['revision']}",
                "valor_propuesto": f"{ref['codigo']} {target['revision']}", "texto_actual": ref["texto"],
                "texto_propuesto": new_text, "target": ref["target"],
                "motivo": f"La revisión vigente de {ref['codigo']} es {target['revision']}.",
            })
    result = []
    for (archivo, _), item in groups.items():
        doc, origin = item["documento"], item["origen"]
        changes = item["cambios"]
        if not changes and not item["sin_rector"]:
            continue
        bump = next_revision(doc["revision"]) if changes else None
        if bump:
            for line in doc["revision_en"]:
                changes.append({"campo": "revision", "nombre": "Revisión del documento", "pagina": line["pagina"],
                                "ubicacion": f"pág. {line['pagina']}", "valor_actual": doc["revision"], "valor_propuesto": bump,
                                "texto_actual": line["texto"],
                                "texto_propuesto": re.sub(rf"(?<![\w-]){doc['revision']}(?!\d)", bump, line["texto"]),
                                "target": line["target"], "motivo": "El documento corregido se emite como una revisión nueva."})
        fields = [c for c in changes if c["campo"] not in ("revision", "referencia")]
        source = f"{origin['codigo'] or origin['archivo']}{' ' + origin['revision'] if origin and origin['revision'] else ''}" if origin else None
        description = (f"{doc['codigo'] or archivo} quedó desactualizado respecto de {source}: "
                       + ", ".join(f"{c['nombre'].lower()} {c['valor_actual']} → {c['valor_propuesto']}" for c in
                                   (fields or [c for c in changes if c["campo"] == "referencia"])) + "."
                       if origin else f"{doc['codigo'] or archivo} declara datos que otros documentos contradicen sin un documento rector.")
        editable = bool(changes) and all(c["target"] for c in changes) and PurePosixPath(archivo).suffix.lower() in (".pdf",)
        ident = sha256(f"{doc['sha256']}|{origin['sha256'] if origin else ''}|{json.dumps(changes, sort_keys=True)}".encode()).hexdigest()[:16]
        result.append({
            "id": ident, "tipo": "documental", "documento": archivo, "codigo": doc["codigo"], "revision": doc["revision"],
            "revision_propuesta": bump, "sha256": doc["sha256"], "origen": origin and {
                "archivo": origin["archivo"], "codigo": origin["codigo"], "revision": origin["revision"], "sha256": origin["sha256"]},
            "agente": item["agente"], "descripcion": description, "cambios": changes, "sin_rector": item["sin_rector"],
            "aplicable": editable,
            "edicion": "Se aplica sobre el original al aprobar." if editable else
                       "Corregir en la herramienta de origen y volver a subir el archivo." if changes else
                       "Definir qué documento rige el dato.",
        })
    return result


# ---------- Norma de la zona ----------

def demo_rules() -> list[dict]:
    """Reglas publicadas en el contrato de la demo, con su cita. Respaldo cuando la base no responde."""
    try:
        place = json.loads(DEMO_RULES.read_text(encoding="utf-8"))["ubicacion"]
    except (OSError, KeyError, ValueError):
        return []
    limit = place.get("limite_base") or {}
    return [{"comuna": place.get("comuna"), "zona": place.get("zona_prc"), "rule_id": "contrato-demo",
             "pisos_max_base": limit.get("pisos_max"), "altura_max_base_m": limit.get("altura_max_m"),
             "cita_exacta": place.get("norma_referencia"), "pagina_pdf": place.get("pagina_referencia"),
             "url_fuente": None, "origen_dato": "contrato_demo"}]


def zone_rule(comuna: str | None, zona: str | None, foto: dict | None) -> dict | None:
    """Regla base de la comuna y zona: primero la base de conocimiento, después el contrato de la demo."""
    if not comuna or not zona:
        return None
    for name, data in ((foto or {}).get("comunas") or {}).items():
        if plain(name) != plain(comuna):
            continue
        for zone, rules in (data.get("normas") or {}).items():
            if zone.strip().upper() == zona.strip().upper():
                rule = next((r for r in rules if r.get("pisos_max_base") is not None or r.get("altura_max_base_m") is not None), None)
                if rule:
                    return {**rule, "comuna": name, "zona": zone, "base": (foto or {}).get("origen_foto") or "base de conocimiento"}
    for rule in demo_rules():
        if plain(rule["comuna"] or "") == plain(comuna) and (rule["zona"] or "").upper() == zona.strip().upper():
            return {**rule, "base": "contrato de la demo"}
    return None


def normativa(values: dict, foto: dict | None) -> dict:
    comuna = (values.get("location.comuna") or {}).get("valor")
    zona = (values.get("location.zona_prc") or {}).get("valor")
    if not comuna or not zona:
        missing = " y ".join(x for x, v in (("la comuna", comuna), ("la zona del plan regulador", zona)) if not v)
        return {"agente": "Normativa", "estado": "NO VERIFICABLE", "controles": [], "norma": None,
                "resumen": f"Falta {missing} en los documentos: no se puede elegir la norma aplicable."}
    rule = zone_rule(comuna, zona, foto)
    result = evaluar_normativa_expediente(values, rule)
    if not rule:
        result["resumen"] = f"La base de conocimiento no tiene la norma de {comuna}, zona {zona}."
    else:
        result["norma"]["base"] = rule.get("base")
    return {**result, "comuna": comuna, "zona": zona}


# ---------- Evaluación completa ----------

def changes_since(docs: list[dict], previous: dict | None) -> dict:
    """Qué documentos y datos cambiaron desde la evaluación anterior, comparando huellas SHA-256."""
    if not previous:
        return {"documentos": [{"archivo": d["archivo"], "estado": "nuevo", "campos": []} for d in docs],
                "campos": sorted(FIELDS), "primera": True}
    key = lambda d: d.get("codigo") or d["archivo"]  # noqa: E731
    before = {key(d): d for d in previous.get("documentos", [])}
    rows, fields = [], set()
    for doc in docs:
        old = before.pop(key(doc), None)
        if not old:
            rows.append({"archivo": doc["archivo"], "estado": "nuevo", "campos": sorted(doc["campos"])})
            fields.update(doc["campos"])
            continue
        if old.get("sha256") == doc["sha256"]:
            rows.append({"archivo": doc["archivo"], "estado": "sin_cambios", "campos": []})
            continue
        old_fields = old.get("campos") or {}
        changed = [{"campo": f, "nombre": LABELS[f], "antes": show(f, (old_fields.get(f) or {}).get("valor")),
                    "despues": show(f, (doc["campos"].get(f) or {}).get("valor"))}
                   for f in sorted(set(old_fields) | set(doc["campos"]))
                   if not same((old_fields.get(f) or {}).get("valor"), (doc["campos"].get(f) or {}).get("valor"))]
        rows.append({"archivo": doc["archivo"], "estado": "modificado", "revision_anterior": old.get("revision"),
                     "revision": doc["revision"], "campos": changed})
        fields.update(c["campo"] for c in changed)
    for old in before.values():
        rows.append({"archivo": old["archivo"], "estado": "retirado", "campos": sorted(old.get("campos") or {})})
        fields.update(old.get("campos") or {})
    return {"documentos": rows, "campos": sorted(fields), "primera": False}


def public(doc: dict) -> dict:
    return {**{k: v for k, v in doc.items() if k not in ("revision_en", "referencias")},
            "campos": {k: {"valor": v["valor"], "pagina": v["pagina"], "ubicacion": v["ubicacion"], "texto": v["texto"]}
                       for k, v in doc["campos"].items()},
            "referencias": [{k: v for k, v in r.items() if k != "target"} for r in doc["referencias"]]}


def evaluate(docs: list[dict], foto: dict | None, previous: dict | None = None, decisions: dict | None = None) -> dict:
    """Evalúa el expediente. Con `previous`, solo vuelve a ejecutar los agentes cuyos datos cambiaron."""
    values = current_values(docs)
    delta = changes_since(docs, previous)
    # Un agente vuelve a ejecutarse si cambió un dato vigente que usa, no cualquier documento.
    old_values = (previous or {}).get("vigentes") or {}
    touched = {f for f in FIELDS if previous is None
               or not same((old_values.get(f) or {}).get("valor"), (values.get(f) or {}).get("valor"))}
    affected = {agent for field in touched for agent in FIELDS[field]["agentes"]}
    comuna, zona = ((values.get(f) or {}).get("valor") for f in ("location.comuna", "location.zona_prc"))
    rule = zone_rule(comuna, zona, foto)
    old_norm = (previous or {}).get("normativa") or {}
    rerun_rules = (previous is None or "Normativa" in affected or not old_norm
                   or (old_norm.get("norma") or {}).get("regla_id") != (rule or {}).get("rule_id"))
    norm = normativa(values, foto) if rerun_rules else {**previous["normativa"], "reutilizado": True}
    documents_changed = previous is None or any(row["estado"] != "sin_cambios" for row in delta["documentos"])
    discrepancies = coherence(docs)
    decisions = decisions or {}
    for item in discrepancies:
        decision = decisions.get(item["id"])
        if decision:
            item["decision"] = decision
    agents = []
    for agent in AGENTS:
        ran = previous is None or agent in affected or agent == "Ingeniería" and documents_changed
        if agent == "Normativa":
            ran = rerun_rules
        reason = ("Primera evaluación del expediente." if previous is None else
                  "Cambió: " + ", ".join(LABELS[f].lower() for f in sorted(touched) if agent in FIELDS[f]["agentes"]) + "."
                  if agent in affected else "Cambió el contenido de los documentos." if ran else
                  "Sus datos no cambiaron: conserva el resultado anterior.")
        agents.append({"agente": agent, "ejecutado": ran, "motivo": reason})
    failed = [c for c in norm.get("controles", []) if c["estado"] == "NO CUMPLE"]
    unknown = norm["estado"] == "NO VERIFICABLE"
    # Una sugerencia rechazada no resuelve la discrepancia: el dato sigue sin coincidir.
    status = ("NO CUMPLE" if failed else "REQUIERE CORRECCIÓN" if discrepancies else
              "NO VERIFICABLE" if unknown else "VÁLIDO PARA LOS CONTROLES VERIFICADOS")
    checks = norm.get("controles", [])
    coherent = [d for d in docs if not any(x["documento"] == d["archivo"] for x in discrepancies)]
    total = len(checks) + len(docs)
    done = sum(c["estado"] == "CUMPLE" for c in checks) + len(coherent)
    return {
        "estado": status, "aviso": AVISO,
        "resumen": {"normativas": len(failed), "documentales": len(discrepancies),
                    "no_verificables": sum(c["estado"] == "NO VERIFICABLE" for c in checks)},
        "madurez": {"porcentaje": round(100 * done / total) if total else 0, "controles_cumplidos": done, "controles": total},
        "normativa": norm, "discrepancias": discrepancies, "vigentes": values, "cambios": delta, "agentes": agents,
        "documentos": [public(doc) for doc in docs],
    }


def apply_targets(suggestion: dict) -> list[dict]:
    """Cambios de una sugerencia en el formato de `audit_files.improve`."""
    return [{"target": c["target"], "before": c["texto_actual"], "after": c["texto_propuesto"]} for c in suggestion["cambios"]]
