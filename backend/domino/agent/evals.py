"""Batería de evaluación del agente ("entrenamiento" por prompts, herramientas y verificaciones).

Cada caso corre la tarea real con las mismas entradas que arma la API, y revisa la
salida con criterios explícitos. Los casos `demo` reproducen el recorrido de la demo:
al grabarlos (`AGENT_RECORD=1`) la API los reproduce sin red con `DEMO_REPLAY=1`.
"""

from dataclasses import dataclass, field
import json
from pathlib import Path
from typing import Callable

from ..api.demo import load_case, project_versions, regulatory_finding
from ..notify.agent import compact, trigger
from . import service
from .loop import Run


@dataclass
class Case:
    id: str
    task: str
    work: Callable[[], Run]
    checks: dict[str, Callable[[dict], bool]] = field(default_factory=dict)
    demo: bool = False


def get(output: dict, path: str):
    value = output
    for part in path.split("."):
        value = value.get(part) if isinstance(value, dict) else None
    return value


def equals(path: str, expected):
    return lambda output: get(output, path) == expected


def mentions(path: str, *words: str):
    return lambda output: all(word.lower() in str(get(output, path) or "").lower() for word in words)


def no_digits(path: str):
    return lambda output: not any(char.isdigit() for char in str(get(output, path) or ""))


