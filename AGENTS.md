# Instrucciones para agentes

## Antes de cambiar archivos

- Leer el [README](README.md) y [ORGANIZACION.md](02_planificacion/ORGANIZACION.md), ubicar la tarea en [02_planificacion/TASKS.md](02_planificacion/TASKS.md) y respetar sus criterios de aceptación.
- Consultar [arquitectura](02_planificacion/ARCHITECTURE.md), [contratos](02_planificacion/API_CONTRACTS.md) y [decisiones](02_planificacion/DECISIONS.md) según el módulo. Mantener como propuestas las decisiones que el equipo aún no aprueba.
- Trabajar sobre P0. P1 se evalúa durante el plan y antes de M4. Después del cierre de funcionalidades, concentrar cambios en correcciones y ensayo.
- Consultar Context7 para documentación actual cuando la tarea dependa de una biblioteca, framework, SDK, API, CLI o servicio. Resolver el nombre con `resolve-library-id`, salvo si ya se proporcionó el ID exacto, y consultar cada concepto con `query-docs`. Este paso se omite para conceptos generales y cambios ajenos a esas APIs.

## Fuentes de verdad

- `02_planificacion/tasks.json` fija tareas, responsables, dependencias, estimaciones e hitos. `02_planificacion/data/*.json` mantiene los datos del plan.
- `02_planificacion/contracts/schema_demo.json` y `02_planificacion/contracts/mock_data.json` son la referencia compartida de la demo. Coordinar cambios de forma, unidades y semántica con Camilo, Lucho y Vicho. Lucho deriva tipos y mocks de los mismos contratos que consume el backend.
- Los archivos marcados como generados y las secciones `AUTOGEN` se actualizan con `npm run build` desde `02_planificacion/`.
- `01_contexto/` conserva las referencias publicables. Guarda insumos privados en `01_contexto/privado/` o `data/privado/`. La API usa `02_planificacion/contracts/mock_data.json` y `05_datos/demo/providencia.json`. Los módulos de `03_backend/data/` usan `05_datos/mock_data.json`.

## Reglas del dominio

- Mantener `project_id`, versión y referencias de evidencia a lo largo de la evaluación. Un documento, aviso o evaluación nuevos conservan las versiones anteriores. La revisión humana fija cuál queda aprobada.
- Identificar origen de cada dato y conservar archivo, revisión, localizador y fecha cuando estén disponibles. `null` es desconocido, cero es una magnitud y una lista vacía representa ausencia de resultados.
- Calcular áreas, costos, plazos y margen con reglas reproducibles. Comparar el margen antes de redondear. El modelo de lenguaje puede extraer, explicar y redactar con evidencia.
- Usar datos sintéticos o simulados para la demo. Mantener credenciales, material local de herramientas y datos privados de constructoras fuera de Git.

## Agente con Mistral y OpenRouter

- `03_backend/domino/agent` resume evaluaciones, interpreta solicitudes y avisos en texto, propone la alternativa y responde a un cierre vial. Antes de cambiarlo, leer su [README](03_backend/domino/agent/README.md).
- Las tareas simples van a Mistral y las complejas a OpenRouter, cada una con respaldo. El modelo no calcula: pide herramientas que llaman a los agentes de dominio de `03_backend/data/`, y el código verifica su respuesta antes de aceptarla.
- Un cambio en instrucciones, herramientas o entradas de una tarea cambia la clave de sus respuestas grabadas. Después de cambiarlas, regrabar con `make agent-record` (gasta crédito) y comprobar con `make agent-eval`.
- Las claves solo van en `.env`. Nunca imprimirlas ni cargar `.env` en la shell con `source`; `make api` y la CLI del agente lo leen sin mostrarlo.

## Correo del proyecto

- `03_backend/domino/notify` expone el resumen y correo mediante un servidor MCP. Admite bandeja local, Gmail SMTP, API de Gmail y Resend. Antes de cambiarlo, leer [AGENTE_CORREO.md](03_backend/domino/notify/AGENTE_CORREO.md).
- Solo se envía a ids o grupos de `destinatarios.json`, nunca a direcciones escritas a mano. En la demo, el único destino es el grupo `equipo`.
- El despachador automático de D-015 (`notify/agent.py`) se activa con `MAIL_AUTO=1` y está apagado por defecto. La tabla de disparadores y los destinatarios los decide el código; Mistral solo redacta la nota. La herramienta MCP pide confirmación explícita para enviar. Los montos y estados salen del código.
- `destinatarios.json`, `.outbox/`, `.env` y la contraseña de aplicación nunca entran a Git. Para ensayar sin enviar, usar `MAIL_TRANSPORT=outbox`.

## Verificación

Desde `02_planificacion/`, correr `npm run build`, `npm run check` y `npm test` cuando se modifica el plan o el mock. Un cambio de contrato se comprueba con el fixture válido, resultados vacíos de Match, campos ausentes y una ficha de otra versión. En el backend, `make e2e` corre las pruebas de la API, del agente y del correo; las del servidor MCP se saltan si falta `03_backend/requirements-mcp.txt`. `make agent-eval` repite los casos del agente con las respuestas grabadas, sin red. Consultar la [definición de terminado](02_planificacion/DEFINITION_OF_DONE.md) antes de cerrar una tarea.
