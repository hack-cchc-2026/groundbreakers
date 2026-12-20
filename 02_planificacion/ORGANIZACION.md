# Organización del proyecto

GroundZero es la propuesta de Groundbreakers para el Track 01 de Hack CChC 2026. El usuario principal es la oficina técnica de una constructora durante el estudio de propuestas. La decisión que debe poder tomar es qué cambio de diseño ofrecer, con qué respaldo técnico y bajo qué condiciones de costo y plazo.

## Equipo y entregas

| Persona | Responsabilidad | Primera entrega | Carga P0 |
|---|---|---|---|
| Lucho | Frontend, tipos TypeScript, orquestador y grafo de impacto (DDG, propagación y activación selectiva) | Acuerdo de interfaces en CORE-01, tipos y mocks en CORE-04 e interfaz base en FE-01 | 21,25 h |
| Camilo | Base de datos, versiones, ingesta, Match, Normativa, Ingeniería, Costos y Plazos, replay | Estructura inicial en CORE-02 y comprobación de ficha y Match en CORE-03 | 22 h |
| Vicho | API y eventos SSE, contratos, runtime LLM, trazas, consolidación, Arquitectura, alternativas, monitor, correo e integración E2E | Modelos compartidos en CORE-03 y esqueleto de API en API-01 | 23,75 h |
| Javi | Expediente y referencia normativa, entrevistas, evidencia, competencia, piloto y pitch | RES-04, RES-03 y RES-01; dossier demo en torno a H5 y regla de zona en H6 | 21,25 h |

