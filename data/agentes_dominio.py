import json
from pathlib import Path

from agente_match import cargar_datos, ejecutar_match


def evaluar_normativa(alternativa: dict, ubicacion: dict) -> dict:
    """Cruza pisos y altura contra el límite base de la zona EA5 de Providencia."""
    limite = ubicacion["limite_base"]
    pisos_excedidos = max(0, alternativa["pisos"] - limite["pisos_max"])
    altura_excedida = max(0, alternativa["altura_m"] - limite["altura_max_m"])
    cumple = pisos_excedidos == 0 and altura_excedida == 0

    return {
        "agente": "Normativa",
        "alternativa_id": alternativa["id"],
        "estado": "CUMPLE" if cumple else "CONFLICTO",
        "resumen": (
            "Dentro del límite base de altura y pisos."
            if cumple
            else f"Excede límite base en {pisos_excedidos} piso(s) y {altura_excedida} m."
        ),
        "detalle": {
            "pisos": alternativa["pisos"],
            "pisos_max": limite["pisos_max"],
            "altura_m": alternativa["altura_m"],
            "altura_max_m": limite["altura_max_m"],
        },
        "fuente": ubicacion["norma_referencia"],
    }


def evaluar_costos_y_plazos(
    alternativa: dict,
    parametros_comerciales: dict,
    externalidad: dict,
    costo_acopio_uf: int | None = None,
    semanas_cierre_override: list[int] | None = None,
) -> dict:
    """
    Calcula el costo total, margen y plazo.
    Incluye control de falsas alarmas si el cierre vial no coincide con las entregas.
    """
    precio_venta = parametros_comerciales["precio_venta_fijo_uf"]
    margen_minimo = parametros_comerciales["margen_minimo_pct"]
    costo_max_permitido = parametros_comerciales["costo_maximo_permitido_uf"]

    semanas_cierre = semanas_cierre_override or externalidad["semanas_cierre"]
    semanas_entrega = externalidad["semanas_entrega"]
    hay_conflicto_fechas = bool(set(semanas_cierre) & set(semanas_entrega))

    # Si no hay conflicto de fechas, se retira el costo de acopio (control de falsa alarma)
    acopio_aplicado = (
        (costo_acopio_uf if costo_acopio_uf is not None else 300)
        if hay_conflicto_fechas
        else 0
    )
    semanas_extra = 1 if hay_conflicto_fechas else 0

    costo_total = alternativa["costo_directo_uf"] + acopio_aplicado
    margen_pct = round(((precio_venta - costo_total) / precio_venta) * 100, 2)
    holgura_uf = costo_max_permitido - costo_total

    if not hay_conflicto_fechas:
        accion = "Sin alerta de acceso: se recupera cálculo original"
        semaforo = "VERDE"
    elif margen_pct > margen_minimo:
        accion = "Revisar con el equipo"
        semaforo = "AMARILLO"
    elif margen_pct == margen_minimo:
        accion = "Advertir límite exacto"
        semaforo = "NARANJA"
    else:
        accion = "Pedir otra alternativa"
        semaforo = "ROJO"

    return {
        "agente": "Costos y Plazos",
        "alternativa_id": alternativa["id"],
        "estado_semaforo": semaforo,
        "accion_agente": accion,
        "hay_conflicto_vial": hay_conflicto_fechas,
        "semanas_cierre": semanas_cierre,
        "semanas_entrega": semanas_entrega,
        "costo_directo_uf": alternativa["costo_directo_uf"],
        "costo_acopio_uf": acopio_aplicado,
        "costo_total_uf": costo_total,
        "costo_maximo_permitido_uf": costo_max_permitido,
        "holgura_uf": holgura_uf,
        "margen_venta_pct": margen_pct,
        "margen_minimo_pct": margen_minimo,
        "plazo_total_semanas": alternativa["plazo_semanas"] + semanas_extra,
        "fuente": externalidad["fuente"],
    }


def evaluar_ingenieria(match_resultado: dict, borradores: list[dict]) -> dict:
    """
    Contrasta el resultado del Agente de Match con las revisiones sanitarias
    y adjunta el borrador de consulta cuando hay antecedentes pendientes o críticos.
    """
    if match_resultado["estado"] == "PENDIENTE":
        return {
            "agente": "Ingeniería",
            "estado": "FALTAN_DATOS",
            "resumen": match_resultado["motivo"],
            "consulta_sugerida": match_resultado["consulta_sugerida"],
            "alertas_altas": 0,
            "borradores_consulta": borradores,
        }

    altas = [
        c
        for c in match_resultado["antecedentes_comparables"]
        if c["riesgo"] == "ALTO"
    ]
    return {
        "agente": "Ingeniería",
        "estado": "REVISAR_INTERFERENCIAS" if altas else "SIN_OBSERVACIONES",
        "resumen": (
            f"Se detectaron {len(altas)} antecedentes sanitarios de riesgo ALTO "
            "para validar con el proyectista."
        ),
        "alertas_altas": len(altas),
        "borradores_consulta": borradores,
    }


def evaluar_todo(
    datos: dict,
    alternativa_id: str = "B",
    costo_acopio_uf: int = 300,
    semanas_cierre_override: list[int] | None = None,
    incluir_plano_sanitario: bool = True,
) -> dict:
    alternativa = next(
        a for a in datos["alternativas_ampliacion"] if a["id"] == alternativa_id
    )
    match_res = ejecutar_match(datos, incluir_plano_sanitario=incluir_plano_sanitario)

    return {
        "project_id": datos["project_id"],
        "alternativa_evaluada": alternativa["id"],
        "normativa": evaluar_normativa(alternativa, datos["ubicacion"]),
        "costos_y_plazos": evaluar_costos_y_plazos(
            alternativa,
            datos["parametros_comerciales"],
            datos["externalidad_cierre_vial"],
            costo_acopio_uf=costo_acopio_uf,
            semanas_cierre_override=semanas_cierre_override,
        ),
        "ingenieria": evaluar_ingenieria(
            match_res, datos.get("borradores_consulta_proveedores", [])
        ),
    }


if __name__ == "__main__":
    datos_demo = cargar_datos()
    print("--- ESCENARIO BASE (B, acopio 300 UF, cierre sem 3-4) ---")
    print(json.dumps(evaluar_todo(datos_demo, "B", 300), indent=2, ensure_ascii=False))
    print("\n--- PRUEBA FALSA ALARMA (cierre sem 7-8) ---")
    print(
        json.dumps(
            evaluar_todo(datos_demo, "B", 300, semanas_cierre_override=[7, 8]),
            indent=2,
            ensure_ascii=False,
        )
    )