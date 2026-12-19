# GroundZero · Groundbreakers

GroundZero ayuda a una oficina técnica a decidir qué alternativa ofrecer cuando cambia el diseño, falta un antecedente o un imprevisto afecta el margen. La propuesta del equipo Groundbreakers corresponde al Track 01 de Hack CChC 2026 (18 al 20 de diciembre de 2026).

El repositorio incluye el centro de operaciones, la planificación, el contrato compartido y una API local con [interfaz para ensayar el caso de Providencia](frontend/README.md#demo-de-providencia).

## API de la demo

Desde la raíz del repositorio, con Python 3.11 o superior:

```bash
python3 -m venv .venv
source .venv/bin/activate
python -m pip install -r backend/requirements.txt
make api
```

La API escucha en `http://127.0.0.1:8000`. Las rutas están en `/docs` y el estado de la API en `/api/health`. `make seed` carga el estado inicial en un servidor en ejecución. El estado de la demo vive en memoria y se pierde al reiniciar el proceso.

1. Consultar `/api/projects` y las versiones de `PRJ-PROV-001`. Los datos de referencia y escenarios están en [providencia.json](datasets/demo/providencia.json) y [mock_data.json](planning/contracts/mock_data.json).
2. Solicitar una evaluación en `POST /api/projects/PRJ-PROV-001/evaluations`. Con el ID devuelto, abrir `/api/evaluations/{id}/stream` para recibir eventos SSE, o consultar `/api/evaluations/{id}`. Tras un corte, reanudar con `Last-Event-ID`.
3. Enviar `{"changes":[{"param":"pisos","before":4,"after":6}]}` a `POST /api/projects/PRJ-PROV-001/change-requests`. Consultar las alternativas A–D con el ID de la reevaluación. Elegir B deja pendiente la revisión humana.
4. Enviar un aviso a `POST /api/events/external` con `project_id: PRJ-PROV-001`, `type: external_event`, `source: simulado` y uno de los avisos del mock en `payload`. El resultado contiene la relevancia del tramo y las fechas. Para el cierre relevante, incluye el impacto de espera y acopio.

El Reporte Comunal 2026 y la Ordenanza Local refundida aportan el contexto real. El emplazamiento aproximado, el proyecto, los comparables, los montos y los cortes viales son ejemplos inventados. La zona asignada al caso se usa como supuesto hasta contar con un CIP. [Reporte Comunal de la BCN](https://www.bcn.cl/siit/reportescomunales/reporpdf.html?anno=2026&idcom=13123) · [Plan Regulador Comunal de Providencia](https://providencia.cl/provi/municipalidad/servicios/plan-regulador-comunal/plan-regulador-comunal-providencia)

### Mistral y OpenRouter

La API funciona sin claves en el modo de demo local. Para generar explicaciones con un proveedor, copia `.env.example` a `.env`, fija `DEMO_REPLAY=0`, elige `LLM_PROVIDER=mistral` u `LLM_PROVIDER=openrouter` y completa la clave que corresponde. Carga las variables antes de iniciar el servidor:

```bash
set -a
source .env
set +a
make api
```

Cada selección envía el resumen de hallazgos al proveedor indicado. Las reglas, cifras y estados salen de los datos y del código local. Si el proveedor falla, el flujo sigue con la explicación determinista y la traza indica la incidencia. [Mistral AI](https://docs.mistral.ai/inference/quickstarts/send-your-first-request) · [OpenRouter](https://openrouter.ai/docs/api/api-reference/chat/create-a-chat-completion)

Para probar el flujo HTTP, el stream y ambos proveedores con respuestas simuladas:

```bash
python -m pip install -r backend/requirements-test.txt
make e2e
```

La demo usa expedientes y comparables precargados. Las pruebas verifican la API y las respuestas de proveedores simuladas. La carga de archivos, la ingesta real y el recorrido en la máquina del pitch dependen de la integración con el resto del equipo.

## Capa de datos y agentes de dominio

`data/` reúne el Match de proyectos históricos, los agentes Normativo, de Costos y Plazos y de Ingeniería, la ingesta con trazabilidad y el versionado en SQLite. Trabaja sobre `mock_data.json` de la raíz, que es el caso de Providencia con sus antecedentes históricos; el contrato compartido sigue en `planning/contracts/mock_data.json`.

| Módulo | Qué hace |
|---|---|
| `data/agente_match.py` | Busca comparables, excluye casos y resume el historial de modificaciones |
| `data/agentes_dominio.py` | Evalúa normativa, costos y plazos e ingeniería, y compara alternativas |
| `data/ingesta.py` | Lee CSV (y XLSX o PDF si están `openpyxl` o `pypdf`), marca faltantes y registra correcciones |
| `data/almacen.py` | Guarda versiones e índice de documentos en SQLite (`data/groundbreakers.db`, fuera de Git) |
| `data/generar_respaldo.py` | Regenera `data/respuestas_grabadas.json` para la demo sin conexión |

Desde la raíz del repositorio:

```bash
python3 data/test_modulos.py
python3 data/generar_respaldo.py
```

## Correo del proyecto

`backend/domino/notify` envía por Gmail un resumen general del proyecto a los trabajadores registrados: estado, versión aprobada, versiones, alternativas A–D, cierre vial y últimos eventos. Funciona como servidor MCP (`groundzero-correo`). Según D-015, las entregas automáticas las decide el agente Mistral; en la demo solo se envían al equipo. Diseño y tareas pendientes: [AGENTE_CORREO.md](backend/domino/notify/AGENTE_CORREO.md).

```bash
python -m pip install -r backend/requirements-mcp.txt
cp backend/domino/notify/destinatarios.example.json backend/domino/notify/destinatarios.json
make mail-mcp
```

- `destinatarios.json` define ids, nombres, correos y grupos. Las herramientas solo aceptan esos ids o grupos, nunca direcciones escritas a mano. El archivo no se sube a Git.
- `send_project_email` muestra la vista previa y solo envía con `confirm=true`. Cada trabajador recibe su propio correo. Los envíos quedan registrados en `.outbox/envios.jsonl`.
- Variables en `.env`:
  - `MAIL_TRANSPORT=smtp` envía desde `GMAIL_SENDER`, con la contraseña de aplicación de esa cuenta en `GMAIL_APP_PASSWORD`.
  - Sin `MAIL_TRANSPORT`, los correos quedan como archivos `.eml` en `.outbox/` y no sale nada.
  - `MAIL_API_URL=http://127.0.0.1:8000` toma el estado en vivo de la API.
  - El resto de las opciones está documentado en `backend/domino/notify/server.py`.
- Para usarlo desde Claude Code: `claude mcp add groundzero-correo -e PYTHONPATH=$PWD/backend -- $PWD/.venv/bin/python -m domino.notify.server`.

## Arranque

1. Abrir [el centro de operaciones](planning/ops-center/index.html) en un navegador moderno. Funciona con los datos incluidos en el repositorio.
2. Leer [la organización del proyecto](ORGANIZACION.md) y elegir una tarea de la [lista única del equipo](planning/TASKS.md#tareas-por-integrante).
3. Para trabajar en agentes, API o interfaz, usar el mismo [esquema JSON](planning/contracts/schema_demo.json) y [mock compartido](planning/contracts/mock_data.json).

Para servir el centro localmente desde la raíz del repositorio:

```bash
cd planning
npm run serve
```

Abrir `http://localhost:8765`. El servidor usa Python 3. Todo `planning/` está versionado: centro de operaciones, `tasks.json`, `data/`, scripts y pruebas. Para regenerar y comprobar la planificación, usar Node.js 20 o superior desde `planning/`.

```bash
npm run build
npm run check
npm test
```

El centro guarda los cambios en el navegador. Para compartirlos, exportar `tasks.json`, incorporarlo a la rama de trabajo y regenerar los archivos.

## Documentos

| Documento | Qué contiene |
|---|---|
| [Ficha de postulación](FICHA_POSTULACION.md) | Problema, solución y avance listos para pegar en el formulario |
| [Organización](ORGANIZACION.md) | Equipo, responsabilidades, alcance P0, hitos e integración |
| [AGENTS.md](AGENTS.md) | Instrucciones para asistentes de código |
| [Tareas del equipo](planning/TASKS.md) | Las 87 tareas agrupadas por responsable |
| [Planificación](planning/README.md) | Centro de operaciones, fuentes de verdad y trabajo con Git |
| [Arquitectura](planning/ARCHITECTURE.md) | Componentes, datos, estados e integración |
| [Contratos](planning/API_CONTRACTS.md) | Interfaces compartidas, evidencia y responsables |
| [Guion de la demo](planning/DEMO_SCRIPT.md) | Caso Providencia EA5, 90 segundos, pruebas y respaldo |
| [Correo automatizado](backend/domino/notify/AGENTE_CORREO.md) | MCP de correo, entregas a cargo del agente Mistral y reglas de envío |
| [División de tareas](planning/DIVISION_DE_TAREAS.md) | Qué hace cada integrante (Lucho lleva el frontend) |
| [Contexto original](contexto/README.md) | PDF completo, diagramas, brief, resumen de la mentoría y JSON de referencia |

## Caso de prueba

En una simulación de Providencia EA5, el mandante pide sumar 800 m². El equipo compara cuatro alternativas y reevalúa la oferta cuando un cierre vial afecta las entregas. La demo usa una venta incremental de 21.000 UF y prueba los tres escenarios de acopio frente a un margen mínimo del 15%. La última versión aprobada se conserva mientras la oficina técnica revisa la nueva propuesta.
