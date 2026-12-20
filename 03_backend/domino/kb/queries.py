"""Consultas de la base de conocimiento. Devuelven datos con su cita; la lógica de suficiencia es pura y probada aparte."""

from decimal import Decimal
import re
from statistics import median

from . import db

MIN_COMPARABLES = 3
MIN_UNITS_PER_BUILDING = 2
STOPWORDS = {
    "que", "qué", "cual", "cuál", "cuales", "cuáles", "cuanto", "cuánto", "cuantos", "cuántos", "cuanta", "cuánta", "como", "cómo",
    "para", "por", "con", "sin", "los", "las", "del", "una", "uno", "unos", "unas", "este", "esta", "según", "segun", "sobre",
    "ordenanza", "local", "exige", "exigen", "pide", "piden", "dice", "hay", "son", "puede", "pueden", "debe", "deben", "está",
}


def plain(value):
    """Decimal → int o float para que el JSON del agente sea estable."""
    if isinstance(value, Decimal):
        return int(value) if value == value.to_integral_value() else float(value)
    if isinstance(value, list):
        return [plain(item) for item in value]
    if isinstance(value, dict):
        return {key: plain(item) for key, item in value.items()}
    return value


def rows(sql: str, params: dict | None = None) -> list[dict]:
    with db.connect() as connection:
        return [plain(dict(row)) for row in connection.execute(sql, params or {}).fetchall()]


def zone_rules(comuna: str, zona: str) -> list[dict]:
    return rows(
        """select n.rule_id, n.comuna, n.zona, n.origen_dato, n.pisos_max_base, n.altura_max_base_m, n.constructibilidad_max,
                  n.ocupacion_suelo_max, n.ocupacion_suelo_pisos_superiores, n.subdivision_minima_m2, n.cita_exacta,
                  n.cita_textual_breve, n.pagina_pdf, n.url_fuente, n.vigente_desde, n.requiere_revision_humana, n.detalle,
                  f.titulo as fuente, f.vigencia, f.notas as nota_fuente
           from kb_norma_zona n join kb_fuente f on f.id = n.source_id
           where lower(n.comuna) = lower(%(comuna)s) and upper(n.zona) = upper(%(zona)s)
           order by n.rule_id""",
        {"comuna": comuna, "zona": zona},
    )


def pending_changes(comuna: str) -> list[dict]:
    return rows(
        """select id, titulo, url_oficial, notas from kb_fuente
           where lower(comuna) = lower(%(comuna)s) and vigencia = 'en_tramite' order by id""",
        {"comuna": comuna},
    )


def any_terms(consulta: str) -> str:
    """Convierte la pregunta en «palabra or palabra…» para que basten coincidencias parciales; el orden lo da la relevancia."""
    words = [word for word in re.findall(r"[\wáéíóúñü.]+", consulta.lower()) if len(word) > 2 and word not in STOPWORDS]
    return " or ".join(words) or consulta


def search_ordinance(consulta: str, comuna: str, limite: int) -> list[dict]:
    """Un resultado por artículo (los artículos largos tienen varios fragmentos), el más relevante primero."""
    found = fragments(any_terms(consulta), comuna, limite * 3)
    best: dict[str, dict] = {}
    for hit in found:
        best.setdefault(hit["articulo"], hit)
    return list(best.values())[:limite]


def fragments(consulta: str, comuna: str, limite: int) -> list[dict]:
    return rows(
        """select k.articulo, k.titulo, k.pagina_pdf, f.titulo as documento, f.url_oficial,
                  round(ts_rank(k.busqueda, q)::numeric, 4) as relevancia,
                  ts_headline('spanish', k.texto, q, 'MaxFragments=2, MaxWords=40, MinWords=15, StartSel=«, StopSel=»') as extracto
           from kb_fragmento k join kb_fuente f on f.id = k.source_id, websearch_to_tsquery('spanish', %(consulta)s) q
           where k.busqueda @@ q and lower(k.comuna) = lower(%(comuna)s)
           order by relevancia desc, k.pagina_pdf
           limit %(limite)s""",
        {"consulta": consulta, "comuna": comuna, "limite": limite},
    )


def surroundings(comuna: str) -> dict:
    points = rows(
        """select id, tipo, descripcion, lat, lon, zona_prc, zona_verificada, origen_dato from kb_punto_referencia
           where lower(comuna) = lower(%(comuna)s) order by id""", {"comuna": comuna})
    buildings = rows(
        """select id, nombre, direccion, distancia_m, metodo_distancia, pisos, destino, estado, precio_desde_proyecto_uf,
                  superficies_publicadas, fuente_nombre, url_fuente, fecha_dato::text as fecha_dato, origen_dato, notas
           from kb_edificio where lower(comuna) = lower(%(comuna)s) order by distancia_m, id""", {"comuna": comuna})
    units = rows(
        """select u.edificio_id, u.tipologia, u.precio_uf, u.tipo_precio, u.superficie_m2, u.tipo_superficie, u.superficie_total_m2,
                  u.uf_por_m2, u.observacion
           from kb_unidad u join kb_edificio e on e.id = u.edificio_id
           where lower(e.comuna) = lower(%(comuna)s) order by u.edificio_id, u.id""", {"comuna": comuna})
    for building in buildings:
        building["unidades"] = [{key: value for key, value in unit.items() if key != "edificio_id"}
                                for unit in units if unit["edificio_id"] == building["id"]]
    return {"punto_referencia": points[0] if points else None, "edificios": buildings}


def parameters() -> list[dict]:
    return rows(
        """select clave, valor, valor_rango, unidad, fecha_referencia::text as fecha_referencia, fuente, url_fuente, origen_dato,
                  validacion, notas from kb_parametro order by clave""")


def comparables(buildings: list[dict], radio_m: int) -> dict:
    """Regla de suficiencia: sin 3 edificios residenciales en venta con al menos 2 precios por unidad, no se estima valor de venta."""
    near = [b for b in buildings if b["distancia_m"] <= radio_m]
    priced = [b for b in near if b["destino"] == "residencial" and b["estado"] == "en_venta"
              and len(b.get("unidades", [])) >= MIN_UNITS_PER_BUILDING]
    enabled = len(priced) >= MIN_COMPARABLES
    result = {
        "radio_m": radio_m,
        "total_edificios": len(near),
        "residenciales_en_venta_con_precio": len(priced),
        "minimo_requerido_para_estimar_venta": MIN_COMPARABLES,
        "estimacion_valor_venta_habilitada": enabled,
    }
    if not enabled:
        result["alerta"] = (f"Dato insuficiente: hay {len(priced)} edificios residenciales en venta con precio por unidad "
                            f"y se necesitan {MIN_COMPARABLES}. No estimes valor de venta.")
        return result
    per_building = []
    for building in priced:
        values = [unit["uf_por_m2"] for unit in building["unidades"]]
        per_building.append({"edificio": building["nombre"], "distancia_m": building["distancia_m"], "unidades": len(values),
                             "uf_m2_mediana": round(median(values), 2)})
    every = [unit["uf_por_m2"] for building in priced for unit in building["unidades"]]
    result.update({
        "uf_m2_mediana_unidades": round(median(every), 2),
        "uf_m2_rango_unidades": [min(every), max(every)],
        "unidades_consideradas": len(every),
        "por_edificio": per_building,
        "advertencias": [
            "Son precios «desde» publicados por las inmobiliarias, no precios de cierre.",
            "UF/m² sobre superficie útil; algunos precios incluyen estacionamiento y bodega.",
        ],
    })
    return result
