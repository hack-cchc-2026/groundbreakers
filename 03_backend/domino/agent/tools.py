"""Herramientas del agente: los cálculos de dominio que el modelo puede pedir.

El modelo no calcula: decide qué consultar y explica. Cada herramienta llama a los
agentes de dominio de `03_backend/data/` (Match, Normativa, Costos y Plazos, Ingeniería) sobre el
caso simulado de Providencia (`mock_data.json`) y devuelve un JSON estable, con claves
ordenadas, para que la misma pregunta produzca la misma respuesta.
"""

from copy import deepcopy
from dataclasses import dataclass
from functools import lru_cache
import json
from pathlib import Path
import sys
from typing import Callable, Literal

from pydantic import BaseModel, ConfigDict, Field, ValidationError

ROOT = Path(__file__).resolve().parents[3]
if str(ROOT) not in sys.path:
    sys.path.append(str(ROOT))

from data.agente_match import cargar_datos, ejecutar_match  # noqa: E402
from data.agentes_dominio import comparar_alternativas, evaluar_todo  # noqa: E402
from data.agente_mercado import analizar_mercado, cargar_mercado, comunas_disponibles  # noqa: E402
from data.datos_reales import aplicar as aplicar_datos_reales, mercado_desde_foto, supuestos_mercado  # noqa: E402

AlternativeId = Literal["A", "B", "C", "D"]
Strategy = Literal["anticipar_acopio", "esperar_desvio"]


@lru_cache(maxsize=1)
def _case() -> dict:
    # Los datos reales de la base (norma, margen, UF) se aplican una vez; lo que ve el modelo no cambia
    # mientras coincidan con el caso, así que las respuestas grabadas siguen sirviendo.
    return aplicar_datos_reales(cargar_datos(), real_data())


def real_data() -> dict | None:
    from ..kb.snapshot import snapshot

    return snapshot()


def case() -> dict:
    return deepcopy(_case())


def dumps(value) -> str:
    return json.dumps(value, ensure_ascii=False, sort_keys=True)


class Args(BaseModel):
    model_config = ConfigDict(extra="forbid")


class NoArgs(Args):
    pass


class ScenarioArgs(Args):
    costo_acopio_uf: int = Field(
        default=0, ge=0, le=5000,
        description="Costo de acopio anticipado en UF. 0 si no se acopia. El caso conoce 300, 350 y 400 UF.",
    )
    estrategia: Strategy = Field(
        default="anticipar_acopio",
        description="Respuesta logística ante el cierre vial: anticipar y acopiar, o esperar el desvío.",
    )
    semanas_cierre: list[int] | None = Field(
        default=None,
        description="Semanas de obra con cierre vial. Omitir para usar el cierre conocido del caso; [] para evaluar sin cierre.",
    )
    incluir_plano_sanitario: bool = Field(
        default=True, description="False simula que falta el plano sanitario vigente.",
    )


class AlternativeArgs(ScenarioArgs):
    alternativa_id: AlternativeId = Field(description="Alternativa del caso: A, B, C o D.")


class MatchArgs(Args):
    incluir_plano_sanitario: bool = Field(default=True, description="False simula que falta el plano sanitario vigente.")


class MarketArgs(Args):
    comuna: str = Field(description="Comuna a analizar. Hay datos para Providencia, Ñuñoa y Las Condes.")
    alternativa_id: AlternativeId = Field(default="B", description="Alternativa del caso: A, B, C o D.")
    costo_acopio_uf: int = Field(default=0, ge=0, le=5000, description="Costo de acopio anticipado en UF, 0 si no se acopia.")


class ConfigurationArgs(Args):
    pisos: int = Field(ge=1, le=40, description="Número total de pisos de la configuración.")
    superficie_planta_m2: int = Field(ge=50, le=5000, description="Superficie de cada planta en m².")


