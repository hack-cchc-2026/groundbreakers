import json
from pathlib import Path

from agente_match import cargar_datos, ejecutar_match
from agentes_dominio import evaluar_todo

OUTPUT_PATH = Path(__file__).resolve().parent / "respuestas_grabadas.json"


def generar_respaldo() -> dict:
    datos = cargar_datos()

    respaldo = {
        "project_id": datos["project_id"],
        "match_normal": ejecutar_match(datos, incluir_plano_sanitario=True),
        "match_sin_plano": ejecutar_match(datos, incluir_plano_sanitario=False),
        "escenarios": {
            "alternativa_A_conflicto_altura": evaluar_todo(
                datos, "A", costo_acopio_uf=0, semanas_cierre_override=[7, 8]
            ),
            "alternativa_B_sin_cierre_falsa_alarma": evaluar_todo(
                datos, "B", costo_acopio_uf=300, semanas_cierre_override=[7, 8]
            ),
            "alternativa_B_acopio_300_uf": evaluar_todo(
                datos, "B", costo_acopio_uf=300
            ),
            "alternativa_B_acopio_350_uf": evaluar_todo(
                datos, "B", costo_acopio_uf=350
            ),
            "alternativa_B_acopio_400_uf": evaluar_todo(
                datos, "B", costo_acopio_uf=400
            ),
            "alternativa_B_sin_plano_sanitario": evaluar_todo(
                datos, "B", costo_acopio_uf=300, incluir_plano_sanitario=False
            ),
            "alternativa_C_redistribucion": evaluar_todo(
                datos, "C", costo_acopio_uf=0, semanas_cierre_override=[7, 8]
            ),
            "alternativa_D_horizontal": evaluar_todo(
                datos, "D", costo_acopio_uf=0, semanas_cierre_override=[7, 8]
            ),
        },
    }

    with open(OUTPUT_PATH, "w", encoding="utf-8") as f:
        json.dump(respaldo, f, indent=2, ensure_ascii=False)

    return respaldo


if __name__ == "__main__":
    data = generar_respaldo()
    print(f"Respaldo generado en: {OUTPUT_PATH}")
    print(f"Escenarios guardados: {list(data['escenarios'].keys())}")