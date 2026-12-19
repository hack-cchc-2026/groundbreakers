import json
from pathlib import Path

try:
    from .agente_match import cargar_datos, ejecutar_match
    from .agentes_dominio import comparar_alternativas, evaluar_todo
except ImportError:
    from agente_match import cargar_datos, ejecutar_match
    from agentes_dominio import comparar_alternativas, evaluar_todo

OUTPUT_PATH = Path(__file__).resolve().parent / "respuestas_grabadas.json"


def generar_respaldo() -> dict:
    datos = cargar_datos()

    respaldo = {
        "project_id": datos["project_id"],
        "linea_base": datos["linea_base"],
        "match_normal": ejecutar_match(datos, incluir_plano_sanitario=True),
        "match_sin_plano": ejecutar_match(datos, incluir_plano_sanitario=False),
        "match_sin_historial": ejecutar_match(datos, antecedentes_override=[]),
        "ranking_con_cierre_acopio_300": comparar_alternativas(datos, costo_acopio_uf=300),
        "ranking_sin_cierre": comparar_alternativas(
            datos, costo_acopio_uf=300, semanas_cierre_override=[7, 8]
        ),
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
            "alternativa_B_esperar_desvio": evaluar_todo(
                datos, "B", estrategia="esperar_desvio"
            ),
            "alternativa_B_aviso_ambiguo": evaluar_todo(
                datos, "B", ubicacion_confirmada_override=False
            ),
            "alternativa_B_sin_plano_sanitario": evaluar_todo(
                datos, "B", costo_acopio_uf=300, incluir_plano_sanitario=False
            ),
            "alternativa_B_sin_historial": evaluar_todo(
                datos, "B", costo_acopio_uf=300, antecedentes_override=[]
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
    print(f"Total escenarios: {len(data['escenarios'])}")