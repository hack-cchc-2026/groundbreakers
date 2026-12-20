"""Deterministic fixture calculations for the Providencia demo."""

from copy import deepcopy
from decimal import Decimal
import json
from pathlib import Path

ROOT = Path(__file__).resolve().parents[3]
DESIGN_FIELDS = ("pisos", "altura_m", "superficie_planta_m2", "superficie_total_m2")


def load_case() -> tuple[dict, dict]:
    mock = ROOT / "02_planificacion/contracts/mock_data.json"
    dataset = ROOT / "05_datos/demo/providencia.json"
    return json.loads(mock.read_text(encoding="utf-8")), json.loads(dataset.read_text(encoding="utf-8"))


def project_versions(fixture: dict) -> list[dict]:
    base = fixture["project_version"]
    versions = [base]
    for revision in fixture["revisions"][1:]:
        candidate = deepcopy(base)
        candidate.update(
            version=revision["version"], version_id=revision["version_id"],
            created_at=f"{revision['evidence']['date']}T00:00:00Z",
        )
        for field in DESIGN_FIELDS:
            candidate["sheet"][field] = revision[field]
            candidate["sheet"]["field_evidence"][field] = [revision["evidence"]]
        versions.append(candidate)
    return versions


def regulatory_finding(version: dict, dataset: dict) -> dict:
    rule = dataset["referencia_normativa"]
    sheet = version["sheet"]
    checks = {"pisos": rule["pisos_max"], "altura_m": rule["altura_max_m"]}
    missing = [field for field in checks if sheet[field] is None]
    exceeds = any(sheet[field] is not None and sheet[field] > limit for field, limit in checks.items())
    detail = (
        f"El ejemplo tiene {sheet['pisos']} pisos y {sheet['altura_m']} m. "
        f"La referencia general EA5 indica hasta {rule['pisos_max']} pisos y {rule['altura_max_m']} m. "
        "La zona del predio es un supuesto y falta un CIP real."
    )
    if missing:
        detail = (
            f"Faltan datos del expediente: {', '.join(missing)}. "
            f"La referencia general EA5 indica hasta {rule['pisos_max']} pisos y {rule['altura_max_m']} m. "
            "La zona del predio es un supuesto y falta un CIP real."
        )
    return {
        "id": f"{version['version_id']}-ea5",
        "agent": "regulatory",
        "kind": "compliance",
        "severity": "high" if exceeds else "medium",
        "title": ("Excede la referencia EA5 del ejercicio" if exceeds else
                  "Verificar geometría, zona y CIP" if missing else "Verificar zona y CIP"),
        "detail": detail,
        "target": "location.zona_prc",
        "compliance": "no_verificable",
        "evidence": [
            rule["evidence"],
            *sheet["field_evidence"].get("location.zona_prc", []),
            *sheet["field_evidence"].get("altura_m", []),
        ],
        **({"needs": missing} if missing else {}),
        "data_origin": "simulado",
        "confidence": 1.0,
        "requires_human": True,
    }


def offer_metrics(case: dict, area: int, cost: int, days: int) -> dict:
    limits = case["constraints"]
    sale = Decimal(str(limits["precio_venta_uf"]))
    min_margin = Decimal(str(limits["margen_min_ratio"]))
    margin = (sale - cost) / sale
    return {
        "area_extra_m2": area,
        "costo_extra_uf": cost,
        "plazo_extra_dias": days,
        "margen_ratio": float(margin),
        "holgura_uf": float(sale * (1 - min_margin) - cost),
        "incumple": (
            area < limits["area_extra_min_m2"]
            or days > limits["plazo_extra_max_dias"]
            or margin < min_margin
        ),
    }


