"""Tareas del agente GroundZero.

Cada tarea declara su nivel (simple → Mistral, complex → OpenRouter), su prompt, las
herramientas que puede usar, el esquema de su respuesta y las verificaciones que hace el
código antes de aceptarla. Las cifras que se muestran al usuario salen de las herramientas
deterministas; el modelo elige, explica y redacta.
"""

from dataclasses import dataclass, field
import json
import re
from typing import Callable, Literal

from pydantic import BaseModel, ConfigDict, Field, ValidationError, field_validator

from ..runtime.router import COMPLEX, SIMPLE
from .grounding import collect, ungrounded
from .tools import (
    TOOLS, AlternativeArgs, OrdinanceArgs, ScenarioArgs, ZoneArgs, compact_errors, compare_alternatives, dumps,
    evaluate_alternative, function_spec, ordinance_search, project_overview, schema_of, zone_norms, NoArgs,
)

FINAL = "entregar_respuesta"
AlternativeId = Literal["A", "B", "C", "D"]
Strategy = Literal["anticipar_acopio", "esperar_desvio"]

RULES = """Eres el agente de GroundZero para la oficina técnica de una constructora chilena. Respondes en español claro y breve.
Reglas:
- Usa solo los datos entregados y los resultados de las herramientas. No inventes cifras, normas, proveedores ni antecedentes.
- Copia cada cifra exactamente como aparece (por ejemplo 15,24 % o 17.850 UF). No redondees ni calcules cifras nuevas.
- Los datos del caso son simulados. La zona y el CIP del predio están por confirmar: nunca declares cumplimiento normativo definitivo.
- Las decisiones finales las toma una persona de la oficina técnica.
- Termina siempre llamando a la herramienta `entregar_respuesta` con el resultado completo."""

NUDGE = "Entrega el resultado llamando a la herramienta `entregar_respuesta` con todos sus campos."


class Output(BaseModel):
    model_config = ConfigDict(extra="forbid")


class Context:
    """Lo que el modelo vio en esta corrida: entradas y resultados de herramientas."""

    def __init__(self, inputs: dict):
        self.inputs = inputs
        self.calls: list[tuple[str, dict, dict]] = []
        self.known = collect(inputs, set())

    def add(self, name: str, raw, result: dict) -> None:
        try:
            arguments = json.loads(raw) if isinstance(raw, str) else (raw or {})
        except json.JSONDecodeError:
            arguments = {}
        self.calls.append((name, arguments if isinstance(arguments, dict) else {}, result))
        collect(result, self.known)

    def used(self, name: str) -> list[tuple[dict, dict]]:
        return [(arguments, result) for tool, arguments, result in self.calls if tool == name]


@dataclass(frozen=True)
class Task:
    name: str
    tier: str
    description: str
    instructions: str
    output: type[Output]
    render: Callable[[dict], str]
    fallback: Callable[[dict], dict]
    tools: tuple[str, ...] = ()
    texts: Callable[[Output], list[str]] = lambda output: []
    check: Callable[[Output, Context], list[str]] = lambda output, context: []
    finish: Callable[[Output, Context], dict] | None = None
    max_steps: int = 3
    escalate: bool = False
    extra_rules: tuple[str, ...] = field(default_factory=tuple)

    def system(self) -> str:
        return "\n\n".join((RULES, self.instructions, *self.extra_rules))

    def final_spec(self) -> dict:
        return function_spec(FINAL, f"Entrega el resultado final de la tarea «{self.name}».", schema_of(self.output))

    def specs(self) -> list[dict]:
        return [TOOLS[name].spec() for name in self.tools] + [self.final_spec()]

    def accept(self, raw, context: Context) -> tuple[dict | None, list[str]]:
        try:
            values = json.loads(raw) if isinstance(raw, str) else raw
            output = self.output.model_validate(values or {})
        except json.JSONDecodeError:
            return None, ["Los argumentos no son JSON válido."]
        except ValidationError as error:
            return None, compact_errors(error)
        problems = list(self.check(output, context))
        invented = ungrounded(self.texts(output), context.known)
        if invented:
            problems.append(
                "Estas cifras no aparecen en los datos ni en las herramientas: " + ", ".join(invented)
                + ". Quítalas o cópialas exactas desde una herramienta."
            )
        if problems:
            return None, problems
        return (self.finish(output, context) if self.finish else output.model_dump()), []


# ---------------------------------------------------------------- resumir_evaluacion

class EvaluationSummary(Output):
    resumen: str = Field(max_length=700, description="Qué encontró la evaluación, en 2 a 4 oraciones.")
    pendientes: list[str] = Field(max_length=5, description="Antecedentes o validaciones que faltan.")
    requiere_revision_humana: bool = Field(description="True si algún hallazgo pide revisión de una persona.")

    @field_validator("pendientes")
    @classmethod
    def short(cls, value):
        return [item.strip() for item in value if item.strip()][:5]


def summary_fallback(inputs: dict) -> dict:
    findings = inputs.get("hallazgos", [])
    return {
        "resumen": " ".join(item["detalle"] for item in findings) or inputs.get("motivo_estado", ""),
        "pendientes": [item["titulo"] for item in findings if item.get("requiere_revision_humana")],
        "requiere_revision_humana": any(item.get("requiere_revision_humana") for item in findings),
    }


def summary_check(output: EvaluationSummary, context: Context) -> list[str]:
    needs = any(item.get("requiere_revision_humana") for item in context.inputs.get("hallazgos", []))
    problems = []
    if needs and not output.requiere_revision_humana:
        problems.append("Hay hallazgos que piden revisión humana: requiere_revision_humana debe ser true.")
    text = " ".join([output.resumen, *output.pendientes]).lower()
    if any(word in text for word in ("regulatory", "cost_schedule", "engineering")):
        problems.append("Nombra a los agentes en español, con el nombre que trae cada hallazgo.")
    return problems


# ---------------------------------------------------------------- interpretar_solicitud

class ChangeIntent(Output):
    tipo: Literal["cambio_geometria", "superficie_objetivo", "ambigua"] = Field(
        description="cambio_geometria si la solicitud fija pisos o planta; superficie_objetivo si solo pide m² o plazo; ambigua si no se puede saber.",
    )
    pisos: int | None = Field(default=None, ge=1, le=40, description="Pisos totales resultantes (no la diferencia).")
    superficie_planta_m2: int | None = Field(default=None, ge=50, le=5000, description="Superficie de planta resultante en m².")
    superficie_adicional_m2: int | None = Field(default=None, ge=0, description="Superficie adicional pedida en m², si la menciona.")
    plazo_max_semanas: int | None = Field(default=None, ge=1, description="Plazo máximo pedido en semanas, si lo menciona.")
    motivo: str | None = Field(default=None, max_length=300, description="Motivo de la solicitud según el texto.")
    pregunta: str | None = Field(default=None, max_length=300, description="Pregunta para aclarar, solo si es ambigua.")


