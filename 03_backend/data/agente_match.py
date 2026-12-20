import json
from pathlib import Path

DATA_PATH = Path(__file__).resolve().parents[2] / "05_datos" / "mock_data.json"


def cargar_datos(ruta: Path = DATA_PATH) -> dict:
    with open(ruta, "r", encoding="utf-8") as f:
        return json.load(f)


def similitud_proporcional(actual: float, historico: float) -> float:
    return max(0.0, 1.0 - abs(historico - actual) / actual) if actual > 0 and historico > 0 else 0.0


def similitud_conjuntos(actual: set, historico: set) -> float:
    union = actual | historico
    return len(actual & historico) / len(union) if union else 0.0


def calcular_similitud(proyecto_actual: dict, caso: dict) -> tuple[float, list[str]]:
    """Calcula similitud ponderada (0 a 1) y explica diferencias relevantes."""
    score = 0.0
    diferencias = []

    if caso.get("uso") == proyecto_actual.get("uso"):
        score += 0.35
    else:
        diferencias.append(
            f"Distinta tipología ({caso.get('uso')} vs {proyecto_actual.get('uso')})"
        )

    if caso.get("comuna") == proyecto_actual.get("comuna"):
        score += 0.15
    else:
        diferencias.append(
            f"Distinta comuna ({caso.get('comuna')} vs {proyecto_actual.get('comuna')})"
        )

    if caso.get("redes_sanitarias_relevantes") and proyecto_actual.get(
        "redes_sanitarias_relevantes"
    ):
        score += 0.20
    else:
        diferencias.append("Sin redes sanitarias comparables")

    mat_actual = set(proyecto_actual.get("materiales", []))
    mat_caso = set(caso.get("materiales", []))
    if mat_actual or mat_caso:
        jaccard = similitud_conjuntos(mat_actual, mat_caso)
        score += 0.15 * jaccard
        if jaccard == 0:
            diferencias.append("Sin materiales en común")

    sup_actual = float(proyecto_actual.get("superficie_total_m2") or 0)
    sup_caso = float(caso.get("superficie_m2") or 0)
    score += 0.15 * similitud_proporcional(sup_actual, sup_caso)

    return round(score, 2), diferencias


def ejecutar_match(
    datos: dict,
    umbral_similitud: float = 0.5,
    incluir_plano_sanitario: bool = True,
    antecedentes_override: list[dict] | None = None,
) -> dict:
    """
    Compara el proyecto actual con el historial de la constructora.
    Retorna los casos comparables, los excluidos (con motivo calculado),
    la estadística del historial y el estado PENDIENTE o SIN_HISTORIAL.
    """
    if not incluir_plano_sanitario:
        return {
            "project_id": datos["project_id"],
            "estado": "PENDIENTE",
            "motivo": "Falta plano sanitario actual para validar interferencias y cotas.",
            "consulta_sugerida": (
                "Favor adjuntar el plano sanitario vigente para cruzar con el historial "
                "y confirmar cotas de excavación."
            ),
            "estadistica_historial": None,
            "antecedentes_comparables": [],
            "casos_excluidos": [],
        }

    proyecto_actual = datos.get(
        "proyecto_actual_match",
        {
            "uso": "residencial",
            "comuna": datos.get("ubicacion", {}).get("comuna", "Providencia"),
            "superficie_total_m2": 2400,
            "materiales": ["hormigon", "tabiqueria", "pvc_sanitario"],
            "redes_sanitarias_relevantes": True,
        },
    )
    antecedentes = (
        antecedentes_override
        if antecedentes_override is not None
        else datos.get("agente_match_antecedentes_sanitarios", [])
    )

    comparables = []
    excluidos = []

    for caso in antecedentes:
        similitud, diferencias = calcular_similitud(proyecto_actual, caso)
        trazabilidad = {
            "fuente": caso["fuente"],
            "ubicacion": caso.get("celda") or f"pág. {caso.get('pagina')}",
            "fecha": caso["fecha"],
        }

        if similitud >= umbral_similitud:
            comparables.append(
                {
                    "id": caso["id"],
                    "obra": caso["obra"],
                    "similitud": similitud,
                    "modificacion_sanitaria": caso.get("modificacion_sanitaria", False),
                    "sobrecosto_uf": caso.get("sobrecosto_uf", 0),
                    "version_plano": caso.get("version_plano"),
                    "partida_afectada": caso.get("partida_afectada"),
                    "documento_costo": caso.get("documento_costo"),
                    "hallazgo": caso.get("hallazgo", ""),
                    "riesgo": caso.get("riesgo", "BAJO"),
                    "diferencias_relevantes": diferencias,
                    "trazabilidad": trazabilidad,
                }
            )
        else:
            motivo = "; ".join(diferencias) or f"Similitud bajo umbral ({umbral_similitud})."
            excluidos.append(
                {
                    "id": caso["id"],
                    "obra": caso["obra"],
                    "similitud": similitud,
                    "motivo_exclusion": f"{motivo}.",
                    "trazabilidad": trazabilidad,
                }
            )

    comparables.sort(key=lambda c: c["similitud"], reverse=True)

    if not comparables:
        return {
            "project_id": datos["project_id"],
            "estado": "SIN_HISTORIAL",
            "motivo": (
                "No existen proyectos comparables en el historial; las estimaciones "
                "sin cotización vigente quedan pendientes."
            ),
            "estadistica_historial": None,
            "total_comparables": 0,
            "total_excluidos": len(excluidos),
            "antecedentes_comparables": [],
            "casos_excluidos": excluidos,
        }

    con_modificacion = [c for c in comparables if c["modificacion_sanitaria"]]
    sobrecosto_medio = (
        round(
            sum(c["sobrecosto_uf"] for c in con_modificacion) / len(con_modificacion),
            1,
        )
        if con_modificacion
        else 0.0
    )

    return {
        "project_id": datos["project_id"],
        "estado": "OK",
        "total_comparables": len(comparables),
        "total_excluidos": len(excluidos),
        "estadistica_historial": {
            "comparables_con_modificacion_sanitaria": len(con_modificacion),
            "total_comparables": len(comparables),
            "sobrecosto_medio_uf": sobrecosto_medio,
            "nota_interpretacion": (
                "La frecuencia observada orienta la revisión; no equivale a una "
                "probabilidad fija ni suma el sobrecosto medio automáticamente."
            ),
        },
        "antecedentes_comparables": comparables,
        "casos_excluidos": excluidos,
    }


if __name__ == "__main__":
    datos_demo = cargar_datos()
    resultado = ejecutar_match(datos_demo)
    print(json.dumps(resultado, indent=2, ensure_ascii=False))