def project_overview(_: NoArgs) -> dict:
    data = case()
    base, rules, money = data["linea_base"], data["reglas_oferta"], data["parametros_comerciales"]
    place, closure = data["ubicacion"], data["externalidad_cierre_vial"]
    return {
        "proyecto": {"id": data["project_id"], "nombre": data["nombre"], "comuna": place["comuna"], "zona": place["zona_prc"]},
        "linea_base": {
            "version": base["version"], "pisos": base["pisos"], "altura_m": base["altura_m"],
            "superficie_planta_m2": base["superficie_planta_m2"], "superficie_total_m2": base["superficie_total_m2"],
            "altura_entrepiso_m": base["altura_m"] / base["pisos"],
        },
        "solicitud_mandante": {
            "superficie_minima_adicional_m2": rules["superficie_minima_adicional_m2"],
            "plazo_max_semanas": rules["plazo_max_semanas"],
        },
        "condiciones_comerciales": {
            "precio_venta_uf": money["precio_venta_fijo_uf"],
            "margen_minimo_pct": money["margen_minimo_pct"],
            "costo_maximo_permitido_uf": money["costo_maximo_permitido_uf"],
        },
        "normativa": {
            **place["limite_base"], "fuente": place["norma_referencia"],
            "verificaciones_pendientes_si_crece_la_planta": place.get("verificaciones_urbanisticas_pendientes", []),
        },
        "alternativas": [
            {key: item[key] for key in (
                "id", "etiqueta", "pisos", "altura_m", "superficie_planta_m2",
                "superficie_adicional_m2", "costo_directo_uf", "plazo_semanas",
            )}
            for item in data["alternativas_ampliacion"]
        ],
        "cierre_vial_conocido": {
            "tramo": closure["tramo_afectado"], "ubicacion_confirmada": closure["ubicacion_confirmada"],
            "semanas_cierre": closure["semanas_cierre"], "semanas_entrega": closure["semanas_entrega"],
            "estrategias": closure["opciones_respuesta"],
            "costos_acopio_uf": [item["costo_acopio_uf"] for item in closure["escenarios_acopio"]],
            "fuente": closure["fuente"],
        },
        "origen_datos": "simulado",
    }


def evaluate_alternative(args: AlternativeArgs) -> dict:
    result = evaluar_todo(
        case(), alternativa_id=args.alternativa_id, costo_acopio_uf=args.costo_acopio_uf,
        semanas_cierre_override=args.semanas_cierre, incluir_plano_sanitario=args.incluir_plano_sanitario,
        estrategia=args.estrategia,
    )
    engineering = result["ingenieria"]
    return {
        "alternativa_id": result["alternativa_evaluada"],
        "superficie_adicional_m2": result["superficie_adicional_m2"],
        "cumple_superficie_solicitada": result["cumple_superficie_solicitada"],
        "normativa": {key: result["normativa"][key] for key in ("estado", "resumen", "detalle", "pendientes_urbanisticos", "fuente")},
        "costos_y_plazos": {
            key: value for key, value in result["costos_y_plazos"].items() if key not in ("agente", "alternativa_id")
        },
        "ingenieria": {
            "estado": engineering["estado"],
            "resumen": engineering.get("resumen"),
            "revision_estructural_pendiente": engineering.get("revision_estructural_pendiente"),
            "costo_excavacion_estado": engineering.get("costo_excavacion_estado"),
            "hallazgos_a_revisar": [
                {key: item.get(key) for key in ("id", "riesgo", "hallazgo", "partida_afectada", "sobrecosto_uf")}
                for item in engineering.get("hallazgos_a_revisar", [])
            ],
        },
        "origen_datos": "simulado",
    }


def compare_alternatives(args: ScenarioArgs) -> dict:
    result = comparar_alternativas(
        case(), costo_acopio_uf=args.costo_acopio_uf, semanas_cierre_override=args.semanas_cierre,
        incluir_plano_sanitario=args.incluir_plano_sanitario, estrategia=args.estrategia,
    )
    result.pop("project_id", None)
    result["origen_datos"] = "simulado"
    return result


def find_precedents(args: MatchArgs) -> dict:
    result = ejecutar_match(case(), incluir_plano_sanitario=args.incluir_plano_sanitario)
    return {
        "estado": result["estado"],
        "total_comparables": result.get("total_comparables"),
        "total_excluidos": result.get("total_excluidos"),
        "estadistica_historial": result.get("estadistica_historial"),
        "mensaje": result.get("mensaje") or result.get("motivo"),
        "comparables": [
            {key: item.get(key) for key in ("id", "obra", "riesgo", "hallazgo", "partida_afectada", "sobrecosto_uf")}
            for item in result.get("antecedentes_comparables", [])
        ],
        "excluidos": [
            {key: item.get(key) for key in ("id", "obra", "motivo_exclusion")}
            for item in result.get("casos_excluidos", [])
        ],
        "origen_datos": "simulado",
    }


