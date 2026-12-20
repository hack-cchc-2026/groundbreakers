"""Carga la base de conocimiento local en Neon.

    PYTHONPATH=03_backend .venv/bin/python -m domino.kb.load [--dir 05_datos/kb_groundbreakers] [--dry-run]

Lee los JSON de cada comuna, parte la ordenanza en fragmentos por artículo (con su página) y
reemplaza el contenido de las tablas `kb_*` en una sola transacción: si algo falla, Neon queda
como estaba. Valida antes de escribir: cada registro debe traer `origen_dato` y su fuente.
"""

import argparse
import json
from pathlib import Path
import re
import sys

from ..runtime.env import ROOT
from . import db

# La carpeta vive fuera de git. Antes de numerar el repositorio estaba en 05_datos/; se acepta esa ruta si aún existe.
DEFAULT_DIR = next((d for d in (ROOT / "05_datos" / "kb_groundbreakers", ROOT / "datasets" / "kb_groundbreakers") if d.is_dir()),
                   ROOT / "05_datos" / "kb_groundbreakers")
ORIGINS = {"real", "sintetico", "pendiente_validacion_mentor"}
ARTICLE = re.compile(r"^\s*ART\.\s*(\d+\.\d+\.\d+\.?(?:\s*bis)?)\s*(.*)$")
LEADER = re.compile(r"\.{6,}")
MAX_CHARS = 3500
TABLES = ("kb_unidad", "kb_edificio", "kb_punto_referencia", "kb_fragmento", "kb_norma_zona", "kb_parametro", "kb_fuente")


class Invalid(ValueError):
    pass


def read(path: Path):
    return json.loads(path.read_text(encoding="utf-8"))


def require(record: dict, fields: tuple[str, ...], where: str) -> None:
    missing = [name for name in fields if record.get(name) in (None, "")]
    if missing:
        raise Invalid(f"{where}: faltan {', '.join(missing)}.")
    if record["origen_dato"] not in ORIGINS:
        raise Invalid(f"{where}: origen_dato «{record['origen_dato']}» no es real, sintetico ni pendiente_validacion_mentor.")


def article_chunks(pdf: Path, source_id: str, comuna: str) -> list[dict]:
    """Un fragmento por artículo, con la página del PDF donde empieza. El índice inicial se omite."""
    from pypdf import PdfReader

    chunks: list[dict] = []
    current: dict | None = None

    def close() -> None:
        if not current:
            return
        text = re.sub(r"[ \t]+", " ", "\n".join(current["lines"])).strip()
        for part, start in enumerate(range(0, len(text), MAX_CHARS)):
            chunks.append({
                "id": f"{source_id}:{current['articulo']}:{part}", "source_id": source_id, "comuna": comuna,
                "articulo": current["articulo"], "titulo": current["titulo"], "pagina_pdf": current["pagina"],
                "texto": text[start:start + MAX_CHARS],
            })

    for number, page in enumerate(PdfReader(str(pdf)).pages, start=1):
        lines = (page.extract_text() or "").splitlines()
        if sum(1 for line in lines if LEADER.search(line)) >= 3:
            continue  # página del índice
        for line in lines:
            if line.strip().startswith("Ordenanza Local Refundida PRCP"):
                continue
            match = ARTICLE.match(line)
            if match:
                close()
                title = re.sub(r"\.(\d)$", ".", match[2].strip())  # quita la llamada a nota al pie
                current = {"articulo": "Art. " + match[1].rstrip(".") + ".", "titulo": title, "pagina": number, "lines": []}
            elif current and not line.strip().isdigit():
                current["lines"].append(line)
    close()
    # Si un artículo aparece dos veces (por ejemplo, citado al inicio de una línea), queda la versión más larga.
    best: dict[str, list[dict]] = {}
    for chunk in chunks:
        best.setdefault(chunk["articulo"], [])
    groups: dict[tuple[str, int], list[dict]] = {}
    for chunk in chunks:
        groups.setdefault((chunk["articulo"], chunk["pagina_pdf"]), []).append(chunk)
    for (article, _), group in groups.items():
        if sum(len(c["texto"]) for c in group) > sum(len(c["texto"]) for c in best[article]):
            best[article] = group
    return [chunk for group in best.values() for chunk in group]


