"""Mesa de cinco especialistas que discute las alternativas de un cambio de diseño (PDF pp. 12–13).

El código decide: cada postura sale de los agentes de dominio (`03_backend/data/agentes_dominio.py`) y la regla
del orquestador es la del PDF (se descartan las opciones con objeciones; gana el mayor margen y,
si empatan, el menor plazo). El modelo solo redacta cada intervención y el cierre.

Resultado:
- `ganadora` y `ranking`, con las objeciones que dejaron fuera a las demás;
- `modificaciones`: cambios en archivos que los agentes pueden hacer solos (la ficha del proyecto).
  Se aplican sin aprobación cuando la opción es totalmente viable (ninguna objeción) y ninguna
  lección anterior pide confirmarlos;
- `tareas_humanas`: lo que necesita a una persona (planos, CIP, cotizaciones, cálculo estructural),
  con el archivo, la ubicación y el cambio que hay que hacer.
"""

from contextvars import ContextVar
from dataclasses import dataclass
from math import ceil
from typing import Callable

from ..agent import loop
from ..agent.tools import (
    AlternativeArgs, ConfigurationArgs, NoArgs, ScenarioArgs, check_configuration, compare_alternatives,
    evaluate_alternative, project_overview, supplier_drafts,
)

SPECIALISTS = (
    ("arquitectura", "Arquitectura"),
    ("normativa", "Normativa"),
    ("ingenieria", "Ingeniería"),
    ("costos", "Costos"),
    ("plazos", "Plazos"),
)
NAMES = dict(SPECIALISTS)
SHEET_FILE = "ficha del proyecto"
GEOMETRY = ("pisos", "superficie_planta_m2", "altura_m", "superficie_total_m2")

Emit = Callable[[dict], None]
FACTS: ContextVar[list[dict]] = ContextVar("deliberation_facts", default=[])
PENDING = {"ocupacion_de_suelo": "ocupación de suelo", "constructibilidad": "constructibilidad",
           "distanciamientos": "distanciamientos", "revision_estructural": "revisión estructural"}


@dataclass
class Scenario:
    costo_acopio_uf: int = 0
    estrategia: str = "anticipar_acopio"
    semanas_cierre: list[int] | None = None
    incluir_plano_sanitario: bool = True

    def args(self, alternative: str | None = None) -> dict:
        values = {"costo_acopio_uf": self.costo_acopio_uf, "estrategia": self.estrategia,
                  "semanas_cierre": self.semanas_cierre, "incluir_plano_sanitario": self.incluir_plano_sanitario}
        return {**values, "alternativa_id": alternative} if alternative else values


def fmt(value) -> str:
    """Cifras como las escribe la oficina técnica: 2.400, 15,24."""
    if isinstance(value, float) and not value.is_integer():
        return f"{value:,.2f}".replace(",", "X").replace(".", ",").replace("X", ".")
    return f"{int(value):,}".replace(",", ".")


def position(alternative: str, posture: str, reason: str, proposal: str | None = None, **extra) -> dict:
    return {"alternativa": alternative, "postura": posture, "motivo": reason, "propuesta": proposal, **extra}


# ------------------------------------------------------------------ posturas por especialista

def architecture(alt: dict, result: dict, overview: dict) -> dict:
    minimum = overview["solicitud_mandante"]["superficie_minima_adicional_m2"]
    extra = result["superficie_adicional_m2"]
    if not result["cumple_superficie_solicitada"]:
        return position(alt["id"], "objeta", f"Suma {fmt(extra)} m², bajo los {fmt(minimum)} m² que pide el mandante.")
    return position(alt["id"], "apoya",
                    f"Entrega {fmt(extra)} m² con {alt['pisos']} pisos de {fmt(alt['superficie_planta_m2'])} m².")