@lru_cache(maxsize=1)
def _market() -> dict:
    """Comunas sintéticas, con las que tienen datos reales en la base reemplazadas por esos datos."""
    market = cargar_mercado()
    photo = real_data()
    if photo:
        market["supuestos"] = supuestos_mercado(photo, market["supuestos"])
        for index, item in enumerate(market["comunas"]):
            real = mercado_desde_foto(photo, item["comuna"], market["supuestos"])
            if real:
                market["comunas"][index] = real
    return market


def market_comunas() -> list[str]:
    return comunas_disponibles(_market())


def analyze_market(args: MarketArgs) -> dict:
    """Agente de Mercado: precios de venta, altura del entorno y topografía alrededor del predio."""
    data = case()
    cost = evaluar_todo(data, alternativa_id=args.alternativa_id,
                        costo_acopio_uf=args.costo_acopio_uf)["costos_y_plazos"]["costo_total_uf"]
    try:
        return analizar_mercado(data, deepcopy(_market()), args.comuna, args.alternativa_id, costo_total_uf=cost)
    except ValueError as error:
        return {"error": str(error)}


def check_configuration(args: ConfigurationArgs) -> dict:
    """Geometría y norma de una configuración nueva. No estima costo: eso requiere cotizar."""
    data = case()
    base, limit = data["linea_base"], data["ubicacion"]["limite_base"]
    floor_height = base["altura_m"] / base["pisos"]
    height = args.pisos * floor_height
    total = args.pisos * args.superficie_planta_m2
    extra = total - base["superficie_total_m2"]
    minimum = data["reglas_oferta"]["superficie_minima_adicional_m2"]
    known = next((
        item["id"] for item in data["alternativas_ampliacion"]
        if item["pisos"] == args.pisos and item["superficie_planta_m2"] == args.superficie_planta_m2
    ), None)
    problems = []
    if args.pisos > limit["pisos_max"]:
        problems.append(f"Excede {limit['pisos_max']} pisos de la referencia EA5.")
    if height > limit["altura_max_m"]:
        problems.append(f"Excede {limit['altura_max_m']} m de altura de la referencia EA5.")
    if extra < minimum:
        problems.append(f"Suma {extra} m², menos que los {minimum} m² pedidos.")
    return {
        "pisos": args.pisos,
        "superficie_planta_m2": args.superficie_planta_m2,
        "altura_m": height,
        "superficie_total_m2": total,
        "superficie_adicional_m2": extra,
        "cumple_referencia_ea5": args.pisos <= limit["pisos_max"] and height <= limit["altura_max_m"],
        "cumple_superficie_solicitada": extra >= minimum,
        "observaciones": problems,
        "pendientes_si_crece_la_planta": (
            data["ubicacion"].get("verificaciones_urbanisticas_pendientes", [])
            if args.superficie_planta_m2 > base["superficie_planta_m2"] else []
        ),
        "alternativa_existente": known,
        "costo": "sin estimar: una configuración nueva requiere cotización antes de ofertar",
        "origen_datos": "simulado",
    }


def supplier_drafts(_: NoArgs) -> dict:
    data = case()
    return {
        "borradores": [
            {key: item[key] for key in ("id", "asunto", "cuerpo", "campos_solicitados", "estado")}
            for item in data.get("borradores_consulta_proveedores", [])
        ],
        "partidas_pendientes": [
            {key: item[key] for key in ("id", "partida", "estado", "vigencia")}
            for item in data.get("partidas_cotizacion", []) if item["estado"] != "VIGENTE"
        ],
        "origen_datos": "simulado",
    }


Unit = Literal["UF", "día", "semana", "mes", "hora"]


class ComparisonArgs(Args):
    tema: Literal["Presupuesto", "Plazo"] = Field(description="Presupuesto si compara montos en UF; Plazo si compara tiempos.")
    requerido: float = Field(gt=0, description="Lo que se necesita: costo, cotización, demora o duración estimada.")
    disponible: float = Field(ge=0, description="Lo que hay: presupuesto, tope, límite, plazo o días disponibles.")
    unidad: Unit = Field(description="Unidad de ambas cifras. Si el texto mezcla unidades, no compares: faltan datos.")