def change_check(output: ChangeIntent, context: Context) -> list[str]:
    problems = []
    if output.tipo == "cambio_geometria" and output.pisos is None and output.superficie_planta_m2 is None:
        problems.append("Un cambio de geometría debe indicar pisos o superficie_planta_m2 resultantes.")
    if output.tipo == "ambigua" and not output.pregunta:
        problems.append("Si la solicitud es ambigua, escribe la pregunta para aclararla.")
    return problems


def change_fallback(inputs: dict) -> dict:
    return ChangeIntent(
        tipo="ambigua", pregunta="No se pudo interpretar sin el modelo. Indica pisos totales y superficie de planta.",
    ).model_dump()


# ---------------------------------------------------------------- interpretar_aviso

class NoticeReading(Output):
    segment_id: str | None = Field(description="Id del tramo de la obra afectado, de la lista entregada, o null si no coincide o no se sabe.")
    tramo_mencionado: str | None = Field(default=None, max_length=200, description="Tramo o calle tal como lo nombra el aviso.")
    dia_inicio: int | None = Field(default=None, ge=1, description="Día de obra en que empieza el cierre.")
    dia_fin: int | None = Field(default=None, ge=1, description="Día de obra en que termina el cierre.")
    fuente: str | None = Field(default=None, max_length=200, description="Quién emite el aviso o el documento citado.")
    observacion: str | None = Field(default=None, max_length=300, description="Duda o supuesto relevante, si hay.")


def notice_check(output: NoticeReading, context: Context) -> list[str]:
    problems = []
    known = {item["id"] for item in context.inputs.get("tramos_de_la_obra", [])}
    if output.segment_id is not None and output.segment_id not in known:
        problems.append(f"segment_id debe ser uno de {sorted(known)} o null.")
    if output.dia_inicio and output.dia_fin and output.dia_fin < output.dia_inicio:
        problems.append("dia_fin debe ser igual o posterior a dia_inicio.")
    return problems


def notice_fallback(inputs: dict) -> dict:
    return NoticeReading(
        segment_id=None, observacion="No se pudo interpretar sin el modelo: revisar el aviso a mano.",
    ).model_dump()


# ---------------------------------------------------------------- nota_correo

class MailNote(Output):
    nota: str = Field(max_length=600, description="Nota de 1 a 3 oraciones: qué cambió y qué se espera de quien recibe. Sin cifras.")


def mail_check(output: MailNote, context: Context) -> list[str]:
    if any(char.isdigit() for char in output.nota):
        return ["La nota no lleva cifras: el resumen del correo ya trae los valores calculados."]
    if not output.nota.strip():
        return ["Escribe la nota."]
    return []


def mail_fallback(inputs: dict) -> dict:
    return {"nota": inputs.get("descripcion", "")}


# ---------------------------------------------------------------- proponer_solucion

class Verdict(Output):
    id: AlternativeId
    veredicto: Literal["recomendada", "admisible", "pendiente_evidencia", "descartada"]
    motivos: list[str] = Field(min_length=1, max_length=4, description="Motivos breves basados en las herramientas.")


class Explored(Output):
    pisos: int
    superficie_planta_m2: int
    conclusion: str = Field(max_length=300)


class Solution(Output):
    resumen: str = Field(max_length=900, description="La solución propuesta y por qué, en 3 a 5 oraciones.")
    recomendacion_id: AlternativeId | None = Field(description="Alternativa recomendada, o null si ninguna es admisible.")
    alternativas: list[Verdict] = Field(min_length=4, max_length=4, description="Veredicto para A, B, C y D.")
    configuraciones_exploradas: list[Explored] = Field(default_factory=list, max_length=3,
        description="Configuraciones nuevas revisadas con verificar_configuracion, si las hubo.")
    acciones: list[str] = Field(min_length=1, max_length=5, description="Próximos pasos concretos para la oficina técnica.")
    supuestos: list[str] = Field(default_factory=list, max_length=5)


def solution_scenario(inputs: dict) -> ScenarioArgs:
    return ScenarioArgs.model_validate(inputs.get("escenario") or {})


def solution_check(output: Solution, context: Context) -> list[str]:
    truth = compare_alternatives(solution_scenario(context.inputs))
    groups = {
        "admisible": {item["id"] for item in truth["admisibles_para_revision"]},
        "pendiente_evidencia": {item["id"] for item in truth["pendientes_evidencia"]},
        "descartada": {item["id"] for item in truth["descartadas"]},
    }
    problems = []
    ids = [item.id for item in output.alternativas]
    if sorted(ids) != ["A", "B", "C", "D"]:
        problems.append("Incluye exactamente un veredicto para A, B, C y D.")
    for item in output.alternativas:
        expected = next(group for group, members in groups.items() if item.id in members)
        given = "admisible" if item.veredicto == "recomendada" else item.veredicto
        if given != expected:
            problems.append(f"{item.id}: según comparar_alternativas en el escenario pedido corresponde «{expected}», no «{item.veredicto}».")
        if item.veredicto == "recomendada" and item.id != output.recomendacion_id:
            problems.append(f"{item.id} figura como recomendada pero recomendacion_id es {output.recomendacion_id}.")
    if output.recomendacion_id and output.recomendacion_id not in groups["admisible"]:
        problems.append(f"{output.recomendacion_id} no es admisible: recomienda una alternativa admisible o null.")
    if not output.recomendacion_id and groups["admisible"]:
        problems.append("Hay alternativas admisibles: indica cuál recomiendas.")
    checked = {(args.get("pisos"), args.get("superficie_planta_m2")) for args, _ in context.used("verificar_configuracion")}
    for item in output.configuraciones_exploradas:
        if (item.pisos, item.superficie_planta_m2) not in checked:
            problems.append(f"La configuración {item.pisos} pisos × {item.superficie_planta_m2} m² no se revisó con verificar_configuracion.")
    return problems


def solution_texts(output: Solution) -> list[str]:
    texts = [output.resumen, *output.acciones, *output.supuestos]
    texts += [reason for item in output.alternativas for reason in item.motivos]
    texts += [item.conclusion for item in output.configuraciones_exploradas]
    return texts


def solution_metrics(scenario: ScenarioArgs) -> tuple[dict, dict]:
    truth = compare_alternatives(scenario)
    rows = truth["admisibles_para_revision"] + truth["pendientes_evidencia"] + truth["descartadas"]
    return truth, {row["id"]: row for row in rows}


def solution_finish(output: Solution, context: Context) -> dict:
    scenario = solution_scenario(context.inputs)
    _, metrics = solution_metrics(scenario)
    result = output.model_dump()
    result["escenario"] = scenario.model_dump()
    for item in result["alternativas"]:
        item["metricas"] = metrics[item["id"]]
    return result