def regulation(alt: dict, result: dict, overview: dict) -> dict:
    rule = result["normativa"]
    if rule["estado"] != "CUMPLE":
        limits = overview["normativa"]
        base = overview["linea_base"]
        floors = limits["pisos_max"]
        target = base["superficie_total_m2"] + overview["solicitud_mandante"]["superficie_minima_adicional_m2"]
        plate = ceil(target / floors)
        check = check_configuration(ConfigurationArgs(pisos=floors, superficie_planta_m2=plate))
        proposal = f"{floors} pisos de {fmt(plate)} m² ({fmt(check['altura_m'])} m)"
        if check["alternativa_existente"]:
            proposal += f", que es la alternativa {check['alternativa_existente']}"
        return position(alt["id"], "objeta", f"{rule['resumen']} Fuente: {rule['fuente']}.", proposal,
                        reformular_como=check["alternativa_existente"],
                        configuracion={"pisos": floors, "superficie_planta_m2": plate})
    pending = rule.get("pendientes_urbanisticos") or []
    if pending:
        return position(alt["id"], "condiciona",
                        f"{rule['resumen']} Falta verificar {', '.join(PENDING.get(item, item) for item in pending)}.")
    return position(alt["id"], "apoya", rule["resumen"])


def engineering(alt: dict, result: dict, _: dict) -> dict:
    data = result["ingenieria"]
    if data["estado"] == "FALTAN_DATOS":
        return position(alt["id"], "objeta", f"{data['resumen']} No puedo validar la ampliación sin ese plano.",
                        "Cargar el plano sanitario vigente.")
    notes = []
    if data["estado"] == "REVISAR_INTERFERENCIAS":
        high = [item["id"] for item in data["hallazgos_a_revisar"] if item["riesgo"] == "ALTO"]
        notes.append(f"{len(high)} antecedentes sanitarios de riesgo alto por validar ({', '.join(high)})")
    if data.get("revision_estructural_pendiente"):
        notes.append("la revisión estructural está pendiente")
    if notes:
        return position(alt["id"], "condiciona", "; ".join(notes).capitalize() + ".")
    return position(alt["id"], "apoya", data.get("resumen") or "Sin interferencias detectadas.")


def costs(alt: dict, result: dict, _: dict) -> dict:
    data = result["costos_y_plazos"]
    margin, minimum, slack = data["margen_venta_pct"], data["margen_minimo_pct"], data["holgura_uf"]
    figures = f"Costo {fmt(data['costo_total_uf'])} UF, margen {fmt(margin)} %"
    if margin < minimum:
        return position(alt["id"], "objeta", f"{figures}, bajo el mínimo de {fmt(minimum)} %.",
                        f"bajar el costo en {fmt(-slack)} UF o renegociar el precio con el mandante")
    if slack == 0:
        return position(alt["id"], "condiciona", f"{figures}: queda exactamente en el mínimo, sin holgura.",
                        "confirmar con el equipo si se acepta operar sin holgura", bloquea_aplicacion=True)
    if not data.get("estimacion_completa", True):
        return position(alt["id"], "condiciona", f"{figures}, pero la estimación está incompleta.")
    return position(alt["id"], "apoya", f"{figures} y {fmt(slack)} UF de holgura.")


def schedule(alt: dict, result: dict, _: dict) -> dict:
    data = result["costos_y_plazos"]
    weeks, maximum = data["plazo_total_semanas"], data["plazo_max_semanas"]
    if weeks > maximum:
        return position(alt["id"], "objeta", f"Requiere {weeks} semanas, sobre el máximo de {maximum}.",
                        "reducir el plazo o pedir al mandante más semanas")
    if data.get("requiere_confirmacion_ubicacion"):
        return position(alt["id"], "condiciona", f"{weeks} semanas; falta confirmar el tramo del cierre vial.")
    if data.get("hay_conflicto_vial"):
        closure = ", ".join(str(item) for item in data["semanas_cierre"])
        return position(alt["id"], "condiciona",
                        f"{weeks} semanas. El cierre de las semanas {closure} cruza las entregas; "
                        f"se aplica {data['estrategia_aplicada'].replace('_', ' ')}.")
    return position(alt["id"], "apoya", f"{weeks} semanas, dentro del máximo de {maximum}.")


