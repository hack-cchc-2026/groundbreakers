import json
from pathlib import Path

DATA_PATH = Path(__file__).resolve().parent.parent / "mock_data.json"


def cargar_datos(ruta: Path = DATA_PATH) -> dict:
    with open(ruta, "r", encoding="utf-8") as f:
        return json.load(f)


def ejecutar_match(
    datos: dict,
    umbral_similitud: float = 0.5,
    incluir_plano_sanitario: bool = True,
) -> dict:
    """
    Compara el proyecto actual con el historial de la constructora.
    Retorna los casos comparables, los excluidos (con justificación)
    y los antecedentes pendientes si falta el plano sanitario.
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
            "antecedentes_comparables": [],
            "casos_excluidos": [],
        }

    antecedentes = datos.get("agente_match_antecedentes_sanitarios", [])
    comparables = []
    excluidos = []

    for caso in antecedentes:
        if caso.get("incluido") and caso.get("similitud", 0) >= umbral_similitud:
            comparables.append(
                {
                    "id": caso["id"],
                    "obra": caso["obra"],
                    "similitud": caso["similitud"],
                    "hallazgo": caso["hallazgo"],
                    "riesgo": caso["riesgo"],
                    "trazabilidad": {
                        "fuente": caso["fuente"],
                        "ubicacion": caso.get("celda") or f"pág. {caso.get('pagina')}",
                        "fecha": caso["fecha"],
                    },
                }
            )
        else:
            excluidos.append(
                {
                    "id": caso["id"],
                    "obra": caso["obra"],
                    "similitud": caso["similitud"],
                    "motivo_exclusion": caso.get(
                        "motivo_exclusion",
                        f"Similitud bajo el umbral ({umbral_similitud}).",
                    ),
                    "trazabilidad": {
                        "fuente": caso["fuente"],
                        "ubicacion": caso.get("celda") or f"pág. {caso.get('pagina')}",
                        "fecha": caso["fecha"],
                    },
                }
            )

    return {
        "project_id": datos["project_id"],
        "estado": "OK",
        "total_comparables": len(comparables),
        "total_excluidos": len(excluidos),
        "antecedentes_comparables": comparables,
        "casos_excluidos": excluidos,
    }


if __name__ == "__main__":
    datos_demo = cargar_datos()
    resultado = ejecutar_match(datos_demo)
    print(json.dumps(resultado, indent=2, ensure_ascii=False))