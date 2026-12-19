"""Agente Match sobre el proyecto subido: lo compara con los proyectos antiguos de la constructora.

Solo se activa si hay proyectos antiguos. Sin ellos no devuelve comparables ni inventa riesgos: informa
que no se activó. El puntaje sale de atributos de la ficha con pesos fijos; un atributo que falta en
cualquiera de los dos proyectos (`null`) no suma ni resta, y baja la confianza.

Forma de un proyecto antiguo (los campos desconocidos van en `null`):
    {"id", "nombre", "comuna", "tipologia", "pisos", "superficie_total_m2", "materialidad": [...],
     "plazo_dias", "ajuste_sanitario_uf", "hallazgo", "evidence": {...}, "data_origin", "fecha"}
"""

from __future__ import annotations

from statistics import mean

PESOS = {"tipologia": 0.30, "superficie_total_m2": 0.25, "pisos": 0.15, "comuna": 0.15, "materialidad": 0.15}
UMBRAL = 0.6
NUMEROS = {1: "Un", 2: "Dos", 3: "Tres", 4: "Cuatro", 5: "Cinco", 6: "Seis", 7: "Siete", 8: "Ocho", 9: "Nueve", 10: "Diez"}


def _proximidad(actual, historico) -> float | None:
    if actual is None or historico is None or max(actual, historico) <= 0:
        return None
    return max(0.0, 1 - abs(actual - historico) / max(actual, historico))


def _igual(actual, historico) -> float | None:
    if actual in (None, "") or historico in (None, ""):
        return None
    return 1.0 if str(actual).strip().casefold() == str(historico).strip().casefold() else 0.0


def _jaccard(actual, historico) -> float | None:
    actual, historico = set(actual or []), set(historico or [])
    if not actual or not historico:
        return None
    return len(actual & historico) / len(actual | historico)


def actual_desde_ficha(ficha: dict) -> dict:
    location = ficha.get("location") or {}
    return {"tipologia": ficha.get("typology"), "comuna": location.get("comuna"), "pisos": ficha.get("pisos"),
            "superficie_total_m2": ficha.get("superficie_total_m2"), "materialidad": ficha.get("materialidad") or [],
            "plazo_dias": ficha.get("plazo_dias")}


def puntuar(actual: dict, antiguo: dict) -> dict:
    """Puntaje 0–1 sobre los atributos conocidos en ambos; la confianza es el peso que sí se pudo comparar."""
    medidas = {
        "tipologia": _igual(actual["tipologia"], antiguo.get("tipologia")),
        "superficie_total_m2": _proximidad(actual["superficie_total_m2"], antiguo.get("superficie_total_m2")),
        "pisos": _proximidad(actual["pisos"], antiguo.get("pisos")),
        "comuna": _igual(actual["comuna"], antiguo.get("comuna")),
        "materialidad": _jaccard(actual["materialidad"], antiguo.get("materialidad")),
    }
    conocidos = {key: value for key, value in medidas.items() if value is not None}
    peso = sum(PESOS[key] for key in conocidos)
    puntaje = sum(PESOS[key] * value for key, value in conocidos.items()) / peso if peso else 0.0
    desglose = [{"attribute": key, "current": _mostrar(actual.get(key)), "historical": _mostrar(antiguo.get(key)),
                 "similarity": round(value, 3), "weight": PESOS[key]} for key, value in conocidos.items()]
    diferencias = []
    if medidas["comuna"] == 0:
        diferencias.append(f"Otra comuna ({antiguo.get('comuna')})")
    if medidas["superficie_total_m2"] is not None and medidas["superficie_total_m2"] < 0.85:
        diferencias.append(f"Superficie de {antiguo['superficie_total_m2']} m² frente a {actual['superficie_total_m2']} m²")
    if medidas["pisos"] is not None and medidas["pisos"] < 1:
        diferencias.append(f"{antiguo['pisos']} pisos frente a {actual['pisos']}")
    faltan = [key for key, value in medidas.items() if value is None]
    if faltan:
        diferencias.append("Sin dato para comparar: " + ", ".join(faltan))
    return {"puntaje": puntaje, "confianza": peso / sum(PESOS.values()), "desglose": desglose, "diferencias": diferencias}


def _mostrar(valor):
    if isinstance(valor, list):
        return ", ".join(valor) if valor else None
    return valor


