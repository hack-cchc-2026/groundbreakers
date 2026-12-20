from fractions import Fraction
import json
from math import ceil

try:
    from .agente_match import cargar_datos, ejecutar_match
except ImportError:
    from agente_match import cargar_datos, ejecutar_match


def _evaluar_opcion_logistica(
    costo_directo: int,
    costo_extra: int,
    plazo_base: int,
    semanas_extra: int,
    precio_venta: int,
    margen_minimo: float,
    costo_max_permitido: int,
    plazo_max_semanas: int,
    hay_conflicto_fechas: bool,
) -> dict:
    costo_total = costo_directo + costo_extra
    margen_uf = precio_venta - costo_total
    margen_pct = round((margen_uf / precio_venta) * 100, 2)
    holgura_uf = costo_max_permitido - costo_total
    plazo_total = plazo_base + semanas_extra

    if margen_pct < margen_minimo or plazo_total > plazo_max_semanas:
        accion = (
            "Pedir otra alternativa (baja del margen mínimo o excede el plazo)"
            if not hay_conflicto_fechas
            else "Pedir otra alternativa"
        )
        semaforo = "ROJO"
    elif margen_pct == margen_minimo:
        accion = "Advertir límite exacto"
        semaforo = "NARANJA"
    elif not hay_conflicto_fechas:
        accion = "Sin alerta de acceso: se recupera cálculo original"
        semaforo = "VERDE"
    else:
        accion = "Revisar con el equipo"
        semaforo = "AMARILLO"

    return {
        "costo_extra_uf": costo_extra,
        "costo_total_uf": costo_total,
        "holgura_uf": holgura_uf,
        "margen_uf": margen_uf,
        "margen_venta_pct": margen_pct,
        "plazo_total_semanas": plazo_total,
        "estado_semaforo": semaforo,
        "accion_agente": accion,
    }


def evaluar_normativa(
    alternativa: dict,
    ubicacion: dict,
    linea_base: dict | None = None,
) -> dict:
    """Cruza pisos y altura contra EA5 y levanta pendientes urbanísticos si crece la planta."""
    limite = ubicacion["limite_base"]
    pisos_excedidos = max(0, alternativa["pisos"] - limite["pisos_max"])
    altura_excedida = max(0, alternativa["altura_m"] - limite["altura_max_m"])
    cumple = pisos_excedidos == 0 and altura_excedida == 0

    base_planta = (linea_base or {}).get("superficie_planta_m2", 400)
    pendientes_urbanisticos = (
        list(ubicacion.get("verificaciones_urbanisticas_pendientes", []))
        if cumple and alternativa.get("superficie_planta_m2", 0) > base_planta
        else []
    )

    return {
        "agente": "Normativa",
        "alternativa_id": alternativa["id"],
        "estado": "CUMPLE" if cumple else "CONFLICTO",
        "resumen": (
            "Dentro del límite base de altura y pisos."
            if cumple
            else f"Excede límite base en {pisos_excedidos} piso(s) y {altura_excedida} m."
        ),
        "pendientes_urbanisticos": pendientes_urbanisticos,
        "detalle": {
            "pisos": alternativa["pisos"],
            "pisos_max": limite["pisos_max"],
            "altura_m": alternativa["altura_m"],
            "altura_max_m": limite["altura_max_m"],
        },
        "fuente": ubicacion["norma_referencia"],
        "pagina_referencia": ubicacion.get("pagina_referencia"),
        "norma_url": ubicacion.get("norma_url"),
        "verificacion_suelo": verificar_suelo(alternativa, ubicacion),
    }


def _cifra(valor, decimales: int = 2) -> str:
    """Formato chileno con decimales fijos: 16.5 -> '16,50'."""
    texto = f"{float(valor):,.{decimales}f}"
    return texto.replace(",", "_").replace(".", ",").replace("_", ".")