def compare_figures(args: ComparisonArgs) -> dict:
    """Agente Costos y Plazos para cualquier partida: compara lo requerido con lo disponible."""
    difference = round(args.requerido - args.disponible, 3)
    plain = lambda value: int(value) if float(value).is_integer() else value  # noqa: E731
    return {
        "tema": args.tema, "unidad": args.unidad,
        "requerido": plain(args.requerido), "disponible": plain(args.disponible),
        "estado": "excede" if difference > 0 else "en_limite" if difference == 0 else "holgura",
        "exceso": plain(max(difference, 0)), "holgura": plain(max(-difference, 0)),
    }


# ---------------------------------------------------------------- base de conocimiento (Neon)

Comuna = Literal["Providencia"]


class ZoneArgs(Args):
    comuna: Comuna = Field(default="Providencia", description="Comuna del plan regulador. Hoy solo Providencia tiene datos reales.")
    zona: str = Field(default="EA5", min_length=2, max_length=12, description="Zona de edificación del PRC, por ejemplo EA5.")


class OrdinanceArgs(Args):
    consulta: str = Field(min_length=3, max_length=200, description="Qué buscar en la ordenanza: tema y palabras clave.")
    comuna: Comuna = Field(default="Providencia", description="Comuna de la ordenanza.")
    limite: int = Field(default=3, ge=1, le=5, description="Cuántos artículos devolver.")


class SurroundingsArgs(Args):
    comuna: Comuna = Field(default="Providencia", description="Comuna del entorno.")
    radio_m: int = Field(default=600, ge=100, le=600, description="Radio desde el punto de referencia, en metros (máximo 600).")


def knowledge(fetch: Callable[[], dict]) -> dict:
    """Las consultas a Neon fallan sin romper el bucle: el modelo recibe un error y no inventa el dato."""
    from ..kb import db

    try:
        return fetch()
    except db.Unavailable as error:
        return {"error": str(error), "disponible": False}
    except Exception as error:  # noqa: BLE001 - errores del driver o de red
        return {"error": f"La base de conocimiento no respondió ({type(error).__name__}).", "disponible": False}


def zone_norms(args: ZoneArgs) -> dict:
    from ..kb import queries

    def fetch() -> dict:
        rules = queries.zone_rules(args.comuna, args.zona)
        if not rules:
            return {"comuna": args.comuna, "zona": args.zona.upper(), "encontrada": False,
                    "detalle": "No hay normas cargadas para esa zona. No la supongas."}
        return {"comuna": args.comuna, "zona": args.zona.upper(), "encontrada": True, "reglas": rules,
                "modificaciones_en_tramite": queries.pending_changes(args.comuna),
                "advertencia": "La zona del predio no está verificada contra la lámina L2: no declares cumplimiento definitivo."}
    return knowledge(fetch)


def ordinance_search(args: OrdinanceArgs) -> dict:
    from ..kb import queries

    def fetch() -> dict:
        hits = queries.search_ordinance(args.consulta, args.comuna, args.limite)
        return {"consulta": args.consulta, "comuna": args.comuna, "resultados": hits,
                "detalle": None if hits else "La ordenanza no trae artículos para esa consulta."}
    return knowledge(fetch)


def surroundings_market(args: SurroundingsArgs) -> dict:
    from ..kb import queries

    def fetch() -> dict:
        data = queries.surroundings(args.comuna)
        return {"comuna": args.comuna, "punto_referencia": data["punto_referencia"],
                "suficiencia": queries.comparables(data["edificios"], args.radio_m),
                "edificios": [b for b in data["edificios"] if b["distancia_m"] <= args.radio_m]}
    return knowledge(fetch)


def demo_parameters(_: NoArgs) -> dict:
    from ..kb import queries

    return knowledge(lambda: {"parametros": queries.parameters(),
                              "nota": "Los parámetros con origen pendiente_validacion_mentor son supuestos: dilo al usarlos."})


@dataclass(frozen=True)
class Tool:
    name: str
    description: str
    args: type[Args]
    run: Callable[[Args], dict]

    def spec(self) -> dict:
        return function_spec(self.name, self.description, schema_of(self.args))

    def execute(self, raw: str | dict) -> dict:
        try:
            values = json.loads(raw) if isinstance(raw, str) else raw
            if values is None:
                values = {}
            return self.run(self.args.model_validate(values))
        except json.JSONDecodeError:
            return {"error": "Los argumentos no son JSON válido."}
        except ValidationError as error:
            return {"error": "Argumentos inválidos.", "detalle": compact_errors(error)}


