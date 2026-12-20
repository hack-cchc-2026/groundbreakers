"""Aplica los datos reales de la base de conocimiento al caso que usan los agentes de dominio.

Funciones puras: reciben la foto de la base (ver `03_backend/domino/kb/snapshot.py`) y devuelven una copia
del caso. Sin foto, el caso queda igual y sigue siendo simulado. Cada dato real conserva su cita y su
origen (`real` o `pendiente_validacion_mentor`).

Qué conecta hoy, por agente:
- Normativa: pisos y altura máximos, constructibilidad, ocupación de suelo y subdivisión de la zona.
- Costos: margen mínimo (supuesto pendiente de validar) y valor de la UF.
- Mercado: edificios del entorno con precios publicados.
- Match, Ingeniería y Plazos: la base no trae datos; siguen con el caso simulado.
"""

from __future__ import annotations

from copy import deepcopy
from fractions import Fraction
from math import floor
from statistics import median

MIN_UNIDADES_POR_EDIFICIO = 2   # misma regla que la base: un edificio cuenta con 2 precios por unidad o más


def regla_base(foto: dict, comuna: str, zona: str) -> dict | None:
    """La regla base de la zona (la que trae pisos y altura), o None si la base no la tiene."""
    reglas = (foto.get("comunas", {}).get(comuna) or {}).get("normas", {}).get(zona) or []
    return next((regla for regla in reglas if regla.get("pisos_max_base") is not None), None)


def parametro(foto: dict, clave: str) -> dict | None:
    return (foto.get("parametros") or {}).get(clave)


def aplicar(datos: dict, foto: dict | None) -> dict:
    """Copia del caso con los datos reales disponibles y un registro de qué se usó y de dónde salió."""
    caso = deepcopy(datos)
    fuentes = {agente: [] for agente in ("Normativa", "Costos", "Mercado", "Match", "Ingeniería", "Plazos")}
    caso["fuentes_datos"] = {"foto": None, "por_agente": fuentes}
    if not foto:
        return caso
    caso["fuentes_datos"]["foto"] = {"origen": foto.get("origen_foto"), "consultado": foto.get("consultado")}
    ubicacion = caso["ubicacion"]

    regla = regla_base(foto, ubicacion["comuna"], ubicacion["zona_prc"])
    if regla:
        limite = ubicacion["limite_base"]
        for campo, clave in (("pisos_max", "pisos_max_base"), ("altura_max_m", "altura_max_base_m")):
            if regla[clave] is not None:
                limite[campo] = regla[clave]
        ubicacion["norma_real"] = {key: regla.get(key) for key in (
            "rule_id", "constructibilidad_max", "ocupacion_suelo_max", "ocupacion_suelo_pisos_superiores",
            "subdivision_minima_m2", "cita_exacta", "cita_textual_breve", "pagina_pdf", "url_fuente", "origen_dato",
            "requiere_revision_humana")}
        fuentes["Normativa"].append({"dato": "norma de la zona " + ubicacion["zona_prc"], "cita": regla["cita_exacta"],
                                     "url": regla["url_fuente"], "origen_dato": regla["origen_dato"]})

    margen = parametro(foto, "margen_minimo_constructora_pct")
    if margen and margen.get("valor") is not None:
        comercial = caso["parametros_comerciales"]
        comercial["margen_minimo_pct"] = float(margen["valor"])
        comercial["costo_maximo_permitido_uf"] = floor(
            Fraction(comercial["precio_venta_fijo_uf"]) * (1 - Fraction(str(margen["valor"])) / 100))
        fuentes["Costos"].append({"dato": "margen mínimo", "cita": margen["fuente"], "url": margen.get("url_fuente"),
                                  "origen_dato": margen["origen_dato"]})
    uf = parametro(foto, "uf_fecha_demo")
    if uf and uf.get("valor") is not None:
        caso["valor_uf"] = {"clp": uf["valor"], "fecha": uf["fecha_referencia"], "fuente": uf["fuente"],
                            "url": uf.get("url_fuente"), "origen_dato": uf["origen_dato"]}
        fuentes["Costos"].append({"dato": f"UF del {uf['fecha_referencia']}", "cita": uf["fuente"],
                                  "url": uf.get("url_fuente"), "origen_dato": uf["origen_dato"]})

    for comuna, datos_comuna in (foto.get("comunas") or {}).items():
        con_precio = [item for item in datos_comuna.get("edificios", [])
                      if len(item.get("unidades") or []) >= MIN_UNIDADES_POR_EDIFICIO]
        if datos_comuna.get("edificios"):
            fuentes["Mercado"].append({"dato": f"{len(datos_comuna['edificios'])} edificios en {comuna}, "
                                               f"{len(con_precio)} con precios por unidad",
                                       "cita": "precios publicados por las inmobiliarias", "url": None,
                                       "origen_dato": "real"})
    return caso


def mercado_desde_foto(foto: dict, comuna: str, supuestos: dict) -> dict | None:
    """Comuna en el formato de `05_datos/mercado/comunas.json`, armada con los edificios reales.

    El precio de cada edificio es la mediana de UF/m² de sus unidades publicadas; con menos de 2 unidades
    queda desconocido (`null`). Pisos y topografía que la base no trae quedan en `null`.
    """
    datos_comuna = (foto.get("comunas") or {}).get(comuna)
    if not datos_comuna or not datos_comuna.get("edificios"):
        return None
    entorno = []
    for item in datos_comuna["edificios"]:
        valores = [unidad["uf_por_m2"] for unidad in item.get("unidades") or [] if unidad.get("uf_por_m2") is not None]
        precio = round(median(valores), 2) if len(valores) >= MIN_UNIDADES_POR_EDIFICIO else None
        entorno.append({
            "id": item["id"], "nombre": item["nombre"], "distancia_m": item["distancia_m"], "pisos": item.get("pisos"),
            "altura_m": None, "destino": item["destino"],
            "estado": "en_venta" if item["estado"] == "en_venta" else item["estado"],
            "precio_uf_m2": precio, "anio_permiso": None, "unidades_disponibles": len(valores) or None,
            "fuente": item.get("fuente_nombre"), "localizador": item.get("url_fuente") or item["id"],
            "fecha": item.get("fecha_dato"), "origen_dato": item.get("origen_dato"),
        })
    return {"comuna": comuna, "referencia_comuna": None, "topografia": None, "entorno": entorno, "origen_dato": "real",
            "advertencias": ["Precios «desde» publicados por las inmobiliarias, no precios de cierre.",
                             "UF/m² sobre superficie útil; algunos precios incluyen estacionamiento y bodega."]}


def supuestos_mercado(foto: dict | None, supuestos: dict) -> dict:
    """Usa el rango de costo sobre venta de la base (supuesto pendiente de validar) si lo trae."""
    resultado = deepcopy(supuestos)
    rango = parametro(foto or {}, "ratio_costo_construccion_sobre_venta_pct")
    if rango and rango.get("valor_rango"):
        minimo, maximo = rango["valor_rango"]
        resultado["relacion_contrato_venta_pct"] = {"min": minimo, "max": maximo}
        resultado["relacion_origen"] = rango["origen_dato"]
    return resultado