def evaluar_normativa_expediente(datos: dict, regla: dict | None) -> dict:
    """Compara los datos declarados del expediente con la regla de su comuna y zona.

    `datos`: {campo: {"valor": número, "fuente": {...}}} con pisos, altura_m, superficie_total_m2,
    superficie_planta_m2 y terreno_m2. Sin un dato, el control queda NO VERIFICABLE: la altura nunca se
    deduce de los pisos. Solo se controlan los límites que trae la regla. Fracciones exactas.
    """
    if not regla:
        return {"agente": "Normativa", "estado": "NO VERIFICABLE", "controles": [],
                "resumen": "La base de conocimiento no tiene la norma de esta comuna y zona."}
    norma = {"cita": regla.get("cita_exacta"), "url": regla.get("url_fuente"), "pagina": regla.get("pagina_pdf"),
             "origen_dato": regla.get("origen_dato"), "regla_id": regla.get("rule_id"),
             "comuna": regla.get("comuna"), "zona": regla.get("zona")}

    def valor(campo):
        item = datos.get(campo)
        return None if not item or item.get("valor") is None else Fraction(str(item["valor"]))

    def fuente(*campos):
        return [datos[c]["fuente"] for c in campos if datos.get(c) and datos[c].get("fuente")]

    controles = []

    def control(regla_id, nombre, limite, unidad, actual, campos, correccion, faltante, decimales=2, minimo=False):
        if limite is None:
            return
        limite = Fraction(str(limite))
        if actual is None:
            estado, exceso = "NO VERIFICABLE", None
            detalle = f"Falta {faltante} en los documentos del proyecto."
        else:
            exceso = limite - actual if minimo else actual - limite
            estado = "NO CUMPLE" if exceso > 0 else "CUMPLE"
            relacion = "mínimo" if minimo else "máximo"
            detalle = (f"{_cifra(actual, decimales)}{unidad} frente a un {relacion} de {_cifra(limite, decimales)}{unidad}"
                       + (f": {'faltan' if minimo else 'excede en'} {_cifra(exceso, decimales)}{unidad}." if exceso > 0 else "."))
        controles.append({
            "regla": regla_id, "nombre": nombre, "estado": estado, "unidad": unidad.strip(),
            "valor": None if actual is None else float(actual), "limite": float(limite),
            "exceso": None if exceso is None or exceso <= 0 else float(exceso), "detalle": detalle,
            "fuentes": fuente(*campos), "correccion": correccion(actual, limite) if estado == "NO CUMPLE" else None,
        })

    pisos, altura = valor("pisos"), valor("altura_m")
    total, planta, terreno = valor("superficie_total_m2"), valor("superficie_planta_m2"), valor("terreno_m2")
    control("altura", "Altura máxima", regla.get("altura_max_base_m"), " m", altura, ("altura_m",),
            lambda a, l: f"Reducir la altura total de {_cifra(a)} m a {_cifra(l)} m o menos en el plano que la define "
                         f"y actualizar los documentos que la citan.", "la altura total declarada")
    control("pisos", "Pisos máximos", regla.get("pisos_max_base"), " pisos", pisos, ("pisos",),
            lambda a, l: f"Reducir el proyecto de {_cifra(a, 0)} a {_cifra(l, 0)} pisos o solicitar un beneficio normativo.",
            "el número de pisos", decimales=0)
    construido = total if total is not None else pisos * planta if pisos is not None and planta is not None else None
    coef = None if construido is None or not terreno else construido / terreno
    control("constructibilidad", "Coeficiente de constructibilidad", regla.get("constructibilidad_max"), "", coef,
            ("superficie_total_m2", "terreno_m2"),
            lambda a, l: f"Reducir la superficie construida a {_cifra(l * terreno, 0)} m² o menos.",
            "la superficie construida o la del terreno", decimales=3)
    ocupacion = None if planta is None or not terreno else planta / terreno
    control("ocupacion_suelo", "Coeficiente de ocupación de suelo", regla.get("ocupacion_suelo_max"), "", ocupacion,
            ("superficie_planta_m2", "terreno_m2"),
            lambda a, l: f"Reducir la planta del primer piso a {_cifra(l * terreno, 0)} m² o menos.",
            "la superficie de planta o la del terreno", decimales=3)
    if pisos is None or pisos > 1:
        control("ocupacion_pisos_superiores", "Ocupación de pisos superiores",
                regla.get("ocupacion_suelo_pisos_superiores"), "", ocupacion, ("superficie_planta_m2", "terreno_m2"),
                lambda a, l: f"Reducir la planta de los pisos superiores a {_cifra(l * terreno, 0)} m² o menos.",
                "la superficie de planta o la del terreno", decimales=3)
    control("subdivision_minima", "Superficie predial mínima", regla.get("subdivision_minima_m2"), " m²", terreno,
            ("terreno_m2",), lambda a, l: f"El predio necesita al menos {_cifra(l, 0)} m².",
            "la superficie del terreno", decimales=0, minimo=True)

    estados = {c["estado"] for c in controles}
    estado = ("NO CUMPLE" if "NO CUMPLE" in estados else "NO VERIFICABLE" if "NO VERIFICABLE" in estados or not controles
              else "CUMPLE")
    fallas = [c for c in controles if c["estado"] == "NO CUMPLE"]
    resumen = ("; ".join(f"{c['nombre']}: {c['detalle']}" for c in fallas) if fallas else
               f"Cumple {len(controles)} controles de la zona {norma['zona']}." if estado == "CUMPLE" else
               "Faltan datos para completar los controles.")
    return {"agente": "Normativa", "estado": estado, "resumen": resumen, "norma": norma, "controles": controles}


