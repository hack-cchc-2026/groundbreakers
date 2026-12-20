"""Agente de Ingeniería: revisa el proceso de ingeniería del proyecto subido.

No necesita base de datos: lee las especialidades y los documentos de la ficha y, si hay un cambio de
diseño, qué etapas debe volver a revisar. Cada etapa queda como presente, declarada sin documento,
faltante o por revisar por el cambio, con el documento que hay que agregar o actualizar.
"""

from __future__ import annotations

# (clave, nombre, documentos que la respaldan, especialidad que la declara, se reabre si el cambio
#  agrega pisos, se reabre si crece la planta)
ETAPAS = (
    ("arquitectura", "Proyecto de arquitectura", {"plano_base", "planos_arquitectura"}, "arquitectura", True, True),
    ("estructura", "Cálculo estructural", {"memoria_calculo", "calculo_estructural", "planos_estructura"}, "estructura", True, True),
    ("sanitario", "Proyecto sanitario", {"plano_sanitario", "proyecto_sanitario"}, "sanitario", True, True),
    ("electrico", "Proyecto eléctrico", {"plano_electrico", "proyecto_electrico"}, "electrico", True, True),
    ("eett", "Especificaciones técnicas", {"eett"}, None, True, True),
    ("presupuesto", "Presupuesto por partidas", {"presupuesto"}, None, True, True),
)
NOMBRES = {clave: nombre for clave, nombre, *_ in ETAPAS}


def evaluar(ficha: dict, base: dict | None = None, retirados: set[str] | frozenset = frozenset()) -> dict:
    """`base` es la ficha antes del cambio (None si no hay cambio). `retirados`, documentos quitados del expediente."""
    documentos = set(ficha.get("documentos_presentes") or []) - set(retirados)
    especialidades = {item.strip().casefold() for item in ficha.get("especialidades") or []}
    if ficha.get("budget_items"):
        documentos.add("presupuesto")
    mas_pisos = bool(base) and (ficha.get("pisos") or 0) > (base.get("pisos") or 0)
    mas_planta = bool(base) and (ficha.get("superficie_planta_m2") or 0) > (base.get("superficie_planta_m2") or 0)

    etapas = []
    for clave, nombre, respaldos, especialidad, por_pisos, por_planta in ETAPAS:
        presentes = sorted(documentos & respaldos)
        if presentes:
            estado = "PRESENTE"
        elif especialidad and especialidad in especialidades:
            estado = "DECLARADA_SIN_DOCUMENTO"
        else:
            estado = "FALTA"
        reabre = (mas_pisos and por_pisos) or (mas_planta and por_planta)
        etapas.append({"etapa": clave, "nombre": nombre, "estado": estado, "documentos": presentes,
                       "documento_esperado": sorted(respaldos)[0], "revisar_por_cambio": reabre})

    hallazgos = []
    faltan = [etapa for etapa in etapas if etapa["estado"] != "PRESENTE"]
    if faltan:
        criticas = [etapa for etapa in faltan if etapa["etapa"] in ("estructura", "sanitario")]
        hallazgos.append({
            "kind": "missing_info", "severity": "high" if criticas and (mas_pisos or mas_planta) else "medium",
            "title": "Etapas de ingeniería sin documento en el expediente",
            "detail": "; ".join(
                f"{etapa['nombre']}: " + ("especialidad declarada, falta el documento" if etapa["estado"] == "DECLARADA_SIN_DOCUMENTO"
                                          else "no está en el expediente")
                for etapa in faltan) + ".",
            "target": "documentos_presentes",
            "needs": [f"{etapa['nombre']} ({etapa['documento_esperado']})" for etapa in faltan],
            "compliance": "no_verificable",
        })
    if mas_pisos or mas_planta:
        cambio = " y ".join(parte for parte in (
            f"pasa de {base['pisos']} a {ficha['pisos']} pisos" if mas_pisos else "",
            f"la planta crece de {base['superficie_planta_m2']} a {ficha['superficie_planta_m2']} m²" if mas_planta else "",
        ) if parte)
        revisar = [etapa["nombre"] for etapa in etapas if etapa["revisar_por_cambio"] and etapa["etapa"] != "arquitectura"]
        hallazgos.append({
            "kind": "recommendation", "severity": "medium", "title": "El cambio reabre la ingeniería",
            "detail": (f"El proyecto {cambio}. Hay que volver a revisar: {', '.join(revisar)}. "
                       "El cálculo estructural debe verificar la nueva carga antes de ofertar."),
            "target": "documentos_presentes",
        })
    return {"etapas": etapas, "cambio": {"mas_pisos": mas_pisos, "mas_planta": mas_planta}, "hallazgos": hallazgos}