def schema_of(model: type[BaseModel]) -> dict:
    schema = model.model_json_schema()
    schema.pop("title", None)
    for prop in schema.get("properties", {}).values():
        prop.pop("title", None)
    schema["additionalProperties"] = False
    return schema


def function_spec(name: str, description: str, parameters: dict) -> dict:
    return {"type": "function", "function": {"name": name, "description": description, "parameters": parameters}}


def compact_errors(error: ValidationError) -> list[str]:
    return [f"{'.'.join(str(part) for part in item['loc']) or 'raíz'}: {item['msg']}" for item in error.errors()]


TOOLS = {tool.name: tool for tool in (
    Tool(
        "consultar_caso",
        "Datos del proyecto: línea base, superficie pedida por el mandante, plazo máximo, precio y margen mínimo, "
        "límites normativos EA5, alternativas A–D con costo y plazo, y el cierre vial conocido. Úsala primero.",
        NoArgs, project_overview,
    ),
    Tool(
        "evaluar_alternativa",
        "Corre los agentes Normativa, Costos y Plazos e Ingeniería sobre una alternativa A–D en un escenario "
        "(costo de acopio, estrategia ante el cierre vial, semanas de cierre, plano sanitario). Devuelve margen, "
        "holgura, plazo total, semáforo, cumplimiento normativo y hallazgos sanitarios.",
        AlternativeArgs, evaluate_alternative,
    ),
    Tool(
        "comparar_alternativas",
        "Evalúa las cuatro alternativas en el mismo escenario y las separa en admisibles (ordenadas por margen), "
        "pendientes de evidencia y descartadas con sus motivos.",
        ScenarioArgs, compare_alternatives,
    ),
    Tool(
        "buscar_antecedentes",
        "Agente Match: proyectos históricos comparables, modificaciones sanitarias y sobrecosto medio. "
        "Indica si falta el plano sanitario o no hay historial.",
        MatchArgs, find_precedents,
    ),
    Tool(
        "verificar_configuracion",
        "Revisa una configuración nueva (pisos y superficie de planta) contra la referencia EA5 y la superficie "
        "pedida. No estima costo: una configuración nueva debe cotizarse.",
        ConfigurationArgs, check_configuration,
    ),
    Tool(
        "comparar_cifras",
        "Compara lo requerido con lo disponible para una partida (costo frente a presupuesto, o duración frente a "
        "plazo) y devuelve si excede, queda en el límite o tiene holgura, con la diferencia exacta. Úsala una vez "
        "por cada par de cifras comparables del texto.",
        ComparisonArgs, compare_figures,
    ),
    Tool(
        "analizar_mercado",
        "Agente de Mercado: precio de venta del m² nuevo en el entorno, altura de los edificios cercanos y pendiente "
        "del predio. Compara el precio del contrato con el valor de venta de la superficie nueva. Datos sintéticos.",
        MarketArgs, analyze_market,
    ),
    Tool(
        "borrador_consulta_proveedor",
        "Borradores de consulta a proveedores pendientes de aprobación humana y partidas sin cotización vigente.",
        NoArgs, supplier_drafts,
    ),
    Tool(
        "consultar_norma_zona",
        "Normas reales de una zona del plan regulador (pisos, altura, constructibilidad, ocupación de suelo, subdivisión) con "
        "artículo, cuadro y página de la ordenanza, incentivos y modificaciones en trámite. Fuente: base de conocimiento en Neon.",
        ZoneArgs, zone_norms,
    ),
    Tool(
        "buscar_ordenanza",
        "Busca en el texto de la ordenanza local y devuelve los artículos más relevantes con página y un extracto. "
        "Úsala para preguntas normativas que no cubre consultar_norma_zona (estacionamientos, antejardín, rasantes, usos).",
        OrdinanceArgs, ordinance_search,
    ),
    Tool(
        "comparables_entorno",
        "Edificios residenciales a 600 m o menos del punto de referencia con precios publicados en UF y m², y la regla de "
        "suficiencia: con menos de 3 edificios con precio por unidad no se estima valor de venta.",
        SurroundingsArgs, surroundings_market,
    ),
    Tool(
        "parametros_demo",
        "Valor de la UF a la fecha de la demo (SII) y supuestos de margen mínimo y costo sobre venta, marcados como pendientes "
        "de validar con un mentor.",
        NoArgs, demo_parameters,
    ),
)}
