<!-- Archivo generado por scripts/build.mjs desde 02_planificacion/data/decisions.json. No editar a mano: edita la fuente y ejecuta `node scripts/build.mjs`. -->

# Registro de decisiones

Formato ADR liviano. Estados: propuesta → aceptada / reemplazada / descartada. Las propuestas se confirman en el kickoff (CORE-01).

| Id | Decisión | Responsable | Estado | Fecha |
|---|---|---|---|---|
| D-001 | Foco del MVP: viabilidad y efecto dominó para la oficina técnica | Javi | propuesta | 2026-12-18 |
| D-002 | El proyecto se representa como ficha paramétrica + documentos | Lucho | propuesta | 2026-12-18 |
| D-003 | Cálculos deterministas, LLM para extraer, explicar y sintetizar | Lucho | propuesta | 2026-12-18 |
| D-004 | Orquestador propio con asyncio en lugar de framework multiagente | Lucho | propuesta | 2026-12-18 |
| D-005 | LLM: Mistral AI directo y modelos Mistral por OpenRouter | Lucho | propuesta | 2026-12-18 |
| D-006 | PostgreSQL + pgvector + full-text como única persistencia | Camilo | propuesta | 2026-12-18 |
| D-007 | La evaluación temporal es una capacidad, no un agente | Camilo | propuesta | 2026-12-18 |
| D-008 | Frontend React + Vite, backend FastAPI, progreso por SSE | Vicho | propuesta | 2026-12-18 |
| D-009 | Datos sintéticos etiquetados y resultados nunca hardcodeados | Javi | propuesta | 2026-12-18 |
| D-010 | Caso de demo en Providencia, zona EA5 | Javi | propuesta | 2026-12-18 |
| D-011 | División del trabajo por capas con dueño de contrato | Lucho | reemplazada | 2026-12-18 |
| D-012 | Sin cotización automática a proveedores en el MVP | Javi | propuesta | 2026-12-18 |
| D-013 | Centro de operaciones estático con JSON canónico en git | Lucho | aceptada | 2026-12-18 |
| D-014 | Monitoreo por eventos con activación selectiva | Lucho | propuesta | 2026-12-18 |
| D-015 | Entregas por correo automatizadas por el agente Mistral | Vicho | aceptada | 2026-12-19 |
| D-016 | Lucho lleva el frontend; Vicho, API, contratos e integración | Vicho | aceptada | 2026-12-19 |

## D-001 — Foco del MVP: viabilidad y efecto dominó para la oficina técnica

- **Estado:** propuesta · **Responsable:** Javi · **Fecha:** 2026-12-18
- **Contexto:** Tres propuestas (efecto dominó, información faltante, externalidades) y un fin de semana. El mentor sugirió enfocarse en viabilidad ligada a la comuna y a datos públicos, con la oficina técnica como cliente.
- **Decisión:** El MVP P0 integra ingesta, Match explicable, evaluación de cuatro alternativas, cierre vial simulado y revisión humana de la oferta. Conectores territoriales y mapas quedan en P2.
- **Alternativas:** Cubrir las tres propuestas con la misma profundidad; Solo detección de inconsistencias
- **Justificación:** Una historia completa y demostrable vale más que tres funcionalidades a medias; la Propuesta 2 aparece dentro del flujo (hallazgos de información faltante).
- **Consecuencias:** La Propuesta 3 se muestra como evento externo simulado o como visión si no hay tiempo.

## D-002 — El proyecto se representa como ficha paramétrica + documentos

- **Estado:** propuesta · **Responsable:** Lucho · **Fecha:** 2026-12-18
- **Contexto:** Parsear planos CAD/BIM en un fin de semana es inviable y no es el diferenciador.
- **Decisión:** ProjectSheet (JSON) con parámetros, partidas y documentos presentes; la ingesta la extrae de EETT y presupuesto. IFC/DXF quedan en visión (P3).
- **Alternativas:** Parsear IFC con IfcOpenShell; Leer DXF con ezdxf
- **Justificación:** Los parámetros de la ficha son los que mueven normativa, costo y plazo.
- **Consecuencias:** La demo no muestra planos 3D; sí muestra qué láminas deben actualizarse.