def verificar_suelo(alternativa: dict, ubicacion: dict) -> dict | None:
    """Terreno que exige la norma real (constructibilidad, ocupación de suelo y subdivisión mínima).

    Sin la superficie del terreno no se puede declarar cumplimiento: se informa el terreno mínimo que
    haría falta. Fracciones exactas; `null` en un coeficiente significa que la norma no lo trae.
    """
    norma = ubicacion.get("norma_real")
    if not norma:
        return None
    pisos, planta = alternativa["pisos"], alternativa["superficie_planta_m2"]
    total = pisos * planta
    exigencias = []

    def exigir(regla: str, coeficiente, superficie: int, texto: str) -> None:
        if coeficiente is None:
            return
        exigencias.append({"regla": regla, "coeficiente": coeficiente, "superficie_m2": superficie,
                           "terreno_minimo_m2": ceil(Fraction(superficie) / Fraction(str(coeficiente))), "detalle": texto})

    exigir("constructibilidad", norma.get("constructibilidad_max"), total, f"{total} m² construidos")
    exigir("ocupacion_suelo", norma.get("ocupacion_suelo_max"), planta, "planta del primer piso")
    if pisos > 1:
        exigir("ocupacion_pisos_superiores", norma.get("ocupacion_suelo_pisos_superiores"), planta, "planta de pisos superiores")
    if norma.get("subdivision_minima_m2") is not None:
        exigencias.append({"regla": "subdivision_minima", "coeficiente": None, "superficie_m2": None,
                           "terreno_minimo_m2": norma["subdivision_minima_m2"], "detalle": "predio mínimo de la zona"})
    if not exigencias:
        return None
    requerido = max(item["terreno_minimo_m2"] for item in exigencias)
    determinante = next(item["regla"] for item in exigencias if item["terreno_minimo_m2"] == requerido)
    terreno = ubicacion.get("superficie_terreno_m2")
    if terreno is None:
        estado = "NO_VERIFICABLE"
        resumen = f"Requiere un terreno de al menos {requerido} m² ({determinante.replace('_', ' ')}); falta la superficie del predio."
    elif terreno >= requerido:
        estado = "CUMPLE"
        resumen = f"El terreno de {terreno} m² cubre los {requerido} m² que exige la norma."
    else:
        estado = "CONFLICTO"
        resumen = f"El terreno de {terreno} m² no alcanza los {requerido} m² que exige {determinante.replace('_', ' ')}."
    return {"estado": estado, "resumen": resumen, "terreno_requerido_m2": requerido, "regla_determinante": determinante,
            "superficie_terreno_m2": terreno, "exigencias": exigencias, "cita": norma.get("cita_exacta"),
            "url": norma.get("url_fuente"), "origen_dato": norma.get("origen_dato")}