def collect(base: Path) -> dict:
    """Junta y valida todo lo que se va a cargar."""
    sources = read(base / "00_manifest" / "sources_manifest.json")
    for source in sources:
        require(source, ("id", "capa", "titulo", "origen_dato", "fecha_extraccion", "vigencia", "estado_extraccion"), f"fuente {source.get('id')}")
    known = {source["id"] for source in sources}
    bundle = {"fuentes": sources, "normas": [], "fragmentos": [], "puntos": [], "edificios": [], "unidades": [], "parametros": []}

    for folder in sorted((base / "02_normativa_comunal").iterdir()):
        if not folder.is_dir():
            continue
        rules = folder / "reglas_estructuradas.json"
        for rule in read(rules) if rules.exists() else []:
            require(rule, ("rule_id", "comuna", "zona", "origen_dato", "cita_exacta", "source_id"), f"norma {rule.get('rule_id')}")
            if rule["source_id"] not in known:
                raise Invalid(f"norma {rule['rule_id']}: la fuente {rule['source_id']} no está en el manifiesto.")
            bundle["normas"].append(rule)
        for source in sources:
            local = source.get("archivo_local") or ""
            if local.endswith(".pdf") and local.startswith(f"02_normativa_comunal/{folder.name}/"):
                bundle["fragmentos"] += article_chunks(base / local, source["id"], source.get("comuna"))
        point = folder / "punto_referencia.json"
        if point.exists():
            record = read(point)
            require(record, ("id", "comuna", "tipo", "descripcion", "origen_dato"), f"punto {record.get('id')}")
            bundle["puntos"].append(record)
        surroundings = folder / "edificios_entorno.json"
        if surroundings.exists():
            data = read(surroundings)
            for building in data["edificios"]:
                require(building, ("id", "nombre", "direccion", "distancia_al_predio_m", "destino", "estado", "origen_dato", "fecha_dato"), f"edificio {building.get('id')}")
                if building["distancia_al_predio_m"] > data["radio_busqueda_max_m"]:
                    raise Invalid(f"edificio {building['id']}: está a {building['distancia_al_predio_m']} m, fuera del radio.")
                building = {**building, "comuna": data["comuna"], "punto_referencia_id": data["punto_referencia_id"]}
                bundle["edificios"].append(building)
                for index, unit in enumerate(building.get("unidades_muestra", []), start=1):
                    if not unit.get("precio_uf") or not unit.get("superficie_m2"):
                        raise Invalid(f"edificio {building['id']}: unidad {index} sin precio o superficie.")
                    bundle["unidades"].append({**unit, "id": f"{building['id']}-U{index:02d}", "edificio_id": building["id"]})

    params = base / "05_costos_licitaciones_evidencia" / "parametros_globales_demo.json"
    if params.exists():
        bundle["parametros"] = parameters(read(params))
    return bundle


def parameters(data: dict) -> list[dict]:
    rows = []
    uf = data.get("uf_fecha_demo") or {}
    if uf.get("valor_clp"):
        rows.append({"clave": "uf_fecha_demo", "valor": uf["valor_clp"], "valor_rango": None, "unidad": "CLP", "fecha_referencia": uf["fecha_demo"],
                     "fuente": uf["fuente"], "url_fuente": uf["url_fuente"], "origen_dato": uf["origen_dato"], "validacion": None, "notas": None})
    margin = data.get("margen_minimo_constructora_pct") or {}
    if margin:
        rows.append({"clave": "margen_minimo_constructora_pct", "valor": margin["valor_supuesto_actual"], "valor_rango": None, "unidad": "%",
                     "fecha_referencia": data["fecha_actualizacion"], "fuente": "Supuesto del proyecto", "url_fuente": None,
                     "origen_dato": margin["origen_dato"], "validacion": margin.get("validacion_mentor"), "notas": None})
    ratio = data.get("ratio_costo_construccion_sobre_venta_pct") or {}
    if ratio:
        rows.append({"clave": "ratio_costo_construccion_sobre_venta_pct", "valor": None, "valor_rango": ratio["rango_supuesto_actual"], "unidad": "%",
                     "fecha_referencia": data["fecha_actualizacion"], "fuente": "Supuesto del proyecto", "url_fuente": None,
                     "origen_dato": ratio["origen_dato"], "validacion": ratio.get("validacion_mentor"), "notas": ratio.get("notas")})
    cost = data.get("costo_ampliacion_uf_m2") or {}
    if cost:
        rows.append({"clave": "costo_ampliacion_uf_m2", "valor": cost.get("valor"), "valor_rango": None, "unidad": "UF/m2",
                     "fecha_referencia": data["fecha_actualizacion"], "fuente": cost.get("fuente"), "url_fuente": cost.get("url_fuente"),
                     "origen_dato": cost["origen_dato"], "validacion": cost.get("validacion_mentor"), "notas": cost.get("notas")})
    return rows