## D-003 — Cálculos deterministas, LLM para extraer, explicar y sintetizar

- **Estado:** propuesta · **Responsable:** Lucho · **Fecha:** 2026-12-18
- **Contexto:** El jurado y la oficina técnica deben confiar en cifras y cumplimiento normativo.
- **Decisión:** Propagación de impacto, costos, plazos, reglas normativas y estado del proyecto se calculan en código. El LLM extrae fichas, redacta explicaciones, detecta inconsistencias textuales y genera alternativas dentro de operadores válidos.
- **Alternativas:** Que cada agente sea un prompt libre
- **Justificación:** Reproducible, testeable y explicable; evita cifras inventadas.
- **Consecuencias:** Más trabajo de modelado (DDG, reglas), menos riesgo en la demo.

## D-004 — Orquestador propio con asyncio en lugar de framework multiagente

- **Estado:** propuesta · **Responsable:** Lucho · **Fecha:** 2026-12-18
- **Contexto:** El flujo es un DAG pequeño con activación selectiva y trazabilidad a medida.
- **Decisión:** Orquestador propio (~300 líneas) con interfaz Agent.run(AgentInput) → AgentOutput.
- **Alternativas:** LangGraph; Pydantic AI; CrewAI; Microsoft Agent Framework (sucesor de AutoGen)
- **Justificación:** Menos curva de aprendizaje y control total del replay y del SSE; migrable a LangGraph después.
- **Consecuencias:** Si Lucho ya domina LangGraph puede usarlo respetando los mismos contratos.

## D-005 — LLM: Mistral AI directo y modelos Mistral por OpenRouter

- **Estado:** propuesta · **Responsable:** Lucho · **Fecha:** 2026-12-18
- **Contexto:** Se necesita extracción estructurada confiable en español y razonamiento sobre documentos largos.
- **Decisión:** Usar Chat Completions con Mistral AI o OpenRouter. Elegir proveedor y modelo mediante variables del backend, y ejecutar la demo local con DEMO_REPLAY=1.
- **Alternativas:** OpenAI API; Gemini (free tier; usa los datos para mejorar productos); Ollama local
- **Justificación:** La interfaz común permite ensayar con un proveedor y cambiarlo por configuración. La demo local conserva la explicación determinista.
- **Consecuencias:** Las llamadas en vivo requieren la clave del proveedor elegido. El adaptador de la demo genera explicaciones; la integración de salidas estructuradas y modelos por agente queda en AGT-01.

## D-006 — PostgreSQL + pgvector + full-text como única persistencia

- **Estado:** propuesta · **Responsable:** Camilo · **Fecha:** 2026-12-18
- **Contexto:** Se necesitan datos relacionales, JSON, texto y vectores.
- **Decisión:** PostgreSQL en Docker Compose con pgvector; SQLite como modo degradado; Neon como opción en la nube.
- **Alternativas:** Qdrant/Chroma + Postgres; Solo SQLite; Supabase
- **Justificación:** Una sola pieza de infraestructura y búsqueda híbrida en SQL.
- **Consecuencias:** Docker en las 3 máquinas.

## D-007 — La evaluación temporal es una capacidad, no un agente

- **Estado:** propuesta · **Responsable:** Camilo · **Fecha:** 2026-12-18
- **Contexto:** El brief pide evaluar si lo temporal es agente independiente o capacidad transversal.
- **Decisión:** Agente 'Costos y Plazos' calcula plazo; todo hallazgo puede declarar schedule_impact_days.
- **Alternativas:** Agente de Plazos independiente
- **Justificación:** Plazo y costo comparten insumos (cantidades, ratios históricos); un agente extra suma latencia y coordinación sin información nueva.
- **Consecuencias:** Si en el futuro se integra un cronograma real (MS Project/P6), se separa en su propio agente.

## D-008 — Frontend React + Vite, backend FastAPI, progreso por SSE