def evaluar_costos_y_plazos(
    alternativa: dict,
    parametros_comerciales: dict,
    externalidad: dict,
    costo_acopio_uf: int | None = None,
    semanas_cierre_override: list[int] | None = None,
    plazo_max_semanas: int = 8,
    estrategia: str = "anticipar_acopio",
    ubicacion_confirmada_override: bool | None = None,
) -> dict:
    """
    Calcula costo, margen y plazo.
    Compara 'anticipar_acopio' vs 'esperar_desvio' cuando hay cierre vial,
    evita falsas alarmas sin cruce de fechas y pausa si la ubicación no es precisa.
    """
    precio_venta = parametros_comerciales["precio_venta_fijo_uf"]
    margen_minimo = parametros_comerciales["margen_minimo_pct"]
    costo_max_permitido = parametros_comerciales["costo_maximo_permitido_uf"]

    semanas_cierre = (
        semanas_cierre_override
        if semanas_cierre_override is not None
        else externalidad["semanas_cierre"]
    )
    semanas_entrega = externalidad["semanas_entrega"]
    ubicacion_confirmada = (
        ubicacion_confirmada_override
        if ubicacion_confirmada_override is not None
        else externalidad.get("ubicacion_confirmada", True)
    )

    if not ubicacion_confirmada:
        base = _evaluar_opcion_logistica(
            alternativa["costo_directo_uf"],
            0,
            alternativa["plazo_semanas"],
            0,
            precio_venta,
            margen_minimo,
            costo_max_permitido,
            plazo_max_semanas,
            hay_conflicto_fechas=False,
        )
        return {
            "agente": "Costos y Plazos",
            "alternativa_id": alternativa["id"],
            "estado_semaforo": "AMARILLO",
            "accion_agente": "Confirmar ubicación exacta del aviso antes de modificar la estimación",
            "requiere_confirmacion_ubicacion": True,
            "estrategia_aplicada": "sin_modificar_por_aviso_ambiguo",
            "hay_conflicto_vial": None,
            "semanas_cierre": semanas_cierre,
            "semanas_entrega": semanas_entrega,
            "costo_directo_uf": alternativa["costo_directo_uf"],
            "costo_acopio_uf": 0,
            "costo_total_uf": base["costo_total_uf"],
            "costo_maximo_permitido_uf": costo_max_permitido,
            "holgura_uf": base["holgura_uf"],
            "margen_uf": base["margen_uf"],
            "margen_venta_pct": base["margen_venta_pct"],
            "margen_minimo_pct": margen_minimo,
            "plazo_total_semanas": base["plazo_total_semanas"],
            "plazo_max_semanas": plazo_max_semanas,
            "comparativa_respuestas": {},
            "fuente": externalidad["fuente"],
        }

    hay_conflicto_fechas = bool(set(semanas_cierre) & set(semanas_entrega))
    opciones = externalidad.get("opciones_respuesta", {})
    cfg_acopio = opciones.get("anticipar_acopio", {"costo_extra_uf": 300, "semanas_extra": 1})
    cfg_desvio = opciones.get("esperar_desvio", {"costo_extra_uf": 600, "semanas_extra": 3})

    if hay_conflicto_fechas:
        acopio_val = costo_acopio_uf if costo_acopio_uf is not None else cfg_acopio["costo_extra_uf"]
        res_acopio = _evaluar_opcion_logistica(
            alternativa["costo_directo_uf"],
            acopio_val,
            alternativa["plazo_semanas"],
            cfg_acopio["semanas_extra"],
            precio_venta,
            margen_minimo,
            costo_max_permitido,
            plazo_max_semanas,
            hay_conflicto_fechas=True,
        )
        res_desvio = _evaluar_opcion_logistica(
            alternativa["costo_directo_uf"],
            cfg_desvio["costo_extra_uf"],
            alternativa["plazo_semanas"],
            cfg_desvio["semanas_extra"],
            precio_venta,
            margen_minimo,
            costo_max_permitido,
            plazo_max_semanas,
            hay_conflicto_fechas=True,
        )
        comparativa = {
            "anticipar_acopio": res_acopio,
            "esperar_desvio": res_desvio,
        }
        elegida = res_desvio if estrategia == "esperar_desvio" else res_acopio
        estrategia_aplicada = estrategia if estrategia in comparativa else "anticipar_acopio"
    else:
        comparativa = {}
        elegida = _evaluar_opcion_logistica(
            alternativa["costo_directo_uf"],
            0,
            alternativa["plazo_semanas"],
            0,
            precio_venta,
            margen_minimo,
            costo_max_permitido,
            plazo_max_semanas,
            hay_conflicto_fechas=False,
        )
        estrategia_aplicada = "sin_conflicto_vial"

    return {
        "agente": "Costos y Plazos",
        "alternativa_id": alternativa["id"],
        "estado_semaforo": elegida["estado_semaforo"],
        "accion_agente": elegida["accion_agente"],
        "requiere_confirmacion_ubicacion": False,
        "estrategia_aplicada": estrategia_aplicada,
        "hay_conflicto_vial": hay_conflicto_fechas,
        "semanas_cierre": semanas_cierre,
        "semanas_entrega": semanas_entrega,
        "costo_directo_uf": alternativa["costo_directo_uf"],
        "costo_acopio_uf": (
            elegida["costo_extra_uf"] if estrategia_aplicada == "anticipar_acopio" else 0
        ),
        "costo_total_uf": elegida["costo_total_uf"],
        "costo_maximo_permitido_uf": costo_max_permitido,
        "holgura_uf": elegida["holgura_uf"],
        "margen_uf": elegida["margen_uf"],
        "margen_venta_pct": elegida["margen_venta_pct"],
        "margen_minimo_pct": margen_minimo,
        "plazo_total_semanas": elegida["plazo_total_semanas"],
        "plazo_max_semanas": plazo_max_semanas,
        "comparativa_respuestas": comparativa,
        "fuente": externalidad["fuente"],
    }