def alternatives(fixture: dict, evaluation_id: str) -> list[dict]:
    case = fixture["case_inputs"]
    base = case["base"]
    base_area = base["pisos"] * base["superficie_planta_m2"]
    results = []
    for scenario in case["alternatives"]:
        area = scenario["pisos"] * scenario["superficie_planta_m2"]
        height = scenario["pisos"] * base["altura_entrepiso_m"]
        exceeds = height > case["zone"]["altura_max_m"] or scenario["pisos"] > case["zone"]["pisos_max"]
        cost, days = scenario["costo_uf"], scenario["plazo_dias"]
        metrics = offer_metrics(case, area - base_area, cost, days)
        fails = metrics.pop("incumple")
        results.append({
            "id": f"{evaluation_id}-{scenario['id']}",
            "evaluation_id": evaluation_id,
            "title": scenario["label"],
            "changes": [
                {"param": field, "before": base[field], "after": scenario[field]}
                for field in ("pisos", "superficie_planta_m2") if base[field] != scenario[field]
            ],
            "impact": {"cost_uf_p50": cost, "schedule_days": days, "method": "Caso simulado"},
            "compliance": {"altura": "no_verificable"},
            "risks": ["Excede los límites EA5 del ejercicio"] if exceeds else ["Zona y CIP por confirmar"],
            "evaluated_by": ["regulatory", "cost_schedule"],
            "selected": False,
            "offer_metrics": {
                **metrics,
                "status": "incumple" if fails or exceeds else "pendiente",
                "evidence": fixture["agent_input"]["offer_constraints"]["evidence"],
                "data_origin": "simulado",
            },
        })
    return results


def closure_impact(fixture: dict, closure: dict) -> dict:
    case = fixture["case_inputs"]
    logistics = case["logistics"]
    segment = closure["segment_id"]
    if segment is None:
        return {"relevant": None, "reason": "Confirmar el tramo antes de reevaluar.", "options": []}
    overlaps = (
        segment == logistics["delivery_segment"]
        and closure["start_day"] <= logistics["delivery_end_day"]
        and closure["end_day"] >= logistics["delivery_start_day"]
    )
    if not overlaps:
        return {"relevant": False, "reason": "El tramo o las fechas no coinciden.", "options": []}
    scenario = next(item for item in alternatives(fixture, "simulacion") if item["id"] == "simulacion-B")
    baseline = scenario["offer_metrics"]
    days, area, cost = (baseline[key] for key in ("plazo_extra_dias", "area_extra_m2", "costo_extra_uf"))
    return {
        "relevant": True,
        "reason": "El cierre coincide con el tramo y las fechas de entrega simulados.",
        "options": [
            {"action": "esperar", **offer_metrics(
                case, area, cost + logistics["wait_extra_uf"], days + logistics["wait_extra_days"]
            )},
            *[
                {"action": "acopiar", "acopio_uf": storage, **offer_metrics(
                    case, area, cost + storage, days + logistics["storage_extra_days"]
                )}
                for storage in logistics["storage_costs_uf"]
            ],
        ],
    }