- **Estado:** propuesta · **Responsable:** Vicho · **Fecha:** 2026-12-18
- **Contexto:** Ver a los agentes trabajar en vivo es clave para la demo.
- **Decisión:** React + Vite + TypeScript + Tailwind + shadcn/ui + React Flow; FastAPI con SSE y fallback a polling.
- **Alternativas:** Next.js; WebSockets; Streamlit
- **Justificación:** SSE es unidireccional y simple; Vite evita la complejidad de SSR.
- **Consecuencias:** Dos procesos en desarrollo (api y web).

## D-009 — Datos sintéticos etiquetados y resultados nunca hardcodeados

- **Estado:** propuesta · **Responsable:** Javi · **Fecha:** 2026-12-18
- **Contexto:** La demo debe mostrar trabajo real de los agentes, con datos que se pueden simular.
- **Decisión:** Todo dato lleva data_origin (real, histórico, simulado, sintético) visible en la UI. La UI nunca contiene resultados escritos a mano: muestra lo que devuelven los agentes, en vivo o desde la caché de replay producida por ellos.
- **Alternativas:** Demo guionada con resultados fijos
- **Justificación:** Credibilidad ante el jurado.
- **Consecuencias:** Hay que regenerar la caché de replay si cambian prompts o datos.

## D-010 — Caso de demo en Providencia, zona EA5

- **Estado:** propuesta · **Responsable:** Javi · **Fecha:** 2026-12-18
- **Contexto:** El PDF completo define el caso central y su umbral económico. Ñuñoa fue una alternativa preinvestigada.
- **Decisión:** Planificar la demo P0 sobre un predio ficticio EA5, con 5 pisos y 16 m como límites base citados; confirmar el paquete documental en RES-01.
- **Alternativas:** Ñuñoa Z-1D (preinvestigada); Usar reglas simuladas si no se puede respaldar la fuente en el kit offline
- **Justificación:** Unifica el expediente, restricciones y cierre vial del PDF con la historia del jurado.
- **Consecuencias:** NORM-01 incorpora artículo 4.3.11, cuadro 16, p. 49. Ocupación y demás condiciones prediales quedan pendientes hasta acreditar evidencia.

## D-011 — División del trabajo por capas con dueño de contrato

- **Estado:** reemplazada · **Responsable:** Lucho · **Fecha:** 2026-12-18
- **Contexto:** Hipótesis inicial: Lucho agentes, Vicho frontend, Camilo datos. Lucho quedaba sobrecargado y el frontend bloqueado por la API.
- **Decisión:** Lucho = cerebro (contratos, runtime, orquestador, DDG, alternativas, monitoreo, agente Arquitectura). Camilo = conocimiento y agentes de dominio (DB, ingesta, Match, Normativo, Costos y Plazos, Ingeniería, replay). Vicho = experiencia y API (FastAPI, SSE, frontend, E2E). Javi = negocio y datos de dominio (normativa verificada, proyecto demo, pitch).
- **Alternativas:** Hipótesis inicial por capa; Slices verticales por propuesta
- **Justificación:** Balancea ~21–23 h P0 por persona y deja la cadena crítica visible en el Gantt; Javi produce contenido de dominio que desbloquea a Camilo.
- **Consecuencias:** Los contratos (CORE-03) se congelan en la hora 2; cambios solo por PR revisado. Camilo, Lucho y Vicho revisan primero el contrato común y el fixture de Providencia en CORE-01/03. Reemplazada por D-016 (Lucho lleva el frontend).

## D-012 — Sin cotización automática a proveedores en el MVP

- **Estado:** propuesta · **Responsable:** Javi · **Fecha:** 2026-12-18
- **Contexto:** El mentor indicó que los proveedores no publican precios y la cotización toma semanas.
- **Decisión:** Costos desde históricos propios de la constructora e índices públicos; la cotización queda como visión.
- **Alternativas:** Scraping de precios de retail
- **Justificación:** Datos disponibles y defendibles.
- **Consecuencias:** Las cifras son rangos con método explícito, no cotizaciones.

## D-013 — Centro de operaciones estático con JSON canónico en git