def evaluar_ingenieria(
    match_resultado: dict,
    borradores: list[dict],
    hay_conflicto_vial: bool | None = True,
    estrategia: str = "anticipar_acopio",
    requiere_revision_estructural: bool = True,
) -> dict:
    """Entrega hallazgos sanitarios detallados, estado de excavación y borrador ajustado."""
    if match_resultado["estado"] == "PENDIENTE":
        return {
            "agente": "Ingeniería",
            "estado": "FALTAN_DATOS",
            "resumen": match_resultado["motivo"],
            "consulta_sugerida": match_resultado["consulta_sugerida"],
            "costo_excavacion_estado": "PENDIENTE",
            "revision_estructural_pendiente": requiere_revision_estructural,
            "alertas_altas": 0,
            "hallazgos_a_revisar": [],
            "borradores_consulta": [],
        }

    if match_resultado["estado"] == "SIN_HISTORIAL":
        return {
            "agente": "Ingeniería",
            "estado": "SIN_RESPALDO_HISTORICO",
            "resumen": match_resultado["motivo"],
            "costo_excavacion_estado": "PENDIENTE_COTIZACION",
            "revision_estructural_pendiente": requiere_revision_estructural,
            "alertas_altas": 0,
            "hallazgos_a_revisar": [],
            "borradores_consulta": [],
        }

    prioridad = {"ALTO": 0, "MEDIO": 1, "BAJO": 2}
    hallazgos = sorted(
        [
            {
                "id": c["id"],
                "obra": c["obra"],
                "riesgo": c["riesgo"],
                "hallazgo": c["hallazgo"],
                "version_plano": c.get("version_plano"),
                "partida_afectada": c.get("partida_afectada"),
                "documento_costo": c.get("documento_costo"),
                "sobrecosto_uf": c.get("sobrecosto_uf", 0),
                "trazabilidad": c["trazabilidad"],
            }
            for c in match_resultado["antecedentes_comparables"]
            if c.get("modificacion_sanitaria")
        ],
        key=lambda h: prioridad.get(h["riesgo"], 9),
    )

    borradores_ajustados = []
    for b in borradores:
        copia = dict(b)
        if hay_conflicto_vial is True and estrategia == "anticipar_acopio":
            copia["cuerpo"] = (
                "Necesitamos cotizar el suministro de 120 m de tubería según la especificación "
                "sanitaria adjunta, con entrega en Providencia durante la segunda semana por "
                "cierre vial en acceso principal. ¿Pueden confirmar precio unitario, flete, "
                "plazo de despacho y vigencia de la oferta?"
            )
        elif hay_conflicto_vial is True and estrategia == "esperar_desvio":
            copia["cuerpo"] = (
                "Necesitamos cotizar el suministro de 120 m de tubería según la especificación "
                "sanitaria adjunta, con entrega en Providencia reprogramada tras el desvío vial. "
                "¿Pueden confirmar precio unitario, flete, plazo de despacho y vigencia de la oferta?"
            )
        else:
            copia["cuerpo"] = (
                "Necesitamos cotizar el suministro de 120 m de tubería según la especificación "
                "sanitaria adjunta, con entrega en Providencia en semanas 3–4. ¿Pueden confirmar "
                "precio unitario, flete, plazo de despacho y vigencia de la oferta?"
            )
        borradores_ajustados.append(copia)

    altas = sum(1 for h in hallazgos if h["riesgo"] == "ALTO")
    return {
        "agente": "Ingeniería",
        "estado": "REVISAR_INTERFERENCIAS" if altas else "SIN_OBSERVACIONES",
        "resumen": (
            f"Se detectaron {altas} antecedentes sanitarios de riesgo ALTO "
            "para validar con el proyectista."
        ),
        "costo_excavacion_estado": "REQUIERE_VERIFICACION_EN_PLANO",
        "revision_estructural_pendiente": requiere_revision_estructural,
        "alertas_altas": altas,
        "estadistica_historial": match_resultado.get("estadistica_historial"),
        "hallazgos_a_revisar": hallazgos,
        "borradores_consulta": borradores_ajustados,
    }


