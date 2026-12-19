"""Deterministic fixture calculations for the Providencia demo."""

from copy import deepcopy
from decimal import Decimal
import json
from pathlib import Path

ROOT = Path(__file__).resolve().parents[3]
DESIGN_FIELDS = ("pisos", "altura_m", "superficie_planta_m2", "superficie_total_m2")


def load_case() -> tuple[dict, dict]:
    mock = ROOT / "planning/contracts/mock_data.json"
    dataset = ROOT / "datasets/demo/providencia.json"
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
    exceeds = sheet["pisos"] > rule["pisos_max"] or sheet["altura_m"] > rule["altura_max_m"]
    detail = (
        f"El ejemplo tiene {sheet['pisos']} pisos y {sheet['altura_m']} m. "
        f"La referencia general EA5 indica hasta {rule['pisos_max']} pisos y {rule['altura_max_m']} m. "
        "La zona del predio es un supuesto y falta un CIP real."
    )
    return {
        "id": f"{version['version_id']}-ea5",
        "agent": "regulatory",
        "kind": "compliance",
        "severity": "high" if exceeds else "medium",
        "title": "Excede la referencia EA5 del ejercicio" if exceeds else "Verificar zona y CIP",
        "detail": detail,
        "target": "location.zona_prc",
        "compliance": "no_verificable",
        "evidence": [
            rule["evidence"],
            *sheet["field_evidence"]["location.zona_prc"],
            *sheet["field_evidence"]["altura_m"],
        ],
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