RULES = {"arquitectura": architecture, "normativa": regulation, "ingenieria": engineering,
         "costos": costs, "plazos": schedule}


# ------------------------------------------------------------------ tareas humanas y cambios

OBJECTION_FILES = {
    "Costos": ("presupuesto@1", "resumen de costos y margen", "Estudio de propuestas y gerencia"),
    "Plazos": ("programa@1", "duración total de la ampliación", "Planificación de obra"),
    "Arquitectura": ("plano_base@1", "p. 2, cuadro de superficies", "Arquitecto proyectista"),
    "Normativa": ("plano_base@1", "p. 2, corte", "Arquitecto proyectista"),
}


def human_tasks(winner: dict | None, results: dict, overview: dict, scenario: Scenario, drafts: dict,
                objections: list[dict] = ()) -> list[dict]:
    """Lo que ningún agente puede hacer solo, con el archivo y el lugar exacto."""
    tasks = [{
        "agente": "Normativa", "archivo": "cip_simulado@1", "ubicacion": "p. 1, supuesto de simulación",
        "cambio": "Reemplazar el supuesto de zona EA5 por el Certificado de Informaciones Previas real del predio.",
        "responsable": "Oficina técnica (solicitud a la DOM de Providencia)", "bloqueante": False,
    }]
    if winner is None:
        return tasks
    alt, result = winner, results[winner["id"]]
    for item in objections:
        target = OBJECTION_FILES.get(item["agente"])
        if target and item["agente"] != "Ingeniería":
            tasks.append({
                "agente": item["agente"], "archivo": target[0], "ubicacion": target[1],
                "cambio": f"{item['motivo']} Propuesta: {item['propuesta']}." if item["propuesta"] else item["motivo"],
                "responsable": target[2], "bloqueante": True,
            })
    base = overview["linea_base"]
    if (alt["pisos"], alt["superficie_planta_m2"]) != (base["pisos"], base["superficie_planta_m2"]):
        tasks.append({
            "agente": "Arquitectura", "archivo": "plano_base@1", "ubicacion": "p. 2, corte y cuadro de superficies",
            "cambio": f"Redibujar a {alt['pisos']} pisos de {fmt(alt['superficie_planta_m2'])} m² "
                      f"({fmt(alt['altura_m'])} m, {fmt(alt['pisos'] * alt['superficie_planta_m2'])} m² en total).",
            "responsable": "Arquitecto proyectista", "bloqueante": False,
        })
    pending = result["normativa"].get("pendientes_urbanisticos") or []
    if pending:
        tasks.append({
            "agente": "Normativa", "archivo": "plano_base@1", "ubicacion": "p. 2, emplazamiento",
            "cambio": "Verificar " + ", ".join(PENDING.get(item, item) for item in pending)
                      + f" con plantas de {fmt(alt['superficie_planta_m2'])} m².",
            "responsable": "Arquitecto proyectista", "bloqueante": False,
        })
    data = result["ingenieria"]
    if not scenario.incluir_plano_sanitario:
        tasks.append({
            "agente": "Ingeniería", "archivo": "plano_sanitario", "ubicacion": "expediente (no está cargado)",
            "cambio": "Cargar el plano sanitario vigente con el trazado de la red y la cota de conexión.",
            "responsable": "Proyectista sanitario", "bloqueante": True,
        })
    elif data["estado"] == "REVISAR_INTERFERENCIAS":
        high = [item for item in data["hallazgos_a_revisar"] if item["riesgo"] == "ALTO"]
        tasks.append({
            "agente": "Ingeniería", "archivo": "plano_sanitario", "ubicacion": "trazado y cotas de la nueva planta",
            "cambio": "Revisar " + "; ".join(f"{item['id']}: {item['hallazgo']}" for item in high),
            "responsable": "Proyectista sanitario", "bloqueante": False,
        })
    tasks.append({
        "agente": "Ingeniería", "archivo": "eett@1", "ubicacion": "p. 3",
        "cambio": "Fijar la cota de conexión sanitaria, hoy pendiente de coordinación.",
        "responsable": "Proyectista sanitario", "bloqueante": False,
    })
    if data.get("revision_estructural_pendiente"):
        tasks.append({
            "agente": "Ingeniería", "archivo": "memoria de cálculo estructural", "ubicacion": "no está en el expediente",
            "cambio": f"Revisión estructural de la ampliación a {alt['pisos']} pisos (Ley 20.703 si corresponde revisor).",
            "responsable": "Ingeniero estructural", "bloqueante": False,
        })
    for item in drafts["partidas_pendientes"]:
        tasks.append({
            "agente": "Costos", "archivo": "presupuesto@1", "ubicacion": f"partida {item['id']} · {item['partida']}",
            "cambio": "Actualizar la cotización (vigencia " + item["vigencia"] + ")." if item["vigencia"]
                      else "Cotizar: la partida no tiene precio vigente.",
            "responsable": "Estudio de propuestas", "bloqueante": False,
        })
    data = result["costos_y_plazos"]
    if data.get("hay_conflicto_vial"):
        closure = ", ".join(str(item) for item in data["semanas_cierre"])
        detail = (f"anticipar las entregas y acopiar ({fmt(data['costo_acopio_uf'])} UF)"
                  if data["estrategia_aplicada"] == "anticipar_acopio" else "esperar el desvío habilitado")
        tasks.append({
            "agente": "Plazos", "archivo": "programa@1", "ubicacion": "semanas 3 y 4",
            "cambio": f"Reprogramar las entregas que cruzan el cierre de las semanas {closure}: {detail}.",
            "responsable": "Planificación de obra", "bloqueante": False,
        })
    return tasks