def cases() -> list[Case]:
    fixture, dataset = load_case()
    versions = project_versions(fixture)
    base = versions[0]["sheet"]
    logistics = fixture["case_inputs"]["logistics"]
    constraints = fixture["case_inputs"]["constraints"]
    closures = [fixture["external_closure"], *fixture["external_closure_controls"]]

    def summary(version: dict, baseline: bool):
        findings = (fixture["match_output"]["findings"].copy() if baseline else []) + [regulatory_finding(version, dataset)]
        _, reason = service.consolidate(findings, dataset)
        return lambda: service.summarize_evaluation(version, findings, reason)

    def diff(version: dict) -> list[dict]:
        return [{"param": key, "before": base[key], "after": version["sheet"][key]}
                for key in ("pisos", "altura_m", "superficie_planta_m2", "superficie_total_m2")
                if base[key] != version["sheet"][key]]

    result = [
        # -------- tareas simples (Mistral)
        Case("resumen-base", "resumir_evaluacion", summary(versions[0], True), {
            "pide revisión humana": equals("requiere_revision_humana", True),
            "menciona el CIP": mentions("resumen", "CIP"),
        }, demo=True),
        Case("resumen-6-pisos", "resumir_evaluacion", summary(versions[1], False), {
            "pide revisión humana": equals("requiere_revision_humana", True),
            "menciona EA5": mentions("resumen", "EA5"),
        }, demo=True),
        Case("resumen-5x480", "resumir_evaluacion", summary(versions[2], False), {
            "pide revisión humana": equals("requiere_revision_humana", True),
        }, demo=True),
        Case("solicitud-dos-pisos", "interpretar_solicitud",
             lambda: service.interpret_change(service.DEMO_TEXTS["solicitud"], base), {
                 "es cambio de geometría": equals("tipo", "cambio_geometria"),
                 "pisos totales = 6": equals("pisos", 6),
             }, demo=True),
        Case("solicitud-piso-y-planta", "interpretar_solicitud",
             lambda: service.interpret_change("Agreguen un piso y amplíen la planta a 480 m² para ganar superficie.", base), {
                 "es cambio de geometría": equals("tipo", "cambio_geometria"),
                 "pisos totales = 5": equals("pisos", 5),
                 "planta = 480": equals("superficie_planta_m2", 480),
             }),
        Case("solicitud-solo-superficie", "interpretar_solicitud",
             lambda: service.interpret_change("Necesitamos al menos 800 m² adicionales sin pasar de 8 semanas.", base), {
                 "es superficie objetivo": equals("tipo", "superficie_objetivo"),
                 "superficie = 800": equals("superficie_adicional_m2", 800),
                 "plazo = 8 semanas": equals("plazo_max_semanas", 8),
             }),
        Case("solicitud-ambigua", "interpretar_solicitud",
             lambda: service.interpret_change("Hagan algo con el edificio, el cliente no está conforme.", base), {
                 "es ambigua": equals("tipo", "ambigua"),
                 "hace una pregunta": lambda output: bool(output.get("pregunta")),
             }),
        Case("aviso-acceso-principal", "interpretar_aviso",
             lambda: service.interpret_notice(service.DEMO_TEXTS["aviso"], logistics), {
                 "tramo acceso-camiones": equals("segment_id", "acceso-camiones"),
                 "día inicio 15": equals("dia_inicio", 15),
                 "día fin 28": equals("dia_fin", 28),
             }, demo=True),
        Case("aviso-acceso-secundario", "interpretar_aviso",
             lambda: service.interpret_notice(
                 "Aviso: se cierra el acceso secundario de la obra entre los días 15 y 28 por una conexión de gas.",
                 logistics), {
                 "tramo acceso-secundario": equals("segment_id", "acceso-secundario"),
                 "día inicio 15": equals("dia_inicio", 15),
                 "día fin 28": equals("dia_fin", 28),
             }),
        Case("aviso-otra-calle", "interpretar_aviso",
             lambda: service.interpret_notice(
                 "Se cerrará la calle Los Leones entre los días 15 y 28 por un evento comunal.", logistics), {
                 "sin tramo de la obra": equals("segment_id", None),
             }),
        # -------- tareas complejas (OpenRouter)
        Case("solucion-6-pisos", "proponer_solucion",
             lambda: service.propose_solution(service.solution_request(constraints, diff(versions[1]))), {
                 "recomienda B": equals("recomendacion_id", "B"),
                 "A descartada": lambda output: any(item["id"] == "A" and item["veredicto"] == "descartada"
                                                    for item in output.get("alternativas", [])),
             }, demo=True),
        Case("solucion-5x480", "proponer_solucion",
             lambda: service.propose_solution(service.solution_request(constraints, diff(versions[2]))), {
                 "recomienda B": equals("recomendacion_id", "B"),
             }, demo=True),
        Case("solucion-sin-cambio", "proponer_solucion",
             lambda: service.propose_solution(service.solution_request(constraints)), {
                 "recomienda B": equals("recomendacion_id", "B"),
             }, demo=True),
        Case("solucion-acopio-caro", "proponer_solucion",
             lambda: service.propose_solution(service.solution_request(constraints), {"costo_acopio_uf": 400}), {
                 "ninguna admisible": equals("recomendacion_id", None),
                 "explora configuraciones": lambda output: len(output.get("configuraciones_exploradas", [])) >= 1,
             }),
    ]
    # Notas de correo para cada disparador del recorrido, con el mismo evento que arma el despachador.
    mails = [
        ("nota-evaluacion-inicial", "evaluation_finished", {"mode": "initial", "origin": "request",
                                                            "status": "info_insuficiente", "version": 1}, None),
        ("nota-reevaluacion", "evaluation_finished", {"mode": "reevaluation", "origin": "request",
                                                       "status": "info_insuficiente", "version": 2}, None),
        ("nota-seleccion", "external_event", {"action": "alternative_selected", "alternative_id": "x-B"}, None),
        ("nota-revision", "external_event", {"action": "review", "alternative_id": "x-B", "decision": "aprobada"}, None),
        ("nota-cierre-relevante", "external_event", closures[0], True),
        ("nota-cierre-sin-tramo", "external_event", closures[3], None),
    ]
    for label, kind, payload, relevant in mails:
        description = trigger(kind, payload, relevant)
        result.append(Case(label, "nota_correo",
                           lambda kind=kind, payload=payload, description=description:
                           service.mail_note({"tipo": kind, **compact(payload)}, description),
                           {"sin cifras": no_digits("nota")}, demo=True))
    labels = ["cierre-relevante", "cierre-semanas-7-8", "cierre-otro-tramo", "cierre-tramo-desconocido"]
    expected = ["anticipar_acopio", "sin_accion", "sin_accion", "confirmar_tramo"]
    for label, closure, strategy in zip(labels, closures, expected):
        checks = {f"estrategia {strategy}": equals("estrategia_recomendada", strategy)}
        if strategy == "anticipar_acopio":
            checks["acopio 300 UF"] = equals("costo_acopio_uf", 300)
        result.append(Case(label, "responder_cierre_vial",
                           lambda closure=closure: service.respond_to_closure("B", closure, logistics),
                           checks, demo=True))

    def closure_from_text() -> Run:
        """El recorrido de la interfaz: Mistral lee el aviso en texto y OpenRouter responde al cierre leído."""
        reading = service.interpret_notice(service.DEMO_TEXTS["aviso"], logistics)
        closure = service.closure_from_notice(reading.output)
        if closure is None:
            return reading
        return service.respond_to_closure("B", closure, logistics)

    result.append(Case("cierre-desde-aviso", "responder_cierre_vial", closure_from_text, {
        "estrategia anticipar_acopio": equals("estrategia_recomendada", "anticipar_acopio"),
        "acopio 300 UF": equals("costo_acopio_uf", 300),
    }, demo=True))
    return result + workspace_cases()


