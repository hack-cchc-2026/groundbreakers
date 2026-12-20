<!-- Archivo generado por scripts/build.mjs desde 02_planificacion/data/risks.json. No editar a mano: edita la fuente y ejecuta `node scripts/build.mjs`. -->

# Riesgos

Revisar en cada stand-up (cada 4 h). El responsable vigila el disparador y activa la contingencia.

| Id | Riesgo | Prob. | Impacto | Responsable | Mitigación | Contingencia | Disparador |
|---|---|---|---|---|---|---|---|
| R-01 | Falla la API del LLM o la red durante la demo | media | alto | Camilo | Caché de replay (AGT-02) verificada sin red en INT-04 y DEMO-03. | DEMO_REPLAY=1; si falla todo, video de respaldo (DEMO-02). | Timeout > 20 s en el ensayo o red inestable en el lugar. |
| R-02 | Integración tardía: los módulos no calzan entre sí | alta | alto | Vicho | Contratos congelados en M0, fixtures compartidas, integración con stubs en M1 (INT-01). | Congelar features y dedicar 2 h de los 3 devs a integrar. | INT-01 no cerrado a la hora 11. |
| R-03 | Parámetros normativos de la comuna demo no verificables a tiempo | media | medio | Javi | Preinvestigación en sources.json; RES-01 con timebox de 30 min por zona. | Parámetros sintéticos con verified=false, dicho explícitamente en la demo. | RES-01 sin cerrar a la hora 4. |
| R-04 | Resultados de agentes inconsistentes entre corridas | media | medio | Vicho | Estado y cifras en código (D-003); structured outputs; tests del flujo. | Usar las respuestas grabadas del último ensayo bueno. | Dos corridas seguidas con estado distinto. |
| R-05 | Que el jurado perciba la demo como guionada o animación | media | alto | Javi | Mostrar trazas de AgentRun, permitir un cambio distinto en vivo (superficie o materialidad), badges de origen de datos. | Responder con la traza y el motivo de activación de cada agente. | Pregunta del jurado sobre si es real. |
| R-06 | Sobrecarga de una persona en el camino crítico | media | alto | Lucho | Gantt con cadena crítica en el centro de operaciones; revisión cada 4 h. | Reasignar tareas P0 desde Javi o Vicho y recortar P1 (lista de recorte). | Hito atrasado más de 2 h. |
| R-07 | Ingesta de PDF/Excel frágil | media | medio | Camilo | Documentos demo nacidos digitales y controlados; ficha de referencia para medir. | INGEST_FALLBACK=1 carga la ficha de referencia. | Precisión < 80% a la hora 18. |
| R-08 | Cifras de evidencia o mercado mal citadas | media | alto | Javi | evidence.json con estado de verificación y redacción segura; RES-07. | Quitar la cifra del pitch si no está verificada. | Cifra sin página o fuente original. |
| R-09 | Costos de API mayores a lo previsto | baja | medio | Vicho | Registro de tokens por AgentRun, replay en desarrollo de UI, modelo configurable por agente. | Decidir en equipo un modelo más económico para agentes simples. | Gasto acumulado supera el presupuesto acordado en el kickoff. |
| R-10 | Alcance que crece (scope creep) | alta | medio | Lucho | Prioridades P0–P3 visibles; nuevas ideas entran como P2/P3 al backlog. | Feature freeze en M4 sin excepciones. | Tarea nueva P0 después de M2. |
| R-11 | Problema legal o de términos de uso al usar datos públicos | baja | medio | Javi | Usar descargas manuales y fuentes oficiales; citar; no scrapear masivamente. | Datos simulados etiquetados. | Términos de uso que prohíban el uso automatizado. |
| R-12 | Un competidor ya resuelve lo mismo (pregunta del jurado) | alta | medio | Javi | Matriz competitiva verificada; diferenciación: Chile/comuna, memoria histórica propia, efecto dominó explicable, complemento a herramientas existentes. | Mostrar el referente como validación del problema. | Pregunta del jurado. |
| R-13 | Cansancio y errores en las últimas horas | alta | medio | Javi | Turnos de descanso planificados; freeze en M4; checklist de demo. | La demo la opera quien está más descansado. | Errores repetidos en commits a main. |
| R-14 | Docker o Postgres no funciona en una máquina | media | bajo | Camilo | SQLite como modo degradado; Neon como opción en la nube. | La laptop que funciona es la de la demo. | CORE-05 falla en alguna máquina. |
