# 06_pruebas · Cómo verificar el prototipo

Las pruebas viven junto al código que prueban. Esta carpeta reúne los comandos, los resultados y el ensayo con expedientes sintéticos.

## Resultados

Corrida del 19 de diciembre de 2026, sin red ni claves (`DEMO_REPLAY=1`, `KB_SOURCE=off`).

| Suite | Dónde está | Qué comprueba | Resultado |
|---|---|---|---|
| API, agente y correo | [`03_backend/tests/`](../03_backend/tests/) | Endpoints, ingesta de PDF y XLSX, diagnóstico por archivo, correo de feedback, mesa de agentes, base de conocimiento y despliegue en Vercel | 146 pruebas; 3 omitidas porque requieren el servidor MCP o consultar Neon en vivo |
| Agente con respuestas grabadas | [`03_backend/domino/agent/evals.py`](../03_backend/domino/agent/evals.py) | Ruteo, uso de herramientas y verificación de cada respuesta | 56 de 56 casos |
| Agentes de dominio | [`03_backend/data/test_modulos.py`](../03_backend/data/test_modulos.py) | Match, alternativas, evaluación por especialidad, ingesta y almacén | Todas pasan |
| Ensayo con expedientes | [`prueba_expedientes.py`](prueba_expedientes.py) | Seis expedientes sintéticos con 54 PDF, leídos de punta a punta por la API | 6 de 6 |
| App web | [`04_frontend/tests/`](../04_frontend/tests/) | Casos, entregas, importación desde Drive y OneDrive, historial, avisos, modo vivo, informes, estudio y eliminación de proyectos | 82 pruebas |
| Plan del equipo | [`02_planificacion/tests/`](../02_planificacion/tests/) | Coherencia de tareas, hitos y documentos generados | 30 pruebas |

## Comandos

Desde la raíz del repositorio, con el entorno virtual de [03_backend](../03_backend/README.md):

```sh
.venv/bin/python -m pip install -r 03_backend/requirements-test.txt

DEMO_REPLAY=1 KB_SOURCE=off MAIL_TRANSPORT=outbox make e2e PYTHON=.venv/bin/python
DEMO_REPLAY=1 make agent-eval PYTHON=.venv/bin/python
.venv/bin/python 03_backend/data/test_modulos.py
.venv/bin/python 06_pruebas/prueba_expedientes.py

(cd 04_frontend && npm ci && node --test tests/*.test.js && npm run build)
(cd 02_planificacion && npm run check && npm test)
```

`MAIL_TRANSPORT=outbox` deja los correos en `.outbox/` en vez de enviarlos.

## Ensayo en el navegador

[ENSAYO_EXPEDIENTES.md](ENSAYO_EXPEDIENTES.md) explica cómo cargar los seis expedientes en la app y qué resultado debe aparecer en cada uno.