def storage_scenario(fixture: dict, storage_uf: int, alternative_id: str = "B") -> dict:
    """Recalcula la respuesta «anticipar y acopiar» con un costo de acopio cualquiera.

    Es el control en vivo del PDF (p. 19): el jurado cambia el costo del acopio y la pantalla
    muestra el dato nuevo, su fuente, el cálculo y la acción que requiere revisión humana.
    Las cifras salen de `offer_metrics`, las mismas que usa el cierre vial.
    """
    case = fixture["case_inputs"]
    limits, logistics = case["constraints"], case["logistics"]
    scenario = next(item for item in alternatives(fixture, "simulacion") if item["id"] == f"simulacion-{alternative_id}")
    base = scenario["offer_metrics"]
    area, cost, days = (base[key] for key in ("area_extra_m2", "costo_extra_uf", "plazo_extra_dias"))

    def metrics(storage: int) -> dict:
        return offer_metrics(case, area, cost + storage, days + logistics["storage_extra_days"])

    result = metrics(storage_uf)
    reference_uf = logistics["storage_costs_uf"][0]
    sale = Decimal(str(limits["precio_venta_uf"]))
    max_storage = float(sale * (1 - Decimal(str(limits["margen_min_ratio"]))) - cost)
    if result["incumple"]:
        verdict, action = "pedir_otra_alternativa", "Pedir otra alternativa"
    elif result["holgura_uf"] == 0:
        verdict, action = "limite_exacto", "Advertir límite exacto"
    else:
        verdict, action = "revisar_con_equipo", "Revisar con el equipo"
    constraint_evidence = fixture["agent_input"]["offer_constraints"]["evidence"]
    path = "02_planificacion/contracts/mock_data.json"
    inputs = [
        {"field": "acopio_uf", "label": "Costo del acopio", "value": storage_uf, "unit": "UF",
         "source": {"source_type": "usuario", "ref": "ingreso en pantalla", "data_origin": "simulado"}},
        {"field": "costo_alternativa_uf", "label": f"Costo de la alternativa {alternative_id}", "value": cost, "unit": "UF",
         "source": {"source_type": "fixture", "ref": path, "locator": f"case_inputs.alternatives[{alternative_id}].costo_uf",
                    "data_origin": "simulado"}},
        {"field": "precio_venta_uf", "label": "Precio de venta", "value": limits["precio_venta_uf"], "unit": "UF",
         "source": {**constraint_evidence[0], "path": f"{path} · case_inputs.constraints.precio_venta_uf"}},
        {"field": "margen_min_ratio", "label": "Margen mínimo", "value": limits["margen_min_ratio"], "unit": "ratio",
         "source": {**constraint_evidence[0], "path": f"{path} · case_inputs.constraints.margen_min_ratio"}},
        {"field": "plazo_extra_acopio_dias", "label": "Plazo extra por anticipar", "value": logistics["storage_extra_days"],
         "unit": "días", "source": {"source_type": "fixture", "ref": path,
                                    "locator": "case_inputs.logistics.storage_extra_days", "data_origin": "simulado"}},
    ]
    query = None
    if verdict != "revisar_con_equipo":
        margin = Decimal(str(result["margen_ratio"])) * 100
        query = {
            "destinatario": "Oficina técnica",
            "asunto": f"Acopio de {storage_uf} UF: la alternativa {alternative_id} "
                      + ("queda en el margen mínimo" if verdict == "limite_exacto" else "deja de cumplir el margen mínimo"),
            "cuerpo": (
                f"Con un acopio de {storage_uf} UF, la alternativa {alternative_id} cuesta {result['costo_extra_uf']} UF "
                f"y deja un margen de {margin:.2f} % sobre {limits['precio_venta_uf']} UF de venta "
                f"(mínimo {Decimal(str(limits['margen_min_ratio'])) * 100:.0f} %). "
                f"El acopio máximo que conserva el margen es {max_storage:.0f} UF. "
                + ("Confirmar si se acepta operar sin holgura." if verdict == "limite_exacto"
                   else "Negociar el acopio, ajustar el precio con el mandante o evaluar otra alternativa.")
            ),
            "estado": "pendiente_aprobacion_humana",
        }
    return {
        "alternative_id": alternative_id,
        "acopio_uf": storage_uf,
        "formula": "margen = (precio de venta − costo del cambio) / precio de venta",
        "metrics": result,
        "reference": {"acopio_uf": reference_uf, **metrics(reference_uf)},
        "max_acopio_uf": max_storage,
        "verdict": verdict,
        "action": action,
        "requires_human_review": True,
        "query": query,
        "inputs": inputs,
        "data_origin": "simulado",
    }


WITHDRAWABLE_DOCUMENTS = {"plano_sanitario": "Plano sanitario"}


def sanitary_pending_finding(version: dict, history: dict | None) -> dict:
    """Prueba en vivo del PDF (p. 11): sin plano sanitario, Ingeniería no puede cerrar la revisión.

    No inventa el trazado: deja la revisión pendiente y dice qué dato necesita para resolverla.
    """
    context = (f"{history['sanitary_adjustment_count']} de {history['eligible_count']} proyectos antiguos comparables "
               "tuvieron ajustes en la red sanitaria, pero sin el plano " if history and history["sanitary_adjustment_count"]
               else "Sin el plano ")
    return {
        "id": f"{version['version_id']}-sanitario-pendiente",
        "agent": "engineering",
        "kind": "missing_info",
        "severity": "medium",
        "title": "Revisión sanitaria pendiente: falta el plano sanitario",
        "detail": (
            f"Se retiró el plano sanitario del expediente. {context}"
            "Ingeniería no puede contrastar el trazado con la nueva planta. La revisión queda pendiente."
        ),
        "needs": ["Plano sanitario vigente con el trazado de la red", "Cota de conexión al colector"],
        "target": "plano_sanitario",
        "compliance": "no_verificable",
        "evidence": history["evidence"][:1] if history else [],
        "data_origin": "simulado",
        "confidence": 1.0,
        "requires_human": True,
    }