def evaluar_todo(
    datos: dict,
    alternativa_id: str = "B",
    costo_acopio_uf: int = 300,
    semanas_cierre_override: list[int] | None = None,
    incluir_plano_sanitario: bool = True,
    superficie_minima_m2: int | None = None,
    estrategia: str = "anticipar_acopio",
    ubicacion_confirmada_override: bool | None = None,
    antecedentes_override: list[dict] | None = None,
) -> dict:
    reglas = datos.get("reglas_oferta", {})
    sup_min = (
        superficie_minima_m2
        if superficie_minima_m2 is not None
        else reglas.get("superficie_minima_adicional_m2", 800)
    )
    plazo_max = reglas.get("plazo_max_semanas", 8)

    alternativa = next(
        a for a in datos["alternativas_ampliacion"] if a["id"] == alternativa_id
    )
    linea_base = datos.get("linea_base", {})
    match_res = ejecutar_match(
        datos,
        incluir_plano_sanitario=incluir_plano_sanitario,
        antecedentes_override=antecedentes_override,
    )
    norm_res = evaluar_normativa(alternativa, datos["ubicacion"], linea_base=linea_base)
    costos_res = evaluar_costos_y_plazos(
        alternativa,
        datos["parametros_comerciales"],
        datos["externalidad_cierre_vial"],
        costo_acopio_uf=costo_acopio_uf,
        semanas_cierre_override=semanas_cierre_override,
        plazo_max_semanas=plazo_max,
        estrategia=estrategia,
        ubicacion_confirmada_override=ubicacion_confirmada_override,
    )
    ing_res = evaluar_ingenieria(
        match_res,
        datos.get("borradores_consulta_proveedores", []),
        hay_conflicto_vial=costos_res["hay_conflicto_vial"],
        estrategia=costos_res["estrategia_aplicada"],
        requiere_revision_estructural=(
            alternativa["pisos"] > linea_base.get("pisos", 4)
            or alternativa["superficie_adicional_m2"] > 0
        ),
    )

    if match_res["estado"] in ("PENDIENTE", "SIN_HISTORIAL"):
        costos_res["estimacion_completa"] = False
        costos_res["costo_excavacion_estado"] = (
            "PENDIENTE_PLANO_SANITARIO"
            if match_res["estado"] == "PENDIENTE"
            else "PENDIENTE_SIN_HISTORIAL"
        )
    else:
        costos_res["estimacion_completa"] = True
        costos_res["costo_excavacion_estado"] = "PRELIMINAR_CON_ANTECEDENTES"

    return {
        "project_id": datos["project_id"],
        "version_base": linea_base.get("version"),
        "version_evaluada": alternativa.get("version"),
        "alternativa_evaluada": alternativa["id"],
        "cumple_superficie_solicitada": alternativa["superficie_adicional_m2"] >= sup_min,
        "superficie_adicional_m2": alternativa["superficie_adicional_m2"],
        "normativa": norm_res,
        "costos_y_plazos": costos_res,
        "ingenieria": ing_res,
    }