def ejecutar(ficha: dict, antiguos: list[dict], k: int = 3, umbral: float = UMBRAL) -> dict:
    """Comparables del proyecto subido. `activo` es False si no hay proyectos antiguos."""
    if not antiguos:
        return {"activo": False, "motivo": "No hay proyectos antiguos cargados: Match no se activa.",
                "matches": [], "history_summary": None, "excluded": [], "findings": [], "plazos_comparables": []}
    actual = actual_desde_ficha(ficha)
    elegibles, excluidos = [], []
    for antiguo in antiguos:
        if actual["tipologia"] and antiguo.get("tipologia") and _igual(actual["tipologia"], antiguo["tipologia"]) == 0:
            excluidos.append({"historical_project_id": antiguo["id"], "reason": f"Tipología {antiguo['tipologia']}"})
        else:
            elegibles.append(antiguo)

    puntuados = []
    for antiguo in elegibles:
        resultado = puntuar(actual, antiguo)
        if resultado["puntaje"] >= umbral:
            puntuados.append((antiguo, resultado))
        else:
            excluidos.append({"historical_project_id": antiguo["id"],
                              "reason": f"Similitud {round(resultado['puntaje'], 2)} bajo el umbral de {umbral}"})
    puntuados.sort(key=lambda item: (-item[1]["puntaje"], item[0]["id"]))

    con_ajuste = [antiguo for antiguo, _ in puntuados if (antiguo.get("ajuste_sanitario_uf") or 0) > 0]
    conocidos = [antiguo for antiguo, _ in puntuados if antiguo.get("ajuste_sanitario_uf") is not None]
    evidencia = [antiguo["evidence"] for antiguo in con_ajuste if antiguo.get("evidence")]
    resumen = {
        "eligible_count": len(puntuados), "sanitary_adjustment_count": len(con_ajuste),
        "unknown_adjustment_count": len(puntuados) - len(conocidos),
        "mean_adjustment_uf": mean(a["ajuste_sanitario_uf"] for a in con_ajuste) if con_ajuste else None,
        "evidence": evidencia,
    } if puntuados else None

    matches = []
    for antiguo, resultado in puntuados[:k]:
        ajuste = antiguo.get("ajuste_sanitario_uf")
        riesgos = ([f"Ajuste sanitario de {ajuste} UF" + (f": {antiguo['hallazgo']}" if antiguo.get("hallazgo") else "")]
                   if ajuste else [])
        matches.append({
            "historical_project_id": antiguo["id"], "name": antiguo.get("nombre") or f"Proyecto {antiguo['id']}",
            "score": round(resultado["puntaje"], 3), "breakdown": resultado["desglose"],
            "text_score": round(resultado["puntaje"], 3),   # sin modelo de texto: igual al puntaje por atributos
            "differences": resultado["diferencias"], "recurring_risks": riesgos, "preliminary_estimate": None,
            "confidence": round(resultado["confianza"], 3),
            "explanation": (f"Comparado por {', '.join(item['attribute'] for item in resultado['desglose'])}."
                            if resultado["desglose"] else "Sin atributos comparables."),
            "evidence": [antiguo["evidence"]] if antiguo.get("evidence") else [],
            "data_origin": antiguo.get("data_origin") or "sintetico",
        })

    hallazgos = []
    if con_ajuste:
        n, total = len(con_ajuste), len(puntuados)
        hallazgos.append({
            "agent": "match", "kind": "risk", "severity": "medium", "title": "Revisar redes sanitarias",
            "detail": (f"{NUMEROS.get(n, str(n))} de {total} proyectos antiguos comparables registraron un ajuste sanitario "
                       f"(promedio {round(resumen['mean_adjustment_uf'])} UF); solicitar el trazado vigente y la cota de conexión."),
            "target": "plano_sanitario", "evidence": evidencia,
            "data_origin": _origen([antiguo for antiguo, _ in puntuados]), "confidence": round(
                min(resultado["confianza"] for _, resultado in puntuados), 3),
            "requires_human": True,
        })
    return {
        "activo": True, "motivo": None, "matches": matches, "history_summary": resumen, "excluded": excluidos,
        "findings": hallazgos,
        "plazos_comparables": [antiguo["plazo_dias"] for antiguo, _ in puntuados if antiguo.get("plazo_dias") is not None],
    }


def _origen(antiguos: list[dict]) -> str:
    origenes = {antiguo.get("data_origin") or "sintetico" for antiguo in antiguos}
    for origen in ("sintetico", "simulado", "historico", "real"):   # el menos confiable manda
        if origen in origenes:
            return origen
    return "sintetico"


def semilla_demo(dataset: dict, registros_sanitarios: list[dict]) -> list[dict]:
    """Proyectos antiguos sintéticos de la demo, con el hallazgo y la evidencia de su ajuste."""
    historicos = dataset.get("historicos") or {}
    por_ref = {item["id"]: item for item in registros_sanitarios}
    antiguos = []
    for item in historicos.get("proyectos", []):
        registro = por_ref.get(item.get("ref_ajuste"))
        antiguos.append({
            "id": item["id"], "nombre": item.get("nombre"), "comuna": historicos.get("comuna"),
            "tipologia": item.get("tipologia"), "pisos": item.get("pisos"), "superficie_total_m2": item.get("superficie_m2"),
            "materialidad": [], "plazo_dias": item.get("plazo_dias"), "ajuste_sanitario_uf": item.get("ajuste_sanitario_uf"),
            "hallazgo": registro["hallazgo"] if registro else None,
            "evidence": registro["evidence"] if registro else None,
            "data_origin": historicos.get("data_origin", "sintetico"), "fecha": str(item.get("ano")) if item.get("ano") else None,
        })
    return antiguos


def desde_ficha_subida(ficha: dict, identificador: str, fecha: str | None) -> dict:
    """Proyecto antiguo a partir de un expediente subido como histórico."""
    actual = actual_desde_ficha(ficha)
    evidencia = next(iter(ficha.get("field_evidence", {}).get("superficie_total_m2") or
                          ficha.get("field_evidence", {}).get("pisos") or []), None)
    return {
        "id": identificador, "nombre": ficha.get("name"), "comuna": actual["comuna"], "tipologia": actual["tipologia"],
        "pisos": actual["pisos"], "superficie_total_m2": actual["superficie_total_m2"], "materialidad": actual["materialidad"],
        "plazo_dias": actual["plazo_dias"], "ajuste_sanitario_uf": None, "hallazgo": None,
        "evidence": {**evidencia, "source_type": "historical_project"} if evidencia else None,
        "data_origin": "historico", "fecha": fecha,
    }