def write(connection, bundle: dict) -> None:
    from psycopg.types.json import Jsonb

    db.apply_schema(connection)
    for table in TABLES:
        connection.execute(f"delete from {table}")
    with connection.cursor() as cursor:
        cursor.executemany(
            """insert into kb_fuente (id, comuna, capa, prioridad, agentes_destino, titulo, institucion, url_oficial, archivo_local,
               formato_origen, origen_dato, fecha_publicacion, ultima_modificacion, fecha_extraccion, vigencia, estado_extraccion,
               requiere_revision_humana, sha256, notas)
               values (%(id)s, %(comuna)s, %(capa)s, %(prioridad)s, %(agentes_destino)s, %(titulo)s, %(institucion)s, %(url_oficial)s,
               %(archivo_local)s, %(formato_origen)s, %(origen_dato)s, %(fecha_publicacion)s, %(ultima_modificacion)s,
               %(fecha_extraccion)s, %(vigencia)s, %(estado_extraccion)s, %(requiere_revision_humana)s, %(sha256)s, %(notas)s)""",
            [{"sha256": None, "prioridad": None, "agentes_destino": [], **source} for source in bundle["fuentes"]],
        )
        columns = ("pisos_max_base", "altura_max_base_m", "constructibilidad_max", "ocupacion_suelo_max",
                   "ocupacion_suelo_pisos_superiores", "subdivision_minima_m2")
        rules = []
        for rule in bundle["normas"]:
            row = {name: rule.get(name) for name in ("rule_id", "comuna", "zona", "origen_dato", "cita_exacta", "cita_textual_breve",
                                                    "pagina_pdf", "url_fuente", "source_id", "vigente_desde", *columns)}
            row["requiere_revision_humana"] = bool(rule.get("requiere_revision_humana"))
            row["detalle"] = Jsonb({key: value for key, value in rule.items() if key not in row and value not in (None, "")})
            rules.append(row)
        cursor.executemany(
            f"""insert into kb_norma_zona (rule_id, comuna, zona, origen_dato, cita_exacta, cita_textual_breve, pagina_pdf, url_fuente,
                source_id, vigente_desde, {', '.join(columns)}, requiere_revision_humana, detalle)
                values (%(rule_id)s, %(comuna)s, %(zona)s, %(origen_dato)s, %(cita_exacta)s, %(cita_textual_breve)s, %(pagina_pdf)s,
                %(url_fuente)s, %(source_id)s, %(vigente_desde)s, {', '.join(f'%({name})s' for name in columns)},
                %(requiere_revision_humana)s, %(detalle)s)""",
            rules,
        )
        cursor.executemany(
            """insert into kb_fragmento (id, source_id, comuna, articulo, titulo, pagina_pdf, texto)
               values (%(id)s, %(source_id)s, %(comuna)s, %(articulo)s, %(titulo)s, %(pagina_pdf)s, %(texto)s)""",
            bundle["fragmentos"],
        )
        cursor.executemany(
            """insert into kb_punto_referencia (id, comuna, tipo, descripcion, lat, lon, zona_prc, zona_verificada, fuente, url, origen_dato, notas)
               values (%(id)s, %(comuna)s, %(tipo)s, %(descripcion)s, %(lat)s, %(lon)s, %(zona_prc)s, %(zona_verificada)s, %(fuente)s,
               %(url)s, %(origen_dato)s, %(notas)s)""",
            [{**point, "lat": point["coordenadas"]["lat"], "lon": point["coordenadas"]["lon"],
              "fuente": point.get("verificado_en", {}).get("fuente"), "url": point.get("verificado_en", {}).get("url"),
              "zona_prc": point.get("zona_prc"), "zona_verificada": bool(point.get("zona_verificada")), "notas": point.get("notas")}
             for point in bundle["puntos"]],
        )
        cursor.executemany(
            """insert into kb_edificio (id, comuna, punto_referencia_id, nombre, direccion, lat, lon, distancia_m, metodo_distancia, pisos,
               pisos_fuente, destino, estado, precio_desde_proyecto_uf, superficies_publicadas, fuente_nombre, url_fuente, fecha_dato,
               origen_dato, notas)
               values (%(id)s, %(comuna)s, %(punto_referencia_id)s, %(nombre)s, %(direccion)s, %(lat)s, %(lon)s, %(distancia_al_predio_m)s,
               %(metodo_distancia)s, %(pisos)s, %(pisos_fuente)s, %(destino)s, %(estado)s, %(precio_desde_proyecto_uf)s,
               %(superficies_publicadas)s, %(fuente_nombre)s, %(url_fuente)s, %(fecha_dato)s, %(origen_dato)s, %(notas)s)""",
            [{"pisos": None, "pisos_fuente": None, "precio_desde_proyecto_uf": None, "superficies_publicadas": None, "notas": None,
              **building, "lat": (building.get("coordenadas") or {}).get("lat"), "lon": (building.get("coordenadas") or {}).get("lon")}
             for building in bundle["edificios"]],
        )
        cursor.executemany(
            """insert into kb_unidad (id, edificio_id, tipologia, precio_uf, tipo_precio, superficie_m2, tipo_superficie, superficie_total_m2,
               uf_por_m2, url_fuente, observacion)
               values (%(id)s, %(edificio_id)s, %(tipologia)s, %(precio_uf)s, %(tipo_precio)s, %(superficie_m2)s, %(tipo_superficie)s,
               %(superficie_total_m2)s, %(uf_por_m2)s, %(url_fuente)s, %(observacion)s)""",
            [{"tipologia": None, "superficie_total_m2": None, "url_fuente": None, "observacion": None, **unit} for unit in bundle["unidades"]],
        )
        cursor.executemany(
            """insert into kb_parametro (clave, valor, valor_rango, unidad, fecha_referencia, fuente, url_fuente, origen_dato, validacion, notas)
               values (%(clave)s, %(valor)s, %(valor_rango)s, %(unidad)s, %(fecha_referencia)s, %(fuente)s, %(url_fuente)s, %(origen_dato)s,
               %(validacion)s, %(notas)s)""",
            [{**row, "validacion": Jsonb(row["validacion"]) if row["validacion"] else None} for row in bundle["parametros"]],
        )


def summary(bundle: dict) -> str:
    return ", ".join(f"{key}: {len(value)}" for key, value in bundle.items())


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description="Carga la base de conocimiento local en Neon.")
    parser.add_argument("--dir", type=Path, default=DEFAULT_DIR, help="Carpeta de la base de conocimiento.")
    parser.add_argument("--dry-run", action="store_true", help="Valida y cuenta sin escribir en Neon.")
    args = parser.parse_args(argv)
    try:
        bundle = collect(args.dir)
    except (Invalid, FileNotFoundError, KeyError) as error:
        print(f"No se cargó nada: {error}", file=sys.stderr)
        return 1
    if args.dry_run:
        print("Validación correcta. " + summary(bundle))
        return 0
    try:
        with db.connect(direct=True) as connection:
            write(connection, bundle)
    except db.Unavailable as error:
        print(f"No se cargó nada: {error}", file=sys.stderr)
        return 1
    print("Base de conocimiento cargada en Neon. " + summary(bundle))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