- **Estado:** aceptada · **Responsable:** Lucho · **Fecha:** 2026-12-18
- **Contexto:** Se necesita una herramienta de planificación compartida sin montar backend.
- **Decisión:** 02_planificacion/tasks.json y 02_planificacion/data/*.json son la fuente de verdad; el centro de operaciones guarda cambios en el navegador y exporta JSON para commitear; los .md se regeneran con node scripts/build.mjs.
- **Alternativas:** GitHub Projects; Notion; Artifact con base de datos compartida
- **Justificación:** Cero infraestructura, versionado con el código y sin planes contradictorios.
- **Consecuencias:** Los cambios no se sincronizan solos entre dispositivos: exportar y commitear.

## D-014 — Monitoreo por eventos con activación selectiva

- **Estado:** propuesta · **Responsable:** Lucho · **Fecha:** 2026-12-18
- **Contexto:** No ejecutar todos los agentes ante cualquier cambio.
- **Decisión:** Cada evento pasa por el DDG; solo se activan los agentes cuyos parámetros vigilados cambian, y se registra el motivo.
- **Alternativas:** Reevaluación completa ante cada evento; Reevaluación periódica fija
- **Justificación:** Costo y latencia acotados; explicable en la UI.
- **Consecuencias:** El DDG debe cubrir los parámetros que mueven a cada agente.

## D-015 — Entregas por correo automatizadas por el agente Mistral

- **Estado:** aceptada · **Responsable:** Vicho · **Fecha:** 2026-12-19
- **Contexto:** Los trabajadores necesitan recibir por correo la información general del proyecto cuando cambia algo relevante, sin que alguien lo envíe a mano.
- **Decisión:** El servidor MCP groundzero-correo (03_backend/domino/notify) arma el resumen desde la API y envía por Gmail SMTP desde la cuenta emisora del proyecto. El agente Orquestador con Mistral decide cuándo enviar y redacta la nota; el backend valida destinatarios y confirma el envío. En la demo solo se envía al grupo equipo.
- **Alternativas:** Resend: sin dominio verificado solo entrega al dueño de la cuenta; Gmail API con OAuth: más configuración para la demo; Envío manual desde un cliente de correo
- **Justificación:** Gmail SMTP llega a varios destinatarios sin dominio propio. El modelo no escribe cifras y la lista de destinatarios es cerrada.
- **Consecuencias:** Falta integrar el despachador con function calling (03_backend/domino/notify/AGENTE_CORREO.md). La contraseña de aplicación y destinatarios.json quedan fuera de Git.

## D-016 — Lucho lleva el frontend; Vicho, API, contratos e integración

- **Estado:** aceptada · **Responsable:** Vicho · **Fecha:** 2026-12-19
- **Contexto:** El equipo definió en DIVISION_DE_TAREAS.md que Lucho desarrolla el frontend y la orquestación, y Vicho la API, los contratos y la integración. Con el frontend completo (14 h P0), Lucho no alcanzaba a hacer también todo el motor de agentes dentro de 28 h.
- **Decisión:** Lucho = frontend (FE-01…FE-12, tipos TypeScript CORE-04), orquestador (AGT-06), grafo de dependencias, propagación y activación selectiva (AGT-04, AGT-05, AGT-10). Vicho = API (API-01…API-05), contratos (CORE-03), integración y E2E (INT-01, INT-03, INT-04, INT-05), runtime LLM (AGT-01), trazas (AGT-03), consolidación (AGT-07), agente de Arquitectura (AGT-08), alternativas (AGT-11), monitoreo (AGT-13) y correo del proyecto. Camilo y Javi sin cambios.
- **Alternativas:** Mantener D-011 con Vicho en el frontend; Lucho con frontend y todo el motor de agentes (no cabe en 28 h)
- **Justificación:** Es el reparto factible que menos se aleja de DIVISION_DE_TAREAS.md: cargas P0 de 21,25 / 22 / 23,75 / 21,25 h, plan completo en H27,25 y todos los hitos a tiempo.
- **Consecuencias:** Lucho prepara la interfaz en su rama de frontend y la integra él mismo. Vicho revisa los PR de 04_frontend/ y Lucho los de api/ y notify/. Los tipos TypeScript (CORE-04) se derivan del JSON Schema que publica Vicho en CORE-03.
