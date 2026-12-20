"""Agente de Plazos sobre el proyecto subido.

Lee el plazo de la ficha (`plazo_dias`), el plazo adicional de cada alternativa, el máximo que acepta el
mandante y, si Match se activó, cuánto duraron obras antiguas comparables. Todo se compara en días
enteros; un plazo desconocido (`null`) se informa como faltante y no se supone.
"""

from __future__ import annotations

from statistics import median

MIN_COMPARABLES_PLAZO = 3


def evaluar(ficha: dict, restricciones: dict, alternativas: list[dict], plazos_comparables: list[int] | None = None) -> dict:
    plazo_obra = ficha.get("plazo_dias")
    maximo = restricciones.get("plazo_extra_max_dias")
    filas = []
    for alternativa in alternativas:
        extra = alternativa.get("plazo_dias")
        if extra is None or maximo is None:
            estado = "SIN_DATO"
        elif extra > maximo:
            estado = "EXCEDE"
        elif extra == maximo:
            estado = "EN_EL_LIMITE"
        else:
            estado = "HOLGURA"
        filas.append({
            "alternativa": alternativa["id"], "etiqueta": alternativa.get("label"), "plazo_extra_dias": extra,
            "plazo_max_dias": maximo, "estado": estado,
            "holgura_dias": None if estado == "SIN_DATO" else maximo - extra,
            "plazo_total_dias": None if plazo_obra is None or extra is None else plazo_obra + extra,
        })

    hallazgos = []
    if plazo_obra is None:
        hallazgos.append({
            "kind": "missing_info", "severity": "medium", "title": "El expediente no trae el plazo de la obra",
            "detail": ("Sin plazo base no se puede calcular el plazo total de cada alternativa. Agregar el plazo en "
                       "días al expediente o corregirlo en la ficha."),
            "target": "plazo_dias", "needs": ["Plazo de la obra en días"], "compliance": "no_verificable",
        })
    excede = [fila for fila in filas if fila["estado"] == "EXCEDE"]
    limite = [fila for fila in filas if fila["estado"] == "EN_EL_LIMITE"]
    if excede or limite:
        partes = [f"{fila['alternativa']} suma {fila['plazo_extra_dias']} días" for fila in excede + limite]
        hallazgos.append({
            "kind": "impact", "severity": "high" if excede else "low",
            "title": ("Alternativas fuera del plazo del mandante" if excede else "Alternativas en el límite del plazo"),
            "detail": (f"El mandante acepta hasta {maximo} días adicionales: " + "; ".join(partes) + "."
                       + (f" Quedan fuera: {', '.join(fila['alternativa'] for fila in excede)}." if excede else "")),
            "target": "plazo_dias", "compliance": "no_cumple" if excede else "cumple",
        })

    comparables = [valor for valor in (plazos_comparables or []) if valor is not None]
    referencia = None
    if plazo_obra is not None and len(comparables) >= MIN_COMPARABLES_PLAZO:
        referencia = {"n": len(comparables), "mediana_dias": median(comparables), "min_dias": min(comparables),
                      "max_dias": max(comparables)}
        if plazo_obra < referencia["min_dias"]:
            hallazgos.append({
                "kind": "risk", "severity": "medium", "title": "Plazo más corto que el de obras similares",
                "detail": (f"El expediente fija {plazo_obra} días; {len(comparables)} obras antiguas comparables tardaron "
                           f"entre {referencia['min_dias']} y {referencia['max_dias']} días (mediana {referencia['mediana_dias']})."),
                "target": "plazo_dias",
            })
    return {"plazo_obra_dias": plazo_obra, "alternativas": filas, "referencia_historica": referencia,
            "hallazgos": hallazgos}
