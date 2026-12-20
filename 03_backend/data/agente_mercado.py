"""Agente de Mercado (P1): entorno construido, precios de venta y topografía alrededor del predio.

Todo se calcula aquí con reglas reproducibles: medianas, percentiles, valor de venta y relación con el
precio del contrato. Un modelo de lenguaje puede explicar el resultado, pero no lo calcula.
Los datos de `05_datos/mercado/comunas.json` son sintéticos hasta reemplazarlos por los buscados.

Semántica de los datos: `null` es desconocido (no se usa ni se cuenta como cero); una lista vacía es
ausencia de resultados.
"""

from __future__ import annotations

from fractions import Fraction
import json
from math import ceil, floor
from pathlib import Path
from statistics import median, quantiles

RUTA_MERCADO = Path(__file__).resolve().parents[2] / "05_datos" / "mercado" / "comunas.json"
MIN_COMPARABLES_PRECIO = 3
MIN_EDIFICIOS_ALTURA = 3
ESTADOS_CON_PRECIO = ("en_venta", "vendido")


def cargar_mercado(ruta: Path = RUTA_MERCADO) -> dict:
    return json.loads(Path(ruta).read_text(encoding="utf-8"))


def comunas_disponibles(mercado: dict) -> list[str]:
    return [item["comuna"] for item in mercado["comunas"]]


def _cuartiles(valores: list) -> dict | None:
    """p25, mediana y p75 con el método inclusivo. None si no hay valores."""
    if not valores:
        return None
    if len(valores) == 1:
        p25 = p50 = p75 = valores[0]
    else:
        p25, p50, p75 = quantiles(valores, n=4, method="inclusive")
    return {"n": len(valores), "min": min(valores), "p25": p25, "mediana": median(valores), "p75": p75,
            "max": max(valores)}


def _redondear(valor) -> float | int | None:
    if valor is None:
        return None
    valor = float(valor)
    return int(valor) if valor.is_integer() else round(valor, 2)


def _mostrar(cuartiles: dict | None) -> dict | None:
    return None if cuartiles is None else {key: _redondear(value) for key, value in cuartiles.items()}


def _fmt(valor) -> str:
    valor = _redondear(valor)
    if isinstance(valor, float):
        return f"{valor:,.2f}".replace(",", "X").replace(".", ",").replace("X", ".")
    return f"{valor:,}".replace(",", ".")