def comparar_alternativas(
    datos: dict,
    costo_acopio_uf: int = 300,
    semanas_cierre_override: list[int] | None = None,
    incluir_plano_sanitario: bool = True,
    estrategia: str = "anticipar_acopio",
) -> dict:
    """
    Filtra por superficie, norma, plazo, margen y evidencia; separa pendientes;
    ordena admisibles por mayor margen y menor plazo como desempate.
    """
    admisibles = []
    pendientes = []
    descartadas = []

    for alt in datos["alternativas_ampliacion"]:
        ev = evaluar_todo(
            datos,
            alternativa_id=alt["id"],
            costo_acopio_uf=costo_acopio_uf,
            semanas_cierre_override=semanas_cierre_override,
            incluir_plano_sanitario=incluir_plano_sanitario,
            estrategia=estrategia,
        )
        motivos = []
        if not ev["cumple_superficie_solicitada"]:
            motivos.append("No alcanza superficie adicional mínima")
        if ev["normativa"]["estado"] != "CUMPLE":
            motivos.append(ev["normativa"]["resumen"])
        if ev["costos_y_plazos"]["margen_venta_pct"] < ev["costos_y_plazos"]["margen_minimo_pct"]:
            motivos.append("Margen bajo el mínimo comercial")
        if ev["costos_y_plazos"]["plazo_total_semanas"] > ev["costos_y_plazos"]["plazo_max_semanas"]:
            motivos.append("Plazo excede el máximo")

        resumen_alt = {
            "id": alt["id"],
            "etiqueta": alt["etiqueta"],
            "costo_total_uf": ev["costos_y_plazos"]["costo_total_uf"],
            "margen_venta_pct": ev["costos_y_plazos"]["margen_venta_pct"],
            "plazo_total_semanas": ev["costos_y_plazos"]["plazo_total_semanas"],
            "estado_semaforo": ev["costos_y_plazos"]["estado_semaforo"],
            "motivos_descarte": motivos,
            "pendientes_verificacion": (
                ev["normativa"]["pendientes_urbanisticos"]
                + (["revision_estructural"] if ev["ingenieria"]["revision_estructural_pendiente"] else [])
            ),
        }

        if motivos:
            descartadas.append(resumen_alt)
        elif not ev["costos_y_plazos"]["estimacion_completa"]:
            pendientes.append(resumen_alt)
        else:
            admisibles.append(resumen_alt)

    admisibles.sort(key=lambda x: (-x["margen_venta_pct"], x["plazo_total_semanas"]))
    return {
        "project_id": datos["project_id"],
        "admisibles_para_revision": admisibles,
        "pendientes_evidencia": pendientes,
        "descartadas": descartadas,
        "recomendacion_id": admisibles[0]["id"] if admisibles else None,
    }


if __name__ == "__main__":
    datos_demo = cargar_datos()
    print("--- ESCENARIO B (acopio 300 UF, cierre sem 3-4) ---")
    print(json.dumps(evaluar_todo(datos_demo, "B", 300), indent=2, ensure_ascii=False))
    print("\n--- ESCENARIO B (esperar desvío, cierre sem 3-4) ---")
    print(
        json.dumps(
            evaluar_todo(datos_demo, "B", estrategia="esperar_desvio"),
            indent=2,
            ensure_ascii=False,
        )
    )