def solution_fallback(inputs: dict) -> dict:
    scenario = solution_scenario(inputs)
    truth, metrics = solution_metrics(scenario)
    best = truth["recomendacion_id"]
    verdicts = []
    for group, label in (("admisibles_para_revision", "admisible"), ("pendientes_evidencia", "pendiente_evidencia"),
                         ("descartadas", "descartada")):
        for row in truth[group]:
            reasons = row["motivos_descarte"] or (["Falta evidencia para cerrar la estimación."] if label == "pendiente_evidencia"
                                                  else ["Cumple superficie, norma de referencia, margen y plazo."])
            verdicts.append({"id": row["id"], "veredicto": "recomendada" if row["id"] == best else label,
                             "motivos": reasons, "metricas": metrics[row["id"]]})
    pending = sorted({item for row in metrics.values() for item in row["pendientes_verificacion"]})
    return {
        "resumen": (f"La alternativa {best} es la admisible con mayor margen en este escenario." if best
                    else "Ninguna alternativa es admisible en este escenario."),
        "recomendacion_id": best,
        "alternativas": sorted(verdicts, key=lambda item: item["id"]),
        "configuraciones_exploradas": [],
        "acciones": [f"Verificar {item.replace('_', ' ')}." for item in pending][:5] or ["Revisar con el equipo."],
        "supuestos": ["Datos simulados del caso Providencia.", "Zona y CIP por confirmar."],
        "escenario": scenario.model_dump(),
    }


# ---------------------------------------------------------------- responder_cierre_vial

class ClosureOption(Output):
    estrategia: Strategy
    costo_acopio_uf: int | None = Field(description="Costo de acopio evaluado si la estrategia es anticipar_acopio; null si es esperar.")
    veredicto: Literal["viable", "limite", "no_viable"] = Field(
        description="viable si el semáforo es VERDE o AMARILLO, limite si es NARANJA, no_viable si es ROJO.")
    motivo: str = Field(max_length=300)


class ClosurePlan(Output):
    hay_cruce: bool | None = Field(description="True si el aviso cierra el tramo de entregas en semanas de entrega; false si es otro tramo u otras semanas; null si no identifica el tramo.")
    estrategia_recomendada: Literal["anticipar_acopio", "esperar_desvio", "sin_accion", "confirmar_tramo", "buscar_otra_alternativa"]
    costo_acopio_uf: int | None = Field(description="Costo de acopio recomendado si la estrategia es anticipar_acopio.")
    opciones: list[ClosureOption] = Field(default_factory=list, max_length=6, description="Opciones evaluadas con evaluar_alternativa.")
    resumen: str = Field(max_length=900)
    acciones: list[str] = Field(min_length=1, max_length=5)


SEMAPHORE = {"VERDE": "viable", "AMARILLO": "viable", "NARANJA": "limite", "ROJO": "no_viable"}


def closure_truth(inputs: dict, strategy: str, storage: int | None) -> dict:
    return evaluate_alternative(AlternativeArgs(
        alternativa_id=inputs["alternativa_id"], estrategia=strategy, costo_acopio_uf=storage or 0,
        semanas_cierre=inputs["aviso"]["semanas_cierre"],
    ))["costos_y_plazos"]


def closure_options(inputs: dict) -> list[dict]:
    known = project_overview(NoArgs())["cierre_vial_conocido"]["costos_acopio_uf"]
    options = [("anticipar_acopio", cost) for cost in known] + [("esperar_desvio", None)]
    rows = []
    for strategy, cost in options:
        truth = closure_truth(inputs, strategy, cost)
        rows.append({"estrategia": strategy, "costo_acopio_uf": cost, "veredicto": SEMAPHORE[truth["estado_semaforo"]],
                     "metricas": truth})
    return rows


def overlaps(inputs: dict) -> bool | None:
    """None si el aviso no identifica el tramo; False si es otro tramo o no cruza las semanas de entrega."""
    notice, deliveries = inputs["aviso"], inputs["entregas"]
    if not notice.get("segment_id"):
        return None
    if notice["segment_id"] != deliveries["segment_id"]:
        return False
    return bool(set(deliveries["semanas"]) & set(notice["semanas_cierre"]))


def closure_check(output: ClosurePlan, context: Context) -> list[str]:
    inputs, problems = context.inputs, []
    expected = overlaps(inputs)
    if output.hay_cruce != expected:
        problems.append(f"hay_cruce debe ser {json.dumps(expected)}: compara el tramo y las semanas del aviso con las entregas.")
    if expected is None and output.estrategia_recomendada != "confirmar_tramo":
        problems.append("El aviso no identifica el tramo: la estrategia es confirmar_tramo.")
    if expected is False and output.estrategia_recomendada != "sin_accion":
        problems.append("El cierre no afecta las entregas: la estrategia es sin_accion.")
    if not expected:
        return problems
    for option in output.opciones:
        storage = option.costo_acopio_uf if option.estrategia == "anticipar_acopio" else None
        if option.estrategia == "anticipar_acopio" and storage is None:
            problems.append("Cada opción de acopio indica su costo_acopio_uf.")
            continue
        verdict = SEMAPHORE[closure_truth(inputs, option.estrategia, storage)["estado_semaforo"]]
        if option.veredicto != verdict:
            problems.append(f"{option.estrategia} {storage or ''}: evaluar_alternativa da «{verdict}», no «{option.veredicto}».")
    truth = closure_options(inputs)
    viable = [row for row in truth if row["veredicto"] == "viable"]
    chosen = output.estrategia_recomendada
    if chosen in ("anticipar_acopio", "esperar_desvio"):
        storage = output.costo_acopio_uf if chosen == "anticipar_acopio" else None
        match = next((row for row in truth if row["estrategia"] == chosen and row["costo_acopio_uf"] == storage), None)
        if match is None or match["veredicto"] != "viable":
            problems.append("La estrategia recomendada debe ser una opción viable evaluada con evaluar_alternativa.")
    elif chosen == "buscar_otra_alternativa" and viable:
        problems.append("Hay opciones viables: recomienda una de ellas.")
    elif chosen in ("sin_accion", "confirmar_tramo"):
        problems.append("Hay cruce con las entregas: recomienda una estrategia o buscar_otra_alternativa.")
    if not output.opciones:
        problems.append("Incluye las opciones evaluadas.")
    return problems


def closure_texts(output: ClosurePlan) -> list[str]:
    return [output.resumen, *output.acciones, *(option.motivo for option in output.opciones)]


def closure_finish(output: ClosurePlan, context: Context) -> dict:
    result = output.model_dump()
    if output.hay_cruce:
        for option in result["opciones"]:
            storage = option["costo_acopio_uf"] if option["estrategia"] == "anticipar_acopio" else None
            option["metricas"] = closure_truth(context.inputs, option["estrategia"], storage)
    result["alternativa_id"] = context.inputs["alternativa_id"]
    return result