def sheet_changes(winner: dict, sheet: dict, lessons: list[dict]) -> list[dict]:
    """Cambios de la ficha que deja la opción ganadora. Una lección sobre el mismo campo pide confirmarlo."""
    target = {"pisos": winner["pisos"], "superficie_planta_m2": winner["superficie_planta_m2"],
              "altura_m": winner["altura_m"], "superficie_total_m2": winner["pisos"] * winner["superficie_planta_m2"]}
    changes = []
    for field in GEOMETRY:
        before = sheet.get(field)
        if before == target[field]:
            continue
        lesson = next((item for item in lessons if item["archivo"] == SHEET_FILE and item["campo"] == field), None)
        changes.append({
            "agente": "Arquitectura", "archivo": SHEET_FILE, "campo": field, "ubicacion": f"campo {field}",
            "valor_anterior": before, "valor_nuevo": target[field],
            "motivo": f"Alternativa {winner['id']} ({winner['etiqueta']}) elegida por la mesa sin objeciones.",
            "requiere_confirmacion": lesson is not None,
            "leccion": lesson["leccion"] if lesson else None,
        })
    return changes


# ------------------------------------------------------------------ deliberación

def narrate(task: str, inputs: dict) -> tuple[dict, dict]:
    result = loop.run(task, inputs)
    return result.output, result.trace()


def turn(emit: Emit, transcript: list[dict], agent: str, round_number: int, postures: list[dict],
         lessons: list[dict]) -> dict:
    inputs = {
        "agente": NAMES[agent], "ronda": round_number,
        "posturas": [{key: item[key] for key in ("alternativa", "postura", "motivo", "propuesta")} for item in postures],
        "intervenciones_previas": [{"agente": item["agente"], "mensaje": item["mensaje"]} for item in transcript[-6:]],
        "lecciones": [item["leccion"] for item in lessons if item["agente"] == NAMES[agent]][-3:],
        "hechos": FACTS.get(),
    }
    emit({"type": "turn_started", "agente": NAMES[agent], "ronda": round_number})
    output, trace = narrate("debatir_turno", inputs)
    entry = {"agente": NAMES[agent], "rol": agent, "ronda": round_number, "posturas": postures,
             "mensaje": output["mensaje"], "responde_a": output.get("responde_a", []),
             "fuente": trace["source"], "estado": trace["status"], "modelo": trace["model"]}
    transcript.append(entry)
    emit({"type": "turn", **entry})
    return entry


