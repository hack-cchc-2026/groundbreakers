# Datos del Agente de Mercado (P1)

Si la base de conocimiento (Neon) trae edificios de una comuna, el agente usa esos datos reales y no los de este archivo. Hoy eso pasa con Providencia; ver la sección "Datos reales en los agentes de dominio" en `03_backend/domino/agent/README.md`. En los edificios reales, el precio es la mediana de UF/m² de sus unidades publicadas: con menos de 2 unidades queda desconocido.

`comunas.json` es **sintético** (`origen_datos: "sintetico"`). Las comunas son reales; los edificios, distancias, precios y pendientes están inventados, con órdenes de magnitud de la RM. Reemplazarlos por los datos buscados según [DATOS_POR_AGENTE.md](../DATOS_POR_AGENTE.md).

## Qué calcula el agente

`03_backend/data/agente_mercado.py` lo calcula todo en código; el modelo no calcula.

| Resultado | Regla |
|---|---|
| Edificios del entorno | Los que están a `radio_m` o menos del predio. Si la distancia es `null`, el edificio queda excluido y se anota el motivo |
| Precio del m² | Percentiles 25, 50 y 75 (método inclusivo) de los residenciales en venta o vendidos con precio conocido. Se necesitan 3 o más; con menos no se estima valor |
| Altura del entorno | Percentiles de pisos de todos los edificios cercanos. La alternativa queda **en línea** (≤ p75), **alta** (≤ máximo) o **sobre el entorno** |
| Valor de venta | Superficie nueva × `factor_vendible` × mediana UF/m² |
| Relación contrato/venta | Precio del contrato ÷ valor de venta. Se compara con `relacion_contrato_venta_pct`, en fracciones exactas, antes de redondear |
| Precio para el margen | `ceil(costo ÷ (1 − margen mínimo))`. Si supera el precio actual y queda dentro del rango, recomienda renegociar; si queda sobre el rango, buscar otra alternativa |
| Topografía | Pendiente desde 3 % es moderada y desde 8 % es alta; ambas generan una alerta para Ingeniería |

El agente no reemplaza la revisión normativa: la altura del entorno no dice qué permite el PRC.

## Uso

```bash
python 03_backend/data/agente_mercado.py                    # recomendaciones de las 3 comunas para la alternativa B
curl "localhost:8000/api/market/comunas"
curl "localhost:8000/api/market?comuna=Providencia&alternative=B&storage_cost_uf=400"
```

La herramienta `analizar_mercado` está registrada, pero ninguna tarea del agente la usa todavía. Así no cambian las claves de las respuestas grabadas. Sumarla a una tarea o a la mesa obliga a regrabar con `make agent-record`.

## Forma de cada edificio

| Campo | Unidad | `null` |
|---|---|---|
| `distancia_m` | m al predio | Distancia desconocida: queda excluido |
| `pisos`, `altura_m` | pisos, m | No se cuenta en la altura del entorno |
| `destino` | `residencial`, `oficinas`, `comercial` | — |
| `estado` | `en_venta`, `vendido`, `entregado`, `en_construccion` | — |
| `precio_uf_m2` | UF por m² vendible | Precio desconocido: no entra a los percentiles |
| `fuente`, `localizador`, `fecha` | Archivo, ubicación dentro de él y fecha del dato | Obligatorios al reemplazar por datos reales |