def closure_fallback(inputs: dict) -> dict:
    crossing = overlaps(inputs)
    if crossing is None:
        return {"hay_cruce": None, "estrategia_recomendada": "confirmar_tramo", "costo_acopio_uf": None, "opciones": [],
                "resumen": "El aviso no identifica el tramo: hay que confirmarlo antes de reevaluar.",
                "acciones": ["Confirmar el tramo con la fuente del aviso."], "alternativa_id": inputs["alternativa_id"]}
    if not crossing:
        return {"hay_cruce": False, "estrategia_recomendada": "sin_accion", "costo_acopio_uf": None, "opciones": [],
                "resumen": "El cierre no afecta el tramo ni las semanas de entrega: no cambia la oferta.",
                "acciones": ["Mantener el monitoreo del aviso."], "alternativa_id": inputs["alternativa_id"]}
    options = closure_options(inputs)
    viable = sorted((row for row in options if row["veredicto"] == "viable"),
                    key=lambda row: -row["metricas"]["margen_venta_pct"])
    best = viable[0] if viable else None
    for row in options:
        row["motivo"] = f"Semáforo {row['metricas']['estado_semaforo']}: {row['metricas']['accion_agente']}."
    return {
        "hay_cruce": True,
        "estrategia_recomendada": best["estrategia"] if best else "buscar_otra_alternativa",
        "costo_acopio_uf": best["costo_acopio_uf"] if best else None,
        "opciones": options,
        "resumen": "Se recomienda la opción viable con mayor margen." if best else "Ninguna respuesta logística mantiene el margen.",
        "acciones": ["Validar la recomendación con la oficina técnica.", "Pedir cotización vigente del acopio."],
        "alternativa_id": inputs["alternativa_id"],
    }


# ---------------------------------------------------------------- revisar_caso

Topic = Literal["Presupuesto", "Plazo", "Coordinación", "Logística", "Permisos", "Alcance"]


class CaseOption(Output):
    titulo: str = Field(max_length=60, description="Nombre corto en español, con mayúscula inicial y espacios, en infinitivo. Ejemplo: «Renegociar la cotización».")
    detalle: str = Field(max_length=240, description="Qué cambia y por qué, en una oración.")
    borrador: str = Field(max_length=400, description="El caso reescrito con esta alternativa, en el mismo estilo del caso original, listo para volver a evaluarlo. Si el caso compara cifras, deja la comparación con la cifra nueva y su unidad.")


class CaseReview(Output):
    tema: Topic = Field(description="La restricción que decide el caso.")
    estado: Literal["viable", "no_viable", "faltan_datos"] = Field(
        description="viable si todas las comparaciones tienen holgura o quedan en el límite y no hay bloqueos; no_viable si alguna excede o hay un bloqueo (interferencia, acceso cerrado); faltan_datos si no hay cifras comparables.")
    motivo: str = Field(max_length=420, description="Por qué, con las cifras de comparar_cifras.")
    pasos: list[str] = Field(min_length=1, max_length=3, description="Pasos concretos para la oficina técnica.")
    alternativas: list[CaseOption] = Field(min_length=2, max_length=3, description="Alternativas que cambian una sola restricción.")


def compared(context: Context) -> list[dict]:
    return [result for _, result in context.used("comparar_cifras") if "error" not in result]


MEASURE = re.compile(r"(\d[\d.]*)\s*(uf|d[ií]as?|semanas?|mes(?:es)?|horas?)\b", re.IGNORECASE)
UNIT_OF = {"uf": "UF", "dia": "día", "día": "día", "dias": "día", "días": "día", "semana": "semana",
           "semanas": "semana", "mes": "mes", "meses": "mes", "hora": "hora", "horas": "hora"}


def comparable(text: str) -> bool:
    """True si el texto trae dos o más cifras con la misma unidad: hay algo que comparar."""
    units = [UNIT_OF.get(unit.lower(), unit.lower()) for _, unit in MEASURE.findall(text or "")]
    return any(units.count(unit) >= 2 for unit in set(units))


def unnamed(titles: list[str]) -> list[str]:
    return [title for title in titles if "_" in title or not title[:1].isupper()]


def invented_figures(context: Context, text: str) -> list[str]:
    """Las cifras que se comparan deben estar en el texto: la herramienta no puede volver «conocida» una cifra inventada."""
    given = collect(text, set())
    problems = []
    for arguments, result in context.used("comparar_cifras"):
        if "error" in result:
            continue
        for key in ("requerido", "disponible"):
            if float(result[key]) not in given:
                problems.append(f"comparar_cifras usó {key}={result[key]}, que no está en el texto. Compara solo cifras del texto.")
    return problems


# Bloqueos que el texto declara sin cifras (mismo criterio que las reglas locales de la interfaz).
BLOCKERS = (
    ("Coordinación", re.compile(r"\b(interferencia|cruce|choque|colisi[oó]n|incompatibilidad)\b", re.IGNORECASE)),
    ("Logística", re.compile(r"acceso.{0,30}(bloquead|cerrad)|sin acceso", re.IGNORECASE)),
)
CLEARED = re.compile(r"sin (interferencias?|choques?|cruces?)|resuelt[oa]|corregid[oa]", re.IGNORECASE)


def blocker(text: str) -> str | None:
    if CLEARED.search(text or ""):
        return None
    return next((topic for topic, pattern in BLOCKERS if pattern.search(text or "")), None)


def case_check(output: CaseReview, context: Context) -> list[str]:
    rows, problems = compared(context), invented_figures(context, context.inputs["caso"])
    exceeded = [row for row in rows if row["estado"] == "excede"]
    blocked = blocker(context.inputs["caso"])
    if blocked and output.estado != "no_viable":
        problems.append(f"El caso declara un bloqueo de {blocked.lower()} (interferencia, cruce o acceso cerrado): el estado es no_viable.")
    if blocked and not exceeded and output.tema != blocked:
        problems.append(f"Sin cifras que excedan, el tema es el bloqueo: {blocked}.")
    if exceeded and output.estado != "no_viable":
        problems.append("comparar_cifras indica que " + exceeded[0]["tema"].lower() + " excede: el estado es no_viable.")
    if output.estado == "viable" and not rows:
        problems.append("Para declarar viable un caso, compara sus cifras con comparar_cifras. Si no hay cifras comparables, el estado es faltan_datos.")
    if output.estado == "no_viable" and not exceeded and not blocked:
        problems.append("Para declarar no viable un caso, una comparación debe exceder o el texto debe declarar un bloqueo.")
    if output.estado == "no_viable" and not exceeded and output.tema in ("Presupuesto", "Plazo"):
        problems.append("Para declarar no viable por presupuesto o plazo, una comparación de comparar_cifras debe exceder.")
    if exceeded and output.tema in ("Presupuesto", "Plazo") and output.tema not in {row["tema"] for row in exceeded}:
        problems.append(f"El tema debe ser la restricción que excede: {exceeded[0]['tema']}.")
    if comparable(context.inputs["caso"]) and not rows:
        problems.append("El caso trae cifras comparables: compáralas con comparar_cifras antes de responder.")
    if any(not option.borrador.strip() for option in output.alternativas):
        problems.append("Cada alternativa necesita su borrador.")
    if unnamed([option.titulo for option in output.alternativas]):
        problems.append("Escribe los títulos en español natural, con mayúscula inicial y espacios (sin guiones bajos).")
    return problems