def analizar_mercado(
    datos: dict,
    mercado: dict,
    comuna: str,
    alternativa_id: str = "B",
    costo_total_uf: int | None = None,
    radio_m: int | None = None,
) -> dict:
    """Analiza el entorno de `comuna` para la alternativa dada del caso.

    `costo_total_uf` es el costo de la alternativa en el escenario evaluado (con acopio, si lo hay).
    Si se omite, se usa su costo directo.
    """
    zona = next((item for item in mercado["comunas"] if item["comuna"] == comuna), None)
    if zona is None:
        raise ValueError(f"Sin datos de mercado para {comuna}. Disponibles: {', '.join(comunas_disponibles(mercado))}.")
    alternativa = next((item for item in datos["alternativas_ampliacion"] if item["id"] == alternativa_id), None)
    if alternativa is None:
        raise ValueError(f"La alternativa {alternativa_id} no existe en el caso.")

    supuestos = mercado["supuestos"]
    radio = radio_m if radio_m is not None else supuestos["radio_m"]

    # 1. Edificios del entorno: dentro del radio, con su motivo si quedan fuera.
    cercanos, excluidos = [], []
    for edificio in zona["entorno"]:
        if edificio["distancia_m"] is None:
            excluidos.append({"id": edificio["id"], "motivo": "distancia desconocida"})
        elif edificio["distancia_m"] > radio:
            excluidos.append({"id": edificio["id"], "motivo": f"a {edificio['distancia_m']} m, fuera del radio de {radio} m"})
        else:
            cercanos.append(edificio)

    # 2. Precios de venta: residenciales en venta o vendidos, con precio conocido.
    residenciales = [item for item in cercanos if item["destino"] == "residencial"]
    con_precio = [item for item in residenciales
                  if item["estado"] in ESTADOS_CON_PRECIO and item["precio_uf_m2"] is not None]
    sin_precio = [item["id"] for item in residenciales if item not in con_precio]
    precios = _cuartiles([item["precio_uf_m2"] for item in con_precio])
    if precios is None:
        estado_precio = "SIN_DATOS"
    elif precios["n"] < MIN_COMPARABLES_PRECIO:
        estado_precio = "INSUFICIENTE"
    else:
        estado_precio = "SUFICIENTE"

    # 3. Altura del entorno, con todos los edificios cercanos de pisos conocidos.
    pisos = _cuartiles([item["pisos"] for item in cercanos if item["pisos"] is not None])
    if pisos is None:
        posicion = "SIN_DATOS"
    elif pisos["n"] < MIN_EDIFICIOS_ALTURA:
        posicion = "INSUFICIENTE"
    elif alternativa["pisos"] <= pisos["p75"]:
        posicion = "EN_LINEA"
    elif alternativa["pisos"] <= pisos["max"]:
        posicion = "ALTO_PARA_EL_ENTORNO"
    else:
        posicion = "SOBRE_EL_ENTORNO"

    # 4. Topografía.
    topografia = zona.get("topografia") or {}
    pendiente = topografia.get("pendiente_pct")
    umbral = supuestos["pendiente_pct"]
    if pendiente is None:
        clase_pendiente = "DESCONOCIDA"
    elif pendiente >= umbral["alta"]:
        clase_pendiente = "ALTA"
    elif pendiente >= umbral["moderada"]:
        clase_pendiente = "MODERADA"
    else:
        clase_pendiente = "PLANA"

    # 5. Valor de venta de la superficie nueva y relación con el precio del contrato (fracciones exactas).
    comercial = datos["parametros_comerciales"]
    precio_contrato = comercial["precio_venta_fijo_uf"]
    minimo = Fraction(str(comercial["margen_minimo_pct"]))
    costo = costo_total_uf if costo_total_uf is not None else alternativa["costo_directo_uf"]
    precio_minimo = ceil(Fraction(costo) / (1 - minimo / 100))   # precio que deja el margen mínimo
    rango = supuestos["relacion_contrato_venta_pct"]
    superficie = alternativa["superficie_adicional_m2"]
    vendible = Fraction(superficie) * Fraction(str(supuestos["factor_vendible"]))
    valor = None
    if estado_precio == "SUFICIENTE" and superficie > 0:
        valor_venta = vendible * Fraction(precios["mediana"])
        relacion = Fraction(precio_contrato) / valor_venta * 100
        tope = floor(valor_venta * Fraction(rango["max"]) / 100)
        piso = ceil(valor_venta * Fraction(rango["min"]) / 100)
        valor = {
            "superficie_vendible_m2": _redondear(vendible),
            "precio_mediano_uf_m2": _redondear(precios["mediana"]),
            "valor_venta_estimado_uf": _redondear(valor_venta),
            "relacion_contrato_venta_pct": _redondear(relacion),
            "rango_relacion_pct": rango,
            "precio_contrato_en_rango_uf": {"min": piso, "max": tope},
            "_relacion": relacion, "_tope": tope, "_piso": piso, "_valor": valor_venta,
        }

    # 6. Recomendaciones, todas con cifras calculadas arriba.
    recomendaciones = []
    nota_rango = (" El rango es un supuesto pendiente de validar con un mentor."
                  if supuestos.get("relacion_origen", "supuesto") != "real" else "")
    if valor is None:
        recomendaciones.append({
            "tema": "precio", "nivel": "INFORMATIVO",
            "mensaje": (f"No hay suficientes ventas comparables en {radio} m ({precios['n'] if precios else 0} de "
                        f"{MIN_COMPARABLES_PRECIO}): no se estima el valor de venta.") if superficie > 0
                       else "La alternativa no agrega superficie: no hay valor de venta que estimar.",
        })
    elif precio_minimo > precio_contrato:
        if precio_minimo <= valor["_tope"]:
            recomendaciones.append({
                "tema": "precio", "nivel": "ACCION",
                "mensaje": (f"Con {_fmt(costo)} UF de costo, el margen mínimo pide un precio de {_fmt(precio_minimo)} UF. "
                            f"Ese precio es el {_fmt(Fraction(precio_minimo) / valor['_valor'] * 100)} % "
                            f"del valor de venta estimado ({_fmt(valor['valor_venta_estimado_uf'])} UF), dentro del rango "
                            f"de {rango['min']}–{rango['max']} %: hay base para renegociar con el mandante." + nota_rango),
            })
        else:
            recomendaciones.append({
                "tema": "precio", "nivel": "ALERTA",
                "mensaje": (f"El margen mínimo pide {_fmt(precio_minimo)} UF, sobre el máximo razonable de "
                            f"{_fmt(valor['_tope'])} UF para el entorno: renegociar no basta, conviene otra alternativa." + nota_rango),
            })
    elif valor["_relacion"] < rango["min"]:
        recomendaciones.append({
            "tema": "precio", "nivel": "OPORTUNIDAD",
            "mensaje": (f"El contrato ({_fmt(precio_contrato)} UF) es el {_fmt(valor['_relacion'])} % del valor de venta "
                        f"estimado, bajo el {rango['min']} % del rango: la ampliación le rinde mucho al mandante. "
                        f"Subir el precio a {_fmt(valor['_piso'])} UF lo dejaría recién en el borde inferior del rango." + nota_rango),
        })
    elif valor["_relacion"] > rango["max"]:
        recomendaciones.append({
            "tema": "precio", "nivel": "ALERTA",
            "mensaje": (f"El contrato es el {_fmt(valor['_relacion'])} % del valor de venta estimado, sobre el "
                        f"{rango['max']} %: al mandante le queda poco margen; no conviene subir el precio." + nota_rango),
        })
    else:
        recomendaciones.append({
            "tema": "precio", "nivel": "INFORMATIVO",
            "mensaje": (f"El contrato es el {_fmt(valor['_relacion'])} % del valor de venta estimado, dentro del "
                        f"rango de {rango['min']}–{rango['max']} %." + nota_rango),
        })

    if posicion == "INSUFICIENTE":
        recomendaciones.append({"tema": "entorno", "nivel": "INFORMATIVO",
                                "mensaje": (f"Solo {pisos['n']} edificio(s) cercano(s) con pisos conocidos; se necesitan "
                                            f"{MIN_EDIFICIOS_ALTURA} para comparar la altura con el entorno.")})
    elif pisos is not None:
        textos = {
            "EN_LINEA": f"{alternativa['pisos']} pisos quedan en línea con el entorno (p75 {_fmt(pisos['p75'])} pisos).",
            "ALTO_PARA_EL_ENTORNO": (f"{alternativa['pisos']} pisos superan al 75 % de los edificios cercanos "
                                     f"(p75 {_fmt(pisos['p75'])}); considerar sombras y vistas en la venta."),
            "SOBRE_EL_ENTORNO": (f"{alternativa['pisos']} pisos superan a todos los edificios cercanos "
                                 f"(máximo {_fmt(pisos['max'])}); esperar observaciones de vecinos."),
        }
        recomendaciones.append({"tema": "entorno", "nivel": "INFORMATIVO" if posicion == "EN_LINEA" else "ALERTA",
                                "mensaje": textos[posicion] + " No reemplaza la revisión normativa."})

    if clase_pendiente in ("MODERADA", "ALTA"):
        recomendaciones.append({
            "tema": "topografia", "nivel": "ALERTA",
            "mensaje": (f"Pendiente de {_fmt(pendiente)} % ({clase_pendiente.lower()}): Ingeniería debe revisar cotas de "
                        "excavación y de la conexión sanitaria antes de cerrar el costo."),
        })
    elif clase_pendiente == "DESCONOCIDA":
        recomendaciones.append({"tema": "topografia", "nivel": "INFORMATIVO",
                                "mensaje": "Sin dato de pendiente para el predio."})

    if valor is not None:
        valor = {key: value for key, value in valor.items() if not key.startswith("_")}
    return {
        "agente": "Mercado",
        "project_id": datos["project_id"],
        "comuna": comuna,
        "alternativa_id": alternativa_id,
        "radio_m": radio,
        "precios": {"estado": estado_precio, "uf_m2": _mostrar(precios),
                    "comparables": [item["id"] for item in con_precio], "residenciales_sin_precio": sin_precio,
                    "referencia_comuna": zona.get("referencia_comuna")},
        "entorno": {"pisos": _mostrar(pisos), "pisos_alternativa": alternativa["pisos"], "posicion": posicion,
                    "edificios": [{key: item[key] for key in ("id", "nombre", "distancia_m", "pisos", "altura_m",
                                                               "destino", "estado", "precio_uf_m2", "fuente",
                                                               "localizador", "fecha")} for item in cercanos],
                    "excluidos": excluidos},
        "topografia": {**topografia, "clase": clase_pendiente},
        "valor": valor,
        "precio_contrato_uf": precio_contrato,
        "costo_total_uf": costo,
        "precio_minimo_para_margen_uf": precio_minimo,
        "recomendaciones": recomendaciones,
        "supuestos": {key: supuestos[key] for key in ("factor_vendible", "relacion_contrato_venta_pct", "pendiente_pct")},
        "origen_datos": zona.get("origen_dato") or mercado.get("origen_datos", "desconocido"),
        "advertencias": zona.get("advertencias", []),
    }


if __name__ == "__main__":
    from agente_match import cargar_datos

    caso, mercado = cargar_datos(), cargar_mercado()
    for nombre in comunas_disponibles(mercado):
        resultado = analizar_mercado(caso, mercado, nombre, "B", costo_total_uf=17800)
        print(f"--- {nombre}")
        for item in resultado["recomendaciones"]:
            print(f"[{item['tema']}/{item['nivel']}] {item['mensaje']}")
