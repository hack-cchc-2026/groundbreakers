# 05_datos · Datos de la demo

Todos los datos de esta carpeta son **sintéticos o simulados** y están marcados así. Los datos reales del agente viven en Neon, fuera del repositorio público.

| Ruta | Contenido |
|---|---|
| [`demo/providencia.json`](demo/providencia.json) | Caso de Providencia que usa la API: contexto comunal, referencia normativa, expediente y obras históricas. |
| [`demo/workspace.json`](demo/workspace.json) | Cartera simulada de obras, casos y avisos para el espacio de trabajo vivo. |
| [`demo/replay/`](demo/replay/) | Respuestas grabadas del agente y reporte de la batería de 56 casos (`DEMO_REPLAY=1`). |
| [`mercado/`](mercado/README.md) | Datos de mercado por comuna que usa el agente de Mercado. |
| [`mock_data.json`](mock_data.json) | Caso que usan los agentes de dominio de `03_backend/data/`: línea base, alternativas de ampliación, antecedentes sanitarios, cierre vial y partidas de cotización. |
| [`DATOS_POR_AGENTE.md`](DATOS_POR_AGENTE.md) | Qué datos necesita cada agente, su estado y de dónde salen. |

## Reglas

- Cada dato guarda archivo, página o celda y fecha de consulta.
- `null` significa que no se encontró, `0` que se encontró y vale cero, y una lista vacía que se buscó y no hay resultados.
- Lo privado, como expedientes de constructoras o cotizaciones reales, no entra a Git: va a `data/privado/` o `01_contexto/privado/`, que están ignorados.
- La base de conocimiento local (`05_datos/kb_groundbreakers/`) también está ignorada. Se carga en Neon con `make kb-load`.