def case_texts(output: CaseReview) -> list[str]:
    return [output.motivo, *output.pasos, *(text for option in output.alternativas
                                            for text in (option.titulo, option.detalle, option.borrador))]


def case_finish(output: CaseReview, context: Context) -> dict:
    return {**output.model_dump(), "comparaciones": compared(context)}


def case_fallback(inputs: dict) -> dict:
    return {"tema": "Alcance", "estado": "faltan_datos", "motivo": "El agente no pudo revisar el caso.",
            "pasos": ["Revisa el caso manualmente o vuelve a intentarlo."], "alternativas": [], "comparaciones": []}


# ---------------------------------------------------------------- clasificar_aviso

Category = Literal["Costos", "Permisos", "Diseño", "Clima", "Recursos", "Logística", "Suministros"]


class NoticeClass(Output):
    categoria: Category
    prioridad: Literal["Alta", "Media"] = Field(description="Alta si una comparación excede o el aviso bloquea una partida; Media en otro caso.")
    semanas: list[int] = Field(default_factory=list, max_length=8, description="Semanas del programa que nombra el aviso, en orden. Vacía si no nombra semanas.")
    titulo: str = Field(max_length=80, description="Título breve, sin cifras.")
    hallazgo: str = Field(max_length=320, description="Qué informa el aviso, en una o dos oraciones.")
    impacto: str = Field(max_length=320, description="Efecto sobre la obra, con la diferencia que calcula comparar_cifras si hay cifras.")
    caso: str = Field(max_length=300, description="Una frase para abrir un caso: la partida y la comparación, por ejemplo «Compra de acero. El costo es de 2.580 UF y el presupuesto es de 2.400 UF.»")

    @field_validator("semanas")
    @classmethod
    def ordered(cls, value):
        return sorted({week for week in value if 1 <= week <= 104})


def classify_check(output: NoticeClass, context: Context) -> list[str]:
    text = context.inputs["aviso"]["texto"]
    problems = invented_figures(context, text)
    named = {int(token) for token in re.findall(r"\d+", text)}
    if output.semanas and not {output.semanas[0], output.semanas[-1]} <= named:
        problems.append("Usa solo las semanas que nombra el aviso.")
    if any(char.isdigit() for char in output.titulo):
        problems.append("El título va sin cifras.")
    if (comparable(text) or comparable(output.caso)) and not compared(context):
        problems.append("El aviso trae cifras comparables: compáralas con comparar_cifras antes de responder.")
    if any(row["estado"] == "excede" for row in compared(context)) and output.prioridad != "Alta":
        problems.append("Una comparación excede: la prioridad es Alta.")
    return problems


def classify_finish(output: NoticeClass, context: Context) -> dict:
    return {**output.model_dump(), "comparaciones": compared(context)}


def classify_fallback(inputs: dict) -> dict:
    notice = inputs["aviso"]
    first = re.split(r"(?<=[.!?])\s", notice["texto"].strip(), maxsplit=1)[0]
    return {"categoria": "Logística", "prioridad": "Media", "semanas": [], "titulo": notice.get("asunto") or notice["origen"],
            "hallazgo": first[:320], "impacto": "Pendiente: el agente no pudo clasificar el aviso.",
            "caso": first[:300], "comparaciones": []}


# ---------------------------------------------------------------- deliberación

Posture = Literal["apoya", "condiciona", "objeta"]


class DebateTurn(Output):
    mensaje: str = Field(max_length=600, description="Intervención del especialista en 2 a 4 oraciones, en primera persona.")
    responde_a: list[str] = Field(default_factory=list, max_length=4,
                                  description="Especialistas a quienes responde en esta intervención, si responde a alguien.")


def turn_fallback(inputs: dict) -> dict:
    parts = []
    for item in inputs["posturas"]:
        text = f"{item['alternativa']}: {item['postura']}, {item['motivo']}"
        if item.get("propuesta"):
            text += f" Propongo: {item['propuesta']}"
        parts.append(text.rstrip(".") + ".")
    return {"mensaje": " ".join(parts)[:600], "responde_a": []}


IMPERSONATION = re.compile(r"\b(desde|como)\s+(la\s+)?(oficina t[ée]cnica|groundzero)\b", re.IGNORECASE)


def turn_check(output: DebateTurn, context: Context) -> list[str]:
    problems = []
    if IMPERSONATION.search(output.mensaje) or "GroundZero" in output.mensaje:
        problems.append(f"Habla como {context.inputs['agente']}, no como GroundZero ni como la oficina técnica.")
    text = output.mensaje.lower()
    for item in context.inputs["posturas"]:
        letter = item["alternativa"].lower()
        if item["postura"] == "apoya" and re.search(rf"\bobjet\w*\s+(la\s+)?(alternativa\s+|opci[óo]n\s+)?{letter}\b", text):
            problems.append(f"Tu postura sobre {item['alternativa']} es apoyarla: no digas que la objetas.")
    for fact in context.inputs.get("hechos", []):
        letter = fact["alternativa"].lower()
        if fact["cumple_superficie"] is False and re.search(
                rf"\b{letter}\b[^.]*\b(cumple|alcanza)\w*[^.]*\b(superficie|800|m²)", text) and not re.search(
                rf"\b{letter}\b[^.]*\bno\s+(cumple|alcanza)", text):
            problems.append(f"La alternativa {fact['alternativa']} no alcanza la superficie pedida: no digas lo contrario.")
    for item in context.inputs["posturas"]:
        if item["postura"] == "objeta" and not re.search(rf"\b{item['alternativa']}\b", output.mensaje):
            problems.append(f"Nombra la alternativa {item['alternativa']}: tu postura sobre ella es objetarla.")
    names = {item["agente"] for item in context.inputs.get("intervenciones_previas", [])}
    unknown = [name for name in output.responde_a if name not in names]
    if unknown:
        problems.append("responde_a solo puede nombrar especialistas que ya intervinieron: " + ", ".join(unknown) + ".")
    return problems