def deliberate(scenario: Scenario, sheet: dict, lessons: list[dict], emit: Emit = lambda event: None) -> dict:
    overview = project_overview(NoArgs())
    alternatives = {item["id"]: item for item in overview["alternativas"]}
    results = {key: evaluate_alternative(AlternativeArgs(**scenario.args(key))) for key in alternatives}
    domain = compare_alternatives(ScenarioArgs(**scenario.args()))
    transcript: list[dict] = []
    # Hechos comunes que todos pueden citar; el código rechaza la intervención que los contradice.
    FACTS.set([{
        "alternativa": key, "configuracion": f"{alt['pisos']} pisos de {fmt(alt['superficie_planta_m2'])} m²",
        "superficie_adicional_m2": results[key]["superficie_adicional_m2"],
        "cumple_superficie": results[key]["cumple_superficie_solicitada"],
        "normativa": results[key]["normativa"]["estado"],
    } for key, alt in alternatives.items()])

    # Ronda 1: cada especialista revisa todas las alternativas con la misma versión del proyecto.
    emit({"type": "round_started", "ronda": 1, "titulo": "Primera ronda: cada especialista revisa A–D"})
    positions = {agent: [RULES[agent](alternatives[key], results[key], overview) for key in alternatives]
                 for agent, _ in SPECIALISTS}
    for agent, _ in SPECIALISTS:
        turn(emit, transcript, agent, 1, positions[agent], lessons)

    # Ronda 2: Arquitectura responde a las reformulaciones pedidas; quien objetó verifica el resultado.
    reformulations = {item["alternativa"]: item for item in positions["normativa"]
                      if item["postura"] == "objeta" and item.get("configuracion")}
    replaced: dict[str, str] = {}
    if reformulations:
        emit({"type": "round_started", "ronda": 2, "titulo": "Segunda ronda: respuestas a las objeciones"})
        answers = []
        for key, item in reformulations.items():
            target = item.get("reformular_como")
            if target:
                replaced[key] = target
                answers.append(position(key, "apoya", f"Acepto la objeción de Normativa y reformulo {key} como "
                                        f"{target}: {item['propuesta']}.", reformulada_como=target))
            else:
                answers.append(position(key, "condiciona", f"Reformulo {key} como {item['propuesta']}, una "
                                        "configuración nueva: requiere cotizar antes de ofertar."))
        turn(emit, transcript, "arquitectura", 2, answers, lessons)
        checks = [position(key, next(p for p in positions["normativa"] if p["alternativa"] == target)["postura"],
                           f"La reformulación de {key} coincide con {target}: "
                           + next(p for p in positions["normativa"] if p["alternativa"] == target)["motivo"])
                  for key, target in replaced.items()]
        if checks:
            turn(emit, transcript, "normativa", 2, checks, lessons)

    # Cierre del orquestador: regla del PDF.
    objections = {key: [{"agente": NAMES[agent], "motivo": item["motivo"], "propuesta": item["propuesta"]}
                        for agent, _ in SPECIALISTS for item in positions[agent]
                        if item["alternativa"] == key and item["postura"] == "objeta"]
                  for key in alternatives}
    conditions = {key: [{"agente": NAMES[agent], "motivo": item["motivo"]}
                        for agent, _ in SPECIALISTS for item in positions[agent]
                        if item["alternativa"] == key and item["postura"] == "condiciona"]
                  for key in alternatives}
    ranking = []
    for key, alt in alternatives.items():
        figures = results[key]["costos_y_plazos"]
        ranking.append({
            "alternativa": key, "etiqueta": alt["etiqueta"], "costo_total_uf": figures["costo_total_uf"],
            "margen_venta_pct": figures["margen_venta_pct"], "holgura_uf": figures["holgura_uf"],
            "plazo_total_semanas": figures["plazo_total_semanas"], "objeciones": objections[key],
            "condiciones": conditions[key], "reformulada_como": replaced.get(key),
            "viable": not objections[key],
        })
    ranking.sort(key=lambda item: (not item["viable"], -item["margen_venta_pct"], item["plazo_total_semanas"]))
    viable = [item for item in ranking if item["viable"]]
    winner = alternatives[viable[0]["alternativa"]] if viable else None
    # Sin ganadora, las tareas salen de la opción más cercana: la de menos objeciones y mayor margen.
    closest = viable[0] if viable else min(ranking, key=lambda item: (
        any(o["agente"] in ("Arquitectura", "Normativa") for o in item["objeciones"]),
        len(item["objeciones"]), -item["margen_venta_pct"]))
    drafts = supplier_drafts(NoArgs())
    tasks = human_tasks(alternatives[closest["alternativa"]], results, overview, scenario, drafts,
                        [] if viable else closest["objeciones"])
    changes = sheet_changes(winner, sheet, lessons) if winner else []
    blocking = [item for item in tasks if item["bloqueante"]]
    limits = [item for agent, _ in SPECIALISTS for item in positions[agent]
              if winner and item["alternativa"] == winner["id"] and item.get("bloquea_aplicacion")]
    fully_viable = bool(winner) and not blocking and not limits
    auto_apply = fully_viable and not any(item["requiere_confirmacion"] for item in changes)
    result = {
        "escenario": scenario.args(),
        "ganadora": viable[0] if viable else None,
        "mas_cercana": None if viable else closest["alternativa"],
        "advertencias": [{"agente": "Costos", "motivo": item["motivo"], "propuesta": item["propuesta"]} for item in limits],
        "ranking": ranking,
        "reformulaciones": [{"de": key, "a": target} for key, target in replaced.items()],
        "recomendacion_dominio": domain["recomendacion_id"],
        "totalmente_viable": fully_viable,
        "aplicar_sin_aprobacion": auto_apply,
        "modificaciones": changes,
        "borradores": [{**item, "estado": "PREPARADO_PENDIENTE_ENVIO"} for item in drafts["borradores"]],
        "tareas_humanas": tasks,
        "lecciones_consideradas": [item["leccion"] for item in lessons],
        "transcripcion": transcript,
        "origen_datos": "simulado",
    }
    emit({"type": "round_started", "ronda": len({item["ronda"] for item in transcript}) + 1, "titulo": "Cierre del orquestador"})
    closing, trace = narrate("moderar_deliberacion", {
        "ganadora": result["ganadora"], "descartadas": [
            {"alternativa": item["alternativa"], "objeciones": item["objeciones"]} for item in ranking if not item["viable"]
        ],
        "reformulaciones": result["reformulaciones"], "aplicada": auto_apply,
        "tareas_humanas": [{key: item[key] for key in ("agente", "archivo", "cambio", "bloqueante")} for item in tasks],
    })
    result["cierre"] = {**closing, "fuente": trace["source"], "estado": trace["status"], "modelo": trace["model"]}
    emit({"type": "closing", **result["cierre"]})
    return result


def analyze_error(change: dict, report: str, deliberation: dict) -> dict:
    """El agente que hizo el cambio explica su equivocación y deja una lección."""
    agent = change["agente"]
    own = [{"ronda": item["ronda"], "mensaje": item["mensaje"]} for item in deliberation["transcripcion"]
           if item["agente"] == agent]
    output, trace = narrate("analizar_error", {
        "agente": agent,
        "modificacion": {key: change[key] for key in ("archivo", "campo", "ubicacion", "valor_anterior", "valor_nuevo", "motivo")},
        "reporte": report, "intervenciones": own,
        "ganadora": {key: (deliberation["ganadora"] or {}).get(key) for key in ("alternativa", "etiqueta")},
        "condiciones": (deliberation["ganadora"] or {}).get("condiciones", []),
        "tareas_pendientes": [{key: item[key] for key in ("agente", "archivo", "cambio")}
                              for item in deliberation["tareas_humanas"]],
    })
    return {**output, "fuente": trace["source"], "estado": trace["status"], "modelo": trace["model"]}
