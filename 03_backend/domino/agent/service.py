"""Entradas de cada tarea a partir del estado de la demo, y conversión de sus salidas.

La API y el despachador de correos usan estas funciones; así el modelo recibe siempre
la misma forma de datos y las respuestas grabadas se reproducen.
"""

from math import ceil

from .loop import Run, run

TRAMOS = {
    "acceso-camiones": "Acceso principal de camiones de la obra (entregas de materiales)",
    "acceso-secundario": "Acceso secundario de la obra",
}
WEEK = 7


def weeks(start_day: int, end_day: int) -> list[int]:
    """Semanas de obra que toca un rango de días (la semana 1 va del día 1 al 7)."""
    return list(range(ceil(start_day / WEEK), ceil(end_day / WEEK) + 1))


def consolidate(findings: list[dict], dataset: dict) -> tuple[str, str]:
    """Estado de la evaluación a partir de los hallazgos y los antecedentes del expediente."""
    if any(item["severity"] == "critical" for item in findings):
        return "riesgo_critico", "Hay un hallazgo crítico que detiene la oferta."
    if any(item.get("compliance") == "no_verificable" for item in findings):
        if dataset["expediente"].get("cip") is None:
            return "info_insuficiente", "La zona y el CIP del predio quedan pendientes de confirmación."
        return "info_insuficiente", "Hay hallazgos que no se pueden verificar con los antecedentes actuales."
    if any(item.get("compliance") == "no_cumple" for item in findings):
        return "requiere_correcciones", "Hay hallazgos que no cumplen la referencia normativa."
    return "listo_revision", "Los hallazgos quedan listos para revisión profesional."


def solution_request(constraints: dict, changes: list[dict] | None = None) -> str:
    """Solicitud del mandante en palabras, desde las restricciones de la oferta y el cambio pedido."""
    text = (
        f"El mandante pide sumar al menos {constraints['area_extra_min_m2']} m² al proyecto, con un plazo adicional "
        f"máximo de {constraints['plazo_extra_max_dias']} días, manteniendo el precio de venta de "
        f"{constraints['precio_venta_uf']} UF y un margen mínimo de {round(constraints['margen_min_ratio'] * 100)} %."
    )
    if changes:
        text += " Propuesta inicial: " + ", ".join(
            f"{item['param']} de {item['before']} a {item['after']}" for item in changes
        ) + "."
    return text


# Nombres en español de los agentes de dominio: el resumen se muestra tal cual en la interfaz.
AGENT_NAMES = {
    "match": "Match de proyectos históricos", "regulatory": "Normativa",
    "cost_schedule": "Costos y plazos", "engineering": "Ingeniería",
}


def summarize_evaluation(version: dict, findings: list[dict], status_reason: str) -> Run:
    sheet = version["sheet"]
    return run("resumir_evaluacion", {
        "version": {
            "version": version["version"], "pisos": sheet["pisos"], "altura_m": sheet["altura_m"],
            "superficie_planta_m2": sheet["superficie_planta_m2"], "superficie_total_m2": sheet["superficie_total_m2"],
        },
        "hallazgos": [
            {
                "agente": AGENT_NAMES.get(item["agent"], item["agent"]), "titulo": item["title"], "detalle": item["detail"],
                "severidad": item["severity"], "cumplimiento": item.get("compliance"),
                "requiere_revision_humana": item.get("requires_human", False),
            }
            for item in findings
        ],
        "motivo_estado": status_reason,
        "origen_datos": "simulado",
    })


def interpret_change(text: str, base_sheet: dict) -> Run:
    return run("interpretar_solicitud", {
        "solicitud": text,
        "linea_base": {
            "pisos": base_sheet["pisos"], "superficie_planta_m2": base_sheet["superficie_planta_m2"],
            "superficie_total_m2": base_sheet["superficie_total_m2"], "altura_entrepiso_m": base_sheet["altura_entrepiso_m"],
        },
    })


def interpret_notice(text: str, delivery: dict) -> Run:
    first, last = delivery["delivery_start_day"], delivery["delivery_end_day"]
    return run("interpretar_aviso", {
        "aviso": text,
        "tramos_de_la_obra": [{"id": key, "descripcion": value} for key, value in TRAMOS.items()],
        "calendario": {
            "regla": "La semana N de obra va del día 7·N−6 al día 7·N.",
            "semanas": [{"semana": week, "dia_inicio": week * WEEK - WEEK + 1, "dia_fin": week * WEEK}
                        for week in range(1, 13)],
            "entregas_programadas": {"segment_id": delivery["delivery_segment"], "dia_inicio": first, "dia_fin": last},
        },
    })


# Textos del recorrido de la demo. Sus respuestas están grabadas, así que con DEMO_REPLAY=1 la
# interfaz los procesa con el modelo sin red. La interfaz los recibe desde /api/agent/status.
DEMO_TEXTS = {
    "solicitud": "El mandante quiere construir dos pisos más sobre el edificio.",
    "aviso": ("La Municipalidad de Providencia informa el cierre total del acceso principal de camiones de la obra "
              "durante las semanas 3 y 4 de obra por trabajos de repavimentación."),
}


def closure_from_notice(reading: dict) -> dict | None:
    """El aviso estructurado que recibe `/api/events/external`, o None si la lectura no fija los días."""
    if not (reading.get("dia_inicio") and reading.get("dia_fin")):
        return None
    return {
        "segment_id": reading.get("segment_id"), "start_day": reading["dia_inicio"], "end_day": reading["dia_fin"],
        "evidence": {"source_type": "external", "ref": reading.get("fuente") or "aviso_en_texto",
                     "locator": reading.get("tramo_mencionado"), "data_origin": "simulado"},
    }


def propose_solution(request: str, scenario: dict | None = None) -> Run:
    return run("proponer_solucion", {"solicitud": request, "escenario": scenario or {}})


def respond_to_closure(alternative_id: str, closure: dict, delivery: dict) -> Run:
    segment = closure.get("segment_id")
    return run("responder_cierre_vial", {
        "alternativa_id": alternative_id,
        "aviso": {
            "segment_id": segment,
            "semanas_cierre": weeks(closure["start_day"], closure["end_day"]),
            "fuente": (closure.get("evidence") or {}).get("ref"),
        },
        "entregas": {
            "segment_id": delivery["delivery_segment"],
            "semanas": weeks(delivery["delivery_start_day"], delivery["delivery_end_day"]),
        },
    })


def mail_note(event: dict, description: str) -> Run:
    return run("nota_correo", {"evento": event, "descripcion": description})


def site(project: dict) -> dict:
    """Lo que el modelo sabe de la obra: nombre y ubicación (el resto está en el texto)."""
    return {"nombre": project["name"], "ubicacion": project["location"]}


def review_case(project: dict, text: str) -> Run:
    return run("revisar_caso", {"obra": site(project), "caso": text.strip(), "origen_datos": "simulado"})


def classify_notice(project: dict, entry: dict) -> Run:
    notice = {key: entry[key] for key in ("canal", "origen", "remitente", "asunto", "texto") if entry.get(key)}
    return run("clasificar_aviso", {"obra": site(project), "aviso": notice, "origen_datos": "simulado"})


def answer_question(question: str, comuna: str = "Providencia") -> Run:
    """Pregunta normativa o de mercado respondida con la base de conocimiento en Neon (datos reales con cita)."""
    return run("consultar_conocimiento", {"pregunta": question.strip(), "comuna": comuna, "origen_datos": "real"})