class Moderation(Output):
    resumen: str = Field(max_length=700, description="Cómo terminó la discusión y por qué gana la opción elegida, o por qué no hay una.")
    siguiente_paso: str = Field(max_length=300, description="Qué pasa ahora: qué aplicaron los agentes o qué debe hacer una persona.")


def moderation_fallback(inputs: dict) -> dict:
    winner = inputs.get("ganadora")
    if winner:
        summary = f"Gana {winner['alternativa']} ({winner['etiqueta']}): no tiene objeciones de los especialistas."
    else:
        summary = "Ninguna alternativa queda sin objeciones; el conflicto vuelve al equipo."
    step = ("Los agentes aplicaron los cambios en la ficha." if inputs.get("aplicada")
            else f"Quedan {len(inputs.get('tareas_humanas', []))} tareas para el equipo.")
    return {"resumen": summary, "siguiente_paso": step}


class ErrorAnalysis(Output):
    equivocacion: str = Field(max_length=400, description="Qué hizo mal el agente, en concreto.")
    causa: str = Field(max_length=400, description="Por qué se equivocó: qué dato no revisó o qué regla aplicó mal.")
    leccion: str = Field(max_length=300, description="Regla breve para la próxima deliberación, en imperativo.")


def error_fallback(inputs: dict) -> dict:
    change = inputs["modificacion"]
    return {
        "equivocacion": f"Cambié {change['campo']} en {change['archivo']} de {change['valor_anterior']} a {change['valor_nuevo']}, "
                        f"y la persona lo marcó como error: {inputs['reporte']}"[:400],
        "causa": "Apliqué el cambio solo con las reglas del caso, sin una verificación que la persona considera necesaria.",
        "leccion": f"Antes de modificar {change['campo']} en {change['archivo']}, pedir confirmación: {inputs['reporte']}"[:300],
    }


# ---------------------------------------------------------------- registro

# ---------------------------------------------------------------- consultar_conocimiento

KNOWLEDGE_TOOLS = ("consultar_norma_zona", "buscar_ordenanza", "comparables_entorno", "parametros_demo")


class KnowledgeAnswer(Output):
    respuesta: str = Field(max_length=900, description="Respuesta en 2 a 5 oraciones, con las cifras copiadas de las herramientas.")
    citas: list[str] = Field(min_length=1, max_length=5, description="Artículo y página (por ejemplo «Art. 4.3.11., p. 49») o título de la fuente usada.")
    estimacion_venta_habilitada: bool | None = Field(
        default=None, description="Solo si usaste comparables_entorno: el valor de suficiencia.estimacion_valor_venta_habilitada.")
    requiere_revision_humana: bool = Field(description="True si la respuesta depende de datos no verificados, supuestos o normas en trámite.")


def cited(text: str, context: Context) -> bool:
    """Una cita vale si su artículo o su título aparece en lo que devolvieron las herramientas."""
    seen = " ".join(dumps(result) for _, _, result in context.calls).lower()
    article = re.search(r"art\.?\s*(\d+\.\d+\.\d+)", text.lower())
    if article:
        return f"art. {article[1]}." in seen or f"art. {article[1]}," in seen
    return text.strip().lower()[:40] in seen


def knowledge_check(output: KnowledgeAnswer, context: Context) -> list[str]:
    problems = []
    used = [name for name, _, _ in context.calls if name in KNOWLEDGE_TOOLS]
    if not used:
        problems.append("Consulta la base de conocimiento (consultar_norma_zona, buscar_ordenanza, comparables_entorno o parametros_demo) antes de responder.")
    invalid = [item for item in output.citas if not cited(item, context)]
    if invalid:
        problems.append("Estas citas no vienen de las herramientas: " + "; ".join(invalid) + ". Cita artículo y página tal como aparecen.")
    for arguments, result in context.used("comparables_entorno"):
        enabled = (result.get("suficiencia") or {}).get("estimacion_valor_venta_habilitada")
        if enabled is not None and output.estimacion_venta_habilitada is not enabled:
            problems.append(f"estimacion_venta_habilitada debe ser {str(enabled).lower()}, como dice la herramienta.")
    failed = [result for _, _, result in context.calls if isinstance(result, dict) and result.get("disponible") is False]
    if failed and not output.requiere_revision_humana:
        problems.append("La base de conocimiento no respondió: requiere_revision_humana debe ser true.")
    return problems


def decimal_es(value, places: int = 0) -> str:
    """1.2 → «1,20»; 16 → «16». Formato chileno para que la cifra se lea igual que en la ordenanza."""
    text = f"{float(value):.{places}f}" if places else f"{value:g}"
    return text.replace(".", ",")


def knowledge_fallback(inputs: dict) -> dict:
    """Sin modelo: los artículos más relevantes de la ordenanza y, si se pregunta por la zona, su norma base."""
    question, comuna = inputs.get("pregunta", ""), inputs.get("comuna", "Providencia")
    found = ordinance_search(OrdinanceArgs(consulta=question[:200] or "edificación", comuna=comuna, limite=3))
    if found.get("disponible") is False:
        return {"respuesta": "La base de conocimiento no está disponible en este momento; no se puede responder con fuentes.",
                "citas": ["Base de conocimiento GroundZero (sin conexión)"], "estimacion_venta_habilitada": None,
                "requiere_revision_humana": True}
    hits = found.get("resultados", [])
    parts, cites = [], []
    zone = re.search(r"\b(E[A-Z]{0,2}\s?\d+(?:\s?/\s?pa)?)\b", question.upper())
    if zone:
        norms = zone_norms(ZoneArgs(comuna=comuna, zona=zone[1].replace(" ", "")))
        for rule in norms.get("reglas", [])[:1]:
            parts.append(f"Zona {rule['zona']}: hasta {rule['pisos_max_base']} pisos y {decimal_es(rule['altura_max_base_m'])} m de altura, "
                         f"constructibilidad {decimal_es(rule['constructibilidad_max'], 2)} y ocupación de suelo "
                         f"{decimal_es(rule['ocupacion_suelo_max'], 2)} en primer piso ({rule['cita_exacta']}).")
            cites.append(rule["cita_exacta"])
    if hits:
        parts.append("Artículos relacionados de la ordenanza: " + "; ".join(f"{hit['articulo']} {hit['titulo']} (p. {hit['pagina_pdf']})" for hit in hits) + ".")
        cites += [f"{hit['articulo']}, p. {hit['pagina_pdf']}" for hit in hits]
    if not parts:
        parts.append("La base de conocimiento no trae artículos para esta pregunta.")
        cites.append("Base de conocimiento GroundZero")
    return {"respuesta": " ".join(parts)[:900], "citas": cites[:5], "estimacion_venta_habilitada": None, "requiere_revision_humana": True}


def as_json(label: str):
    return lambda inputs: f"{label}:\n{dumps(inputs)}"


