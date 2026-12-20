# 03_backend · API y agentes

API FastAPI de GroundZero, el agente coordinador y los agentes de dominio que hacen los cálculos.

| Carpeta | Contenido |
|---|---|
| [`domino/api/`](domino/api/main.py) | Endpoints: ficha y versiones, ingesta y diagnóstico de archivos, evaluaciones por SSE, alternativas, revisión humana, espacio de trabajo vivo y correo de feedback. |
| [`domino/agent/`](domino/agent/README.md) | Agente coordinador: ruteo por complejidad entre Mistral y OpenRouter, herramientas, verificación de respuestas y batería de 56 casos grabados. |
| [`domino/deliberation/`](domino/deliberation/engine.py) | Mesa de cinco especialistas que discute las alternativas de un cambio y separa los cambios automáticos de las tareas humanas. |
| [`domino/notify/`](domino/notify/AGENTE_CORREO.md) | Correo: diagnóstico por archivo subido y por caso revisado, resumen del proyecto y servidor MCP con lista cerrada de destinatarios. |
| [`domino/kb/`](domino/kb/__init__.py) | Base de conocimiento en Neon Postgres: ordenanza, norma de la zona, edificios y parámetros de mercado. |
| [`domino/runtime/`](domino/runtime/router.py) | Lectura de `.env`, proveedores de modelos, ruteo y grabación de respuestas (`DEMO_REPLAY`). |
| [`domino/workspace/`](domino/workspace/__init__.py) | Cartera simulada, casos y bandeja de avisos que el agente revisa en vivo. |
| [`data/`](data/agentes_dominio.py) | Agentes de dominio deterministas: ingesta trazable, Match de obras comparables, normativa, ingeniería, costos, plazos y mercado. |
| [`tests/`](tests/) | Pruebas de la API, el agente, la mesa, el correo, la base de conocimiento y la lectura de expedientes. |

## Ejecutar

Desde la raíz del repositorio:

```sh
python3 -m venv .venv
.venv/bin/python -m pip install -r 03_backend/requirements.txt
DEMO_REPLAY=1 make api PYTHON=.venv/bin/python   # API en http://127.0.0.1:8000, OpenAPI en /docs
```

`make` agrega `03_backend` al `PYTHONPATH`. Para usar los módulos sin `make`, exporta `PYTHONPATH=03_backend`.

## Probar

```sh
.venv/bin/python -m pip install -r 03_backend/requirements-test.txt
DEMO_REPLAY=1 KB_SOURCE=off make e2e PYTHON=.venv/bin/python
make agent-eval PYTHON=.venv/bin/python
.venv/bin/python 03_backend/data/test_modulos.py
```

Las claves de los proveedores y del correo van en `.env`, nunca en el repositorio. Ver [`.env.example`](../.env.example).
