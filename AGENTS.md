# Instrucciones para agentes

## Antes de cambiar archivos

- Leer [ORGANIZACION.md](ORGANIZACION.md), ubicar la tarea en [planning/TASKS.md](planning/TASKS.md) y respetar sus criterios de aceptación.
- Consultar [arquitectura](planning/ARCHITECTURE.md), [contratos](planning/API_CONTRACTS.md) y [decisiones](planning/DECISIONS.md) según el módulo. Mantener como propuestas las decisiones que el equipo aún no aprueba.
- Trabajar sobre P0. P1 se evalúa durante el plan y antes de M4. Después del cierre de funcionalidades, concentrar cambios en correcciones y ensayo.
- Consultar Context7 para documentación actual cuando la tarea dependa de una biblioteca, framework, SDK, API, CLI o servicio. Resolver el nombre con `resolve-library-id`, salvo si ya se proporcionó el ID exacto, y consultar cada concepto con `query-docs`. Este paso se omite para conceptos generales y cambios ajenos a esas APIs.

## Fuentes de verdad

- `planning/tasks.json` fija tareas, responsables, dependencias, estimaciones e hitos. `planning/data/*.json` mantiene los datos del plan.
- `planning/contracts/schema_demo.json` y `planning/contracts/mock_data.json` son la referencia compartida de la demo. Coordinar cambios de forma, unidades y semántica con Camilo, Lucho y Vicho. Vicho deriva tipos y mocks de los mismos contratos que consume el backend.
- Los archivos marcados como generados y las secciones `AUTOGEN` se actualizan con `npm run build` desde `planning/`.
- `contexto/` conserva los insumos de referencia. La aplicación integra los datos de `planning/contracts/`.

## Reglas del dominio

- Mantener `project_id`, versión y referencias de evidencia a lo largo de la evaluación. Un documento, aviso o evaluación nuevos conservan las versiones anteriores. La revisión humana fija cuál queda aprobada.
- Identificar origen de cada dato y conservar archivo, revisión, localizador y fecha cuando estén disponibles. `null` es desconocido, cero es una magnitud y una lista vacía representa ausencia de resultados.
- Calcular áreas, costos, plazos y margen con reglas reproducibles. Comparar el margen antes de redondear. El modelo de lenguaje puede extraer, explicar y redactar con evidencia.
- Usar datos sintéticos o simulados para la demo. Mantener credenciales, material local de herramientas y datos privados de constructoras fuera de Git.

## Correo del proyecto

- `backend/domino/notify` envía el resumen del proyecto por Gmail y se expone como servidor MCP. Antes de cambiarlo, leer [AGENTE_CORREO.md](backend/domino/notify/AGENTE_CORREO.md).
- Solo se envía a ids o grupos de `destinatarios.json`, nunca a direcciones escritas a mano. En la demo, el único destino es el grupo `equipo`.
- Las entregas automáticas las decide el agente Mistral (D-015). El modelo redacta la nota y decide si se envía; las cifras del correo salen del código y `confirm=true` lo pone el backend.
- `destinatarios.json`, `.outbox/`, `.env` y la contraseña de aplicación nunca entran a Git. Para ensayar sin enviar, usar `MAIL_TRANSPORT=outbox`.

## Verificación

Desde `planning/`, correr `npm run build`, `npm run check` y `npm test` cuando se modifica el plan o el mock. Un cambio de contrato se comprueba con el fixture válido, resultados vacíos de Match, campos ausentes y una ficha de otra versión. En el backend, `make e2e` corre las pruebas de la API y del correo; las del servidor MCP se saltan si falta `backend/requirements-mcp.txt`. Consultar la [definición de terminado](planning/DEFINITION_OF_DONE.md) antes de cerrar una tarea.