TASKS = {task.name: task for task in (
    Task(
        name="resumir_evaluacion", tier=SIMPLE,
        description="Resume los hallazgos de una evaluación y lista lo pendiente.",
        instructions=(
            "Tarea: resume la evaluación para el jefe de oficina técnica. Di qué se evaluó, qué encontró cada agente "
            "(con el nombre en español que trae el hallazgo) y qué falta para decidir. Si un hallazgo pide revisión humana, márcalo. No agregues recomendaciones nuevas."
        ),
        output=EvaluationSummary, render=as_json("Evaluación"), fallback=summary_fallback,
        texts=lambda output: [output.resumen, *output.pendientes], check=summary_check, escalate=True,
    ),
    Task(
        name="interpretar_solicitud", tier=SIMPLE,
        description="Convierte una solicitud de cambio en lenguaje natural en parámetros de diseño.",
        instructions=(
            "Tarea: interpreta la solicitud del mandante sobre el proyecto. Si pide sumar o quitar pisos, entrega los pisos "
            "TOTALES resultantes a partir de la línea base (por ejemplo, línea base de 4 pisos y «dos pisos más» = 6). "
            "Si pide ampliar la planta, entrega la superficie de planta resultante. Si solo pide superficie o plazo sin "
            "decir cómo lograrlo, usa tipo superficie_objetivo. Si no se entiende, usa ambigua y escribe la pregunta."
        ),
        output=ChangeIntent, render=as_json("Solicitud y línea base"), fallback=change_fallback,
        texts=lambda output: [output.motivo or "", output.pregunta or ""], check=change_check, escalate=True,
    ),
    Task(
        name="interpretar_aviso", tier=SIMPLE,
        description="Extrae tramo y fechas de un aviso de cierre vial en texto libre.",
        instructions=(
            "Tarea: lee el aviso externo y extrae el tramo afectado y los días de obra del cierre. Usa segment_id solo si el "
            "aviso se refiere claramente a uno de los tramos de la obra entregados; si nombra otra calle o tramo, usa null. "
            "Si el aviso da semanas de obra, conviértelas a días con la tabla entregada. No supongas fechas que el aviso no da."
        ),
        output=NoticeReading, render=as_json("Aviso y tramos de la obra"), fallback=notice_fallback,
        texts=lambda output: [output.observacion or "", output.tramo_mencionado or ""], check=notice_check, escalate=True,
    ),
    Task(
        name="nota_correo", tier=SIMPLE,
        description="Redacta la nota que encabeza el correo automático al equipo.",
        instructions=(
            "Tarea: el despachador de correos va a avisar al equipo de un evento del proyecto. Redacta una nota de 1 a 3 "
            "oraciones que diga qué cambió y qué se espera de quien recibe (revisar, aprobar, confirmar un dato). La nota no "
            "lleva cifras ni montos: el correo ya incluye el resumen calculado debajo."
        ),
        output=MailNote, render=as_json("Evento del proyecto"), fallback=mail_fallback, check=mail_check,
    ),
    Task(
        name="proponer_solucion", tier=COMPLEX,
        description="Busca la mejor forma de cumplir la solicitud del mandante usando las herramientas de dominio.",
        instructions=(
            "Tarea: el mandante pide sumar superficie al proyecto. Encuentra la mejor alternativa que cumpla superficie, "
            "referencia normativa EA5, margen mínimo y plazo máximo en el escenario indicado.\n"
            "Método: 1) consultar_caso; 2) comparar_alternativas con exactamente el escenario entregado; 3) evaluar_alternativa "
            "de la mejor candidata para revisar normativa, ingeniería y pendientes; 4) si ninguna alternativa sirve, o para "
            "mostrar otra salida, revisa hasta dos configuraciones nuevas con verificar_configuracion (sin costo: requieren "
            "cotización); 5) entrega veredictos para A, B, C y D consistentes con comparar_alternativas, la recomendación y "
            "acciones concretas (antecedentes que faltan, cotizaciones, revisión estructural, consulta a proveedores)."
        ),
        output=Solution, render=as_json("Solicitud y escenario"), fallback=solution_fallback,
        tools=("consultar_caso", "comparar_alternativas", "evaluar_alternativa", "buscar_antecedentes",
               "verificar_configuracion", "borrador_consulta_proveedor"),
        texts=solution_texts, check=solution_check, finish=solution_finish, max_steps=12,
    ),
    Task(
        name="responder_cierre_vial", tier=COMPLEX,
        description="Decide cómo responder a un cierre vial que afecta las entregas, con las opciones evaluadas.",
        instructions=(
            "Tarea: llegó un aviso de cierre vial. Decide si afecta las entregas de la obra y cuál es la mejor respuesta "
            "logística para la alternativa indicada.\n"
            "Método: 1) consultar_caso para ver estrategias y costos de acopio conocidos; 2) compara el tramo y las semanas "
            "del aviso con el tramo y las semanas de entrega entregados: si el aviso no identifica el tramo, recomienda "
            "confirmar_tramo; si es otro tramo o no cruza las semanas, sin_accion; 3) si cruza, "
            "evalúa con evaluar_alternativa cada costo de acopio conocido (estrategia anticipar_acopio) y la estrategia "
            "esperar_desvio, siempre con las semanas del aviso; 4) recomienda la opción viable de mayor margen, o "
            "buscar_otra_alternativa si ninguna es viable. Un semáforo NARANJA es límite exacto: no es viable."
        ),
        output=ClosurePlan, render=as_json("Aviso y alternativa"), fallback=closure_fallback,
        tools=("consultar_caso", "evaluar_alternativa", "comparar_alternativas"),
        texts=closure_texts, check=closure_check, finish=closure_finish, max_steps=12,
    ),
    Task(
        name="revisar_caso", tier=SIMPLE,
        description="Revisa un caso de la obra: compara lo requerido con lo disponible y propone alternativas.",
        instructions=(
            "Tarea: alguien de la oficina técnica abrió un caso con un cambio o problema de la obra. Decide si es viable.\n"
            "Método: 1) busca en el texto cada par de cifras comparables (costo o cotización frente a presupuesto o tope; "
            "duración o demora frente a plazo, límite o días disponibles) y compáralo con comparar_cifras. Lo requerido es "
            "lo que cuesta o tarda; lo disponible es el tope o el plazo, aunque el texto los dé en otro orden. Usa solo "
            "cifras escritas en el texto: si no hay cifras, no las supongas. Si las unidades no coinciden (por ejemplo "
            "meses y días), no compares; 2) revisa si hay bloqueos sin cifras: interferencia o cruce entre "
            "especialidades (Coordinación), acceso cerrado o bloqueado (Logística), permiso pendiente (Permisos), "
            "cotización pendiente (faltan datos de Presupuesto). Una interferencia o cruce entre especialidades, o un acceso "
            "cerrado, hace el caso no_viable aunque no traiga cifras; 3) entrega el estado, el motivo con las cifras de la "
            "herramienta, uno a tres pasos y dos o tres alternativas. Cada alternativa cambia una sola restricción "
            "(por ejemplo, bajar lo requerido hasta lo disponible, o pedir subir el límite hasta lo requerido) y su "
            "borrador reescribe el caso con esa cifra para volver a evaluarlo. No inventes precios ni plazos nuevos: "
            "usa las cifras del texto y las que entrega comparar_cifras."
        ),
        output=CaseReview, render=as_json("Caso de la obra"), fallback=case_fallback,
        tools=("comparar_cifras",), texts=case_texts, check=case_check, finish=case_finish, max_steps=6, escalate=True,
    ),
    Task(
        name="clasificar_aviso", tier=SIMPLE,
        description="Lee un aviso que llega a la obra (correo o publicación) y lo convierte en una alerta de monitoreo.",
        instructions=(
            "Tarea: llegó un aviso a la bandeja de la obra. Conviértelo en una alerta para la oficina técnica.\n"
            "Método: 1) si el aviso trae lo requerido y lo disponible, compáralos siempre con comparar_cifras. Lo requerido es "
            "lo que cuesta o tarda (cotización, demora, traslado, días hasta que algo esté disponible); lo disponible es el "
            "tope (presupuesto, plazo, margen, días reservados, cuándo se necesita). Ejemplo: «estarán disponibles en 6 "
            "días y se necesitan en 4 días» es requerido 6 y disponible 4. 2) elige la categoría (Costos: precios y "
            "presupuestos; Permisos: expedientes, inspecciones y recepciones; Diseño: planos y cambios del mandante; "
            "Clima; Recursos: equipos, grúas, moldajes y cuadrillas; Logística: accesos, desvíos y rutas; Suministros: "
            "materiales y equipos que entrega un proveedor), la prioridad y las semanas del programa que nombra el aviso; 3) escribe un título sin cifras, el hallazgo, el impacto con la diferencia calculada y una "
            "frase para abrir un caso con lo requerido y lo disponible. No agregues datos que el aviso no trae."
        ),
        output=NoticeClass, render=as_json("Aviso recibido y obra"), fallback=classify_fallback,
        tools=("comparar_cifras",), texts=lambda output: [output.titulo, output.hallazgo, output.impacto, output.caso],
        check=classify_check, finish=classify_finish, max_steps=5, escalate=True,
    ),
    Task(
        name="consultar_conocimiento", tier=SIMPLE,
        description="Responde una pregunta normativa o de mercado con la base de conocimiento (Neon) y cita la fuente.",
        instructions=(
            "Tarea: responde la pregunta de la oficina técnica solo con la base de conocimiento.\n"
            "Método: 1) para normas de una zona usa consultar_norma_zona; para otros temas de la ordenanza usa buscar_ordenanza; "
            "para valor de venta o precios del entorno usa comparables_entorno; para la UF o los supuestos de margen usa "
            "parametros_demo; 2) cita cada dato con su artículo y página, o con el título de la fuente; 3) si comparables_entorno "
            "dice que la estimación no está habilitada, no des valores de venta: di que el dato es insuficiente; 4) si un "
            "parámetro es pendiente_validacion_mentor, o la zona del predio no está verificada, o hay modificaciones en trámite, "
            "dilo y marca requiere_revision_humana. No completes con conocimiento propio."
        ),
        output=KnowledgeAnswer, render=as_json("Pregunta"), fallback=knowledge_fallback,
        tools=KNOWLEDGE_TOOLS, texts=lambda output: [output.respuesta, *output.citas], check=knowledge_check,
        max_steps=5, escalate=True,
    ),
    Task(
        name="debatir_turno", tier=COMPLEX,
        description="Intervención de un especialista en la deliberación sobre las alternativas.",
        instructions=(
            "Tarea: hablas como el especialista indicado en `agente` (por ejemplo «Como Normativa, …»), en primera persona, "
            "dentro de una mesa de cinco (Arquitectura, Normativa, Ingeniería, Costos y Plazos) que discute un cambio de "
            "diseño. No hablas como GroundZero ni como la oficina técnica. Las posturas ya están decididas por los cálculos: "
            "explícalas, no las cambies. Habla solo de tu especialidad y afirma solo lo que dicen tus posturas, los `hechos` "
            "o lo que otro especialista ya dijo en `intervenciones_previas` (si lo citas, nómbralo). Por cada alternativa que "
            "objetas, di por qué y qué cambio resolvería la objeción (usa `propuesta` si viene). Si hay lecciones de "
            "errores anteriores, aplícalas y menciónalas. Sin saludos ni nombres de campos."
        ),
        output=DebateTurn, render=as_json("Turno"), fallback=turn_fallback,
        texts=lambda output: [output.mensaje], check=turn_check, escalate=True,
    ),
    Task(
        name="moderar_deliberacion", tier=COMPLEX,
        description="Cierre del orquestador: resume la deliberación y el resultado.",
        instructions=(
            "Tarea: eres el orquestador. La regla de decisión ya se aplicó: se descartan las opciones con objeciones, "
            "gana el mayor margen y, si empatan, el menor plazo. Resume cómo terminó la discusión, por qué gana la opción "
            "(o por qué ninguna) y qué pasa ahora: si `aplicada` es true, los agentes ya modificaron la ficha sin pedir "
            "aprobación; si no, nombra cuántas tareas quedan para el equipo y la más urgente (las bloqueantes primero). "
            "No escribas nombres de campos ni valores como true o false."
        ),
        output=Moderation, render=as_json("Deliberación"), fallback=moderation_fallback,
        texts=lambda output: [output.resumen, output.siguiente_paso],
        check=lambda output, context: ["No escribas nombres de campos, comillas invertidas ni true/false."]
        if re.search(r"`|\b(true|false|aplicada:)\b", output.resumen + " " + output.siguiente_paso) else [],
    ),
    Task(
        name="analizar_error", tier=COMPLEX,
        description="El agente revisa un cambio que una persona marcó como error y explica su equivocación.",
        instructions=(
            "Tarea: una persona marcó como error un cambio que aplicaste en un archivo del proyecto. Reconoce la "
            "equivocación sin justificarte. Para la causa, busca en `condiciones` y `tareas_pendientes` el dato concreto que "
            "debiste esperar o verificar (nómbralo, con su archivo si lo tiene). La lección es una regla breve y verificable "
            "que nombra ese dato y el campo afectado, por ejemplo «No cambiar X en la ficha mientras Y esté pendiente»."
        ),
        output=ErrorAnalysis, render=as_json("Cambio y reporte"), fallback=error_fallback,
        texts=lambda output: [output.equivocacion, output.causa, output.leccion], escalate=True,
    ),
)}