La [lista única de tareas por integrante](TASKS.md#tareas-por-integrante) reúne dependencias, entregables, estimaciones y criterios de aceptación.

## Estado del producto en `main`

- **Interfaz y API.** El caso sintético de Providencia permite evaluar la ficha base, seguir eventos, comparar A–D, dejar B pendiente de revisión y medir el efecto del cierre vial. La API también registra decisiones humanas. La interfaz todavía muestra la selección para revisión, sin un formulario de aprobación o rechazo.
- **Agente.** Resume cada evaluación, interpreta solicitudes y avisos escritos, propone la alternativa y responde al cierre vial. Las tareas simples van a Mistral y las complejas a OpenRouter. Revisa los casos de cada obra y lee los avisos de la bandeja en el espacio de trabajo vivo. Usa los agentes de dominio de `03_backend/data/` como herramientas y se verifica con 56 casos grabados.
- **Datos.** `03_backend/data/` ya tiene ingesta local, trazabilidad, Match, agentes de dominio y SQLite. El agente usa sus cálculos; falta conectar la ingesta al contrato que consume la API en memoria y exponer la carga de documentos en la app.
- **Correo.** El servidor MCP prepara y envía resúmenes con confirmación y una lista cerrada de destinos. El despachador automático por evento existe y está apagado por defecto (`MAIL_AUTO`). La auditoría en la interfaz sigue pendiente.

## Acuerdo de integración en M0

Camilo define cómo ingesta y Match producen `ProjectVersion` y `MatchOutput`. Vicho publica los modelos compartidos y los expone en la API; Lucho consume `AgentInput` en el orquestador y usa los mismos datos en las vistas, primero con el mock y después con el flujo integrado. Javi comprueba el objetivo de superficie, las unidades, las fuentes y los supuestos del escenario.

1. En CORE-01, abrir juntos [schema_demo.json](contracts/schema_demo.json), [mock_data.json](contracts/mock_data.json) y [API_CONTRACTS.md](API_CONTRACTS.md). Acordar campos, versiones y representación de evidencia y faltantes.
2. En CORE-03, validar el fixture normal, el caso sin comparables y el rechazo de una ficha de otra versión. Aprobar el contrato entre los tres desarrolladores.
3. En CORE-04, Lucho deriva tipos y mocks para el frontend. Los cambios del intercambio empiezan en el contrato y el mock compartidos y se revisan con sus consumidores.

## Alcance P0

1. Abrir PDF y Excel de la demo, conservar sus versiones y crear una ficha con referencias por campo.
2. Ejecutar Match explicable sobre antecedentes sintéticos y entregar los hallazgos a los agentes que revisan la misma versión.
3. Evaluar el cambio del mandante y comparar cuatro alternativas usando el grafo de impacto, el programa y las restricciones de la oferta.
4. Inyectar un aviso vial simulado. Reevaluar si coincide el tramo y se superponen las fechas. Hacer visible el efecto del acopio en el margen y conservar la última versión aprobada.
5. Completar la revisión humana, probar el flujo con y sin conexión y preparar el recorrido de 90 segundos.

P1 es trabajo opcional según la holgura real previa al cierre de funcionalidades. Los conectores de obras reales y mapas están en P2. El [guion de la demo](DEMO_SCRIPT.md) ordena los recortes y documenta las contingencias.

### Caso de prueba

| Revisión | Configuración | Resultado esperado |
|---|---|---|
| `rev_A` | 4 pisos × 400 m², 12 m | Versión base aprobada del caso sintético |
| `rev_B` | 6 pisos × 400 m², 18 m | Propuesta de +800 m² que excede los límites base del supuesto EA5 |
| `rev_C` | 5 pisos × 480 m², 15 m | Alternativa B, +800 m², 17.500 UF y 42 días; queda en revisión |

En el cierre vial simulado, la alternativa de acopiar por 300 UF deja 50 UF de holgura. A 350 UF queda justo en el 15% de margen y a 400 UF cae al 14,76%. El ejercicio incluye un cierre sin cruce, evidencia sanitaria histórica y un borrador de consulta a proveedores sujeto a aprobación. La zona del predio es un supuesto de la simulación. La aplicación a un predio real requiere comprobar plano, normativa y CIP.

## Hitos

Horas relativas al comienzo de la hackathon. El equipo dispone de 28 h planificadas de trabajo por persona. El [roadmap](ROADMAP.md) recalcula los tiempos a partir de `tasks.json`.

| Hito | Fin P0 | Qué debe verse |
|---|---:|---|
| M0 · Contratos | H3 | Acuerdo registrado, fixture validado y tipos de interfaz |
| M1 · Interfaz integrada | H10,25 | Web, API y orquestador conectado con stubs, progreso y consolidado |
| M2 · Primera evaluación | H20,25 | Ingesta, Match y hallazgos con sus fuentes |
| M3 · Cambio y alternativas | H22,25 | A–D comparadas y B pendiente de revisión |
| M4 · Cierre de funcionalidades | H24,25 | Cierre relevante, control negativo y frontera de margen probados con red y replay |
| M5 · Ensayo | H25,75 | Dos corridas en la máquina de presentación y video de respaldo |
| M6 · Entrega | H27,25 | Pitch ensayado, deck, video y entrega coordinada |

La cadena crítica pasa por CORE-03/04, el frontend y el orquestador de Lucho, las alternativas, las integraciones INT-03/04/05 de Vicho, el ensayo técnico y el pitch. Javi protege los desbloqueos de Camilo con el expediente y la normativa antes de H6. El equipo revisa bloqueos y tiempos cada cuatro horas, según el [roadmap](ROADMAP.md).

## Archivos y módulos

| Ruta | Función |
|---|---|
| `01_contexto/` | Fuentes originales y JSON de referencia |
| `02_planificacion/tasks.json` | Backlog, hitos, integrantes y estimaciones |
| `02_planificacion/data/` | Fuentes del centro de operaciones y documentos generados |
| `02_planificacion/contracts/` | Esquema y mock compartidos del caso de prueba |
| `02_planificacion/ops-center/` | Centro de operaciones estático |
| `02_planificacion/scripts/`, `02_planificacion/tests/` | Generación y pruebas del plan |
| `03_backend/` | API FastAPI (`domino/`), agentes de dominio (`data/`) y pruebas, detallados en [Arquitectura](ARCHITECTURE.md) |
| `04_frontend/` | App web en React y Vite |
| `05_datos/` | Datos sintéticos de la demo, respuestas grabadas del agente y mercado por comuna |
| `06_pruebas/` | Suites, comandos y resultados para verificar el prototipo |

La [estructura completa](../README.md#estructura-del-repositorio) está en el README principal.

## Trabajo compartido

Partir del id de tarea. Actualizar las fuentes del plan, regenerar y revisar las pruebas cuando corresponda. Los cambios del centro guardados en el navegador se comparten exportando `tasks.json`. Las integraciones INT-01 a INT-05 reúnen a los responsables de las capas involucradas. El criterio de cierre es el de [DEFINITION_OF_DONE.md](DEFINITION_OF_DONE.md).

El [README](README.md) reúne el arranque de la demo y los límites de la versión actual. Usa las fuentes de planificación para modificar tareas y los fixtures sintéticos para reproducir el caso.

## Ideas para implementar en la app

| Orden sugerido | Idea | Qué debería poder hacer la oficina técnica |
|---|---|---|
| 1 · P0 | Bandeja del expediente versionado | Cargar documentos, ver la ficha extraída y corregir faltantes. Abrir la fuente de un dato con archivo, revisión, fecha y página o celda cuando corresponda. Vicho y Camilo conectan la ingesta al contrato y Lucho lleva el flujo a la interfaz. |
| 2 · P0 | Revisión humana y registro de decisiones | Elegir B, justificar una aprobación, un rechazo o una solicitud de cambios y ver quién decidió sobre qué versión y con qué evidencia. La alternativa elegida permanece pendiente hasta la aprobación explícita. |
| 3 · P0 | Comparador y monitoreo de margen | Ver área, costo, plazo, margen y holgura junto al requisito que restringe cada alternativa. Ajustar el acopio y distinguir el aviso relevante del aviso sin cruce. Los cálculos y umbrales salen de la API. |
| 4 · P1 | Panel de comparables y evidencia faltante | Abrir cada antecedente sanitario, entender por qué entró o quedó excluido y convertir un faltante del proyecto actual en una consulta revisable. |
| 5 · P1 | Bandeja de comunicaciones | Previsualizar avisos y consultas con sus fuentes y destinatarios. Registrar el estado de la entrega en la línea de tiempo. Para automatizar avisos, usar disparadores explícitos, lista cerrada e idempotencia por evento. |
| 6 · P1 | Espacios por proyecto y roles | Separar los expedientes por proyecto y distinguir quién puede consultar, editar o aprobar. Completar permisos y auditoría antes de incorporar documentos de una constructora. |

Las prioridades son propuestas. El próximo recorrido de integración empieza con un expediente sintético, pasa por una corrección trazable y termina con una decisión registrada y el margen recalculado.
