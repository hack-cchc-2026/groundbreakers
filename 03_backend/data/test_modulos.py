import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
if str(ROOT) not in sys.path:
    sys.path.insert(0, str(ROOT))

from data.agente_match import cargar_datos, ejecutar_match
from data.agentes_dominio import comparar_alternativas, evaluar_todo
from data.almacen import AlmacenProyecto
from data.ingesta import corregir_registro, ingestar_csv_texto


def correr_tests() -> None:
    datos = cargar_datos()

    # 1. Match 10 comparables (7 con mod. sanitaria promedio 850 UF) + 1 excluido
    m = ejecutar_match(datos)
    assert m["estado"] == "OK"
    assert m["total_comparables"] == 10
    assert m["total_excluidos"] == 1
    assert m["casos_excluidos"][0]["id"] == "HIST-EXC-01"
    est = m["estadistica_historial"]
    assert est["comparables_con_modificacion_sanitaria"] == 7
    assert est["sobrecosto_medio_uf"] == 850.0

    # 2. Match sin plano y sin historial
    assert ejecutar_match(datos, incluir_plano_sanitario=False)["estado"] == "PENDIENTE"
    assert ejecutar_match(datos, antecedentes_override=[])["estado"] == "SIN_HISTORIAL"

    # 3. Alternativas y escalera de acopio / desvío
    b_300 = evaluar_todo(datos, "B", costo_acopio_uf=300)
    assert b_300["costos_y_plazos"]["costo_total_uf"] == 17800
    assert b_300["costos_y_plazos"]["margen_venta_pct"] == 15.24
    assert b_300["costos_y_plazos"]["estado_semaforo"] == "AMARILLO"
    assert len(b_300["normativa"]["pendientes_urbanisticos"]) == 3
    assert b_300["ingenieria"]["revision_estructural_pendiente"] is True
    assert "flete" in b_300["ingenieria"]["borradores_consulta"][0]["cuerpo"]

    b_350 = evaluar_todo(datos, "B", costo_acopio_uf=350)
    assert b_350["costos_y_plazos"]["estado_semaforo"] == "NARANJA"
    assert b_350["costos_y_plazos"]["holgura_uf"] == 0

    b_400 = evaluar_todo(datos, "B", costo_acopio_uf=400)
    assert b_400["costos_y_plazos"]["estado_semaforo"] == "ROJO"
    assert b_400["costos_y_plazos"]["margen_venta_pct"] == 14.76

    b_desvio = evaluar_todo(datos, "B", estrategia="esperar_desvio")
    assert b_desvio["costos_y_plazos"]["costo_total_uf"] == 18100
    assert b_desvio["costos_y_plazos"]["plazo_total_semanas"] == 9
    assert b_desvio["costos_y_plazos"]["margen_venta_pct"] == 13.81
    assert b_desvio["costos_y_plazos"]["estado_semaforo"] == "ROJO"

    # 4. Falsa alarma (semanas 7-8 y lista vacía [])
    for override in ([7, 8], []):
        b_ok = evaluar_todo(datos, "B", semanas_cierre_override=override)
        assert b_ok["costos_y_plazos"]["hay_conflicto_vial"] is False
        assert b_ok["costos_y_plazos"]["costo_total_uf"] == 17500
        assert b_ok["costos_y_plazos"]["margen_venta_pct"] == 16.67
        assert b_ok["costos_y_plazos"]["estado_semaforo"] == "VERDE"

    # 5. Aviso ambiguo, sin plano y alternativas A / C / D
    b_amb = evaluar_todo(datos, "B", ubicacion_confirmada_override=False)
    assert b_amb["costos_y_plazos"]["requiere_confirmacion_ubicacion"] is True
    assert b_amb["costos_y_plazos"]["costo_total_uf"] == 17500

    b_sp = evaluar_todo(datos, "B", incluir_plano_sanitario=False)
    assert b_sp["costos_y_plazos"]["estimacion_completa"] is False
    assert b_sp["ingenieria"]["costo_excavacion_estado"] == "PENDIENTE"

    assert evaluar_todo(datos, "A")["normativa"]["estado"] == "CONFLICTO"
    assert evaluar_todo(datos, "C")["cumple_superficie_solicitada"] is False
    assert evaluar_todo(datos, "D")["costos_y_plazos"]["estado_semaforo"] == "ROJO"

    ranking = comparar_alternativas(datos, costo_acopio_uf=300)
    assert ranking["recomendacion_id"] == "B"
    assert len(ranking["descartadas"]) == 3

    # 6. Ingesta numérica + corrección manual con historial
    csv_txt = "id,valor,unidad,fecha\nO1,120,m,2024-06-12\nO2,,m3,2023-11-03\n"
    regs = ingestar_csv_texto(csv_txt)
    assert regs[0]["datos"]["valor"] == 120 and isinstance(regs[0]["datos"]["valor"], int)
    assert regs[1]["estado_dato"] == "PENDIENTE"
    corregido = corregir_registro(regs[1], "valor", "45.5", "Camilo", "Cota confirmada")
    assert corregido["estado_dato"] == "CONFIRMADO"
    assert corregido["datos"]["valor"] == 45.5
    assert corregido["historial_correcciones"][0]["valor_anterior"] == ""

    # 7. SQLite versionado + índice (en memoria)
    almacen = AlmacenProyecto(":memory:")
    almacen.guardar_version("PRJ-PROV-001", "rev_A", datos["linea_base"], "Base", es_aprobada=True, responsable="OT")
    almacen.guardar_version("PRJ-PROV-001", "rev_B", b_300, "Alternativa B")
    assert almacen.obtener_ultima_aprobada("PRJ-PROV-001")["version_id"] == "rev_A"
    assert len(almacen.listar_versiones("PRJ-PROV-001")) == 2
    almacen.indexar_registros("PRJ-PROV-001", regs)
    assert len(almacen.buscar_documentos("PRJ-PROV-001", "m3")) == 1
    almacen.close()

    print("OK: todos los tests de la capa de datos y agentes pasaron.")


if __name__ == "__main__":
    correr_tests()