WORKSPACE = Path(__file__).resolve().parents[3] / "datasets/demo/workspace.json"
# Resultado esperado de cada caso del espacio de trabajo (mismo criterio que las reglas locales de la interfaz).
CASE_STATES = {
    "p01": ["no_viable", "no_viable", "viable"], "p02": ["no_viable", "faltan_datos", "viable"],
    "p03": ["no_viable", "viable"], "p04": ["no_viable", "viable"], "p05": ["no_viable", "viable"],
    "p06": ["viable", "viable"],
}
CASE_TOPICS = {("p01", 0): "Plazo", ("p01", 1): "Coordinación", ("p02", 0): "Coordinación", ("p03", 0): "Plazo",
               ("p04", 0): "Logística", ("p05", 0): "Presupuesto"}
# Semanas y categorías admitidas de cada aviso de la bandeja.
NOTICES = {
    "p01-acceso": ([3, 4], {"Logística"}), "p03-ventanas": ([3], {"Costos"}), "p04-grua": ([3, 4], {"Logística", "Recursos"}),
    "p02-climatizacion": ([2, 3], {"Suministros", "Logística"}), "p05-portones": ([5], {"Costos"}),
    "p01-acero": ([3, 4], {"Costos"}), "p02-electrico": ([3], {"Diseño"}), "p05-grua": ([5], {"Recursos", "Logística"}),
    "p01-permiso": ([2, 3], {"Permisos"}), "p03-lluvia": ([4], {"Clima"}), "p04-acero": ([3, 4], {"Costos"}),
    "p05-permiso": ([2, 3], {"Permisos"}), "p01-moldajes": ([4], {"Recursos", "Suministros", "Logística"}),
    "p02-inspeccion": ([6], {"Permisos"}), "p01-lluvia": ([4], {"Clima"}), "p03-acceso": ([4, 5], {"Diseño"}),
    "p04-lluvia": ([4], {"Clima"}),
}
EXCEEDS = {"p01-acceso", "p03-ventanas", "p04-grua", "p02-climatizacion", "p05-portones", "p01-acero", "p05-grua",
           "p01-permiso", "p04-acero", "p05-permiso", "p01-moldajes", "p02-inspeccion", "p03-acceso"}


def workspace_cases() -> list[Case]:
    """Los casos y avisos del espacio de trabajo: al grabarlos, la plataforma los reproduce sin red."""
    data = json.loads(WORKSPACE.read_text(encoding="utf-8"))
    projects = {item["id"]: {"name": item["nombre"], "location": item["ubicacion"]} for item in data["proyectos"]}
    result = []
    for project_id, texts in data["casos"].items():
        for index, text in enumerate(texts):
            checks = {f"estado {CASE_STATES[project_id][index]}": equals("estado", CASE_STATES[project_id][index]),
                      "dos o más alternativas": lambda output: len(output.get("alternativas", [])) >= 2}
            if (project_id, index) in CASE_TOPICS:
                checks[f"tema {CASE_TOPICS[project_id, index]}"] = equals("tema", CASE_TOPICS[project_id, index])
            result.append(Case(f"caso-{project_id}-{len(texts) - index}", "revisar_caso",
                               lambda project=projects[project_id], text=text: service.review_case(project, text),
                               checks, demo=True))
    for item in data["bandeja"]:
        weeks, categories = NOTICES[item["id"]]
        follow: dict = {}

        def flow(item=item, follow=follow) -> Run:
            """Como la plataforma: Mistral lee el aviso y revisa el caso que propone, para ofrecer respuestas."""
            project = projects[item["proyecto"]]
            reading = service.classify_notice(project, item)
            if reading.status == "ok":
                follow["review"] = service.review_case(project, reading.output["caso"])
            return reading

        checks = {
            f"semanas {weeks}": equals("semanas", weeks),
            "categoría": lambda output, categories=categories: output.get("categoria") in categories,
            "respuestas del agente": lambda output, follow=follow: (
                follow.get("review") is not None and follow["review"].status == "ok"
                and len(follow["review"].output["alternativas"]) >= 2),
        }
        if item["id"] in EXCEEDS:
            checks["prioridad Alta"] = equals("prioridad", "Alta")
        result.append(Case(f"aviso-{item['id']}", "clasificar_aviso", flow, checks, demo=True))
    return result


def score(case: Case, run: Run) -> dict:
    results = {}
    for name, check in case.checks.items():
        try:
            results[name] = bool(check(run.output))
        except Exception:  # un criterio mal formado cuenta como fallo
            results[name] = False
    return {
        "id": case.id, "task": case.task, "tier": run.tier, "status": run.status, "source": run.source,
        "provider": run.provider, "model": run.model, "tokens_in": run.tokens_in, "tokens_out": run.tokens_out,
        "latency_ms": run.latency_ms, "steps": sum(1 for item in run.steps if item["type"] in ("tool", "final")),
        "checks": results, "passed": all(results.values()) and run.status == "ok", "errors": run.errors,
        "output": run.output,
    }
