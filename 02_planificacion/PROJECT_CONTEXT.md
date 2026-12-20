# Contexto del proyecto — GroundZero

> Nombre de trabajo, cambiable. Hackathon CChC, Track 1: *Agentes para el desarrollo del proyecto* — "que el diseño y la definición del proyecto sigan vivos mientras se construye".

El [PDF de Groundbreakers](../01_contexto/Contexto_completo_Hack_CChC_2026.pdf), pp. 8–19 y 23, define el caso central. El [guion](DEMO_SCRIPT.md) aplica los datos de prueba y los [contratos](API_CONTRACTS.md) fijan el intercambio de M0.

## En una frase

Un sistema multiagente que acompaña a la **oficina técnica** de una constructora durante la evaluación de viabilidad y la evolución del diseño: compara cada proyecto con la historia propia de la empresa, evalúa arquitectura, ingeniería, costo, plazo y normativa de la comuna, traduce cada cambio en sus consecuencias (efecto dominó), propone alternativas y sigue vigilando el proyecto.

No es un chatbot, un lector de PDF ni una plataforma documental: es **inteligencia operativa y evaluación continua**.

## Prototipo disponible

La [demo local](../DOCUMENTACION_TECNICA.md#recorrido-de-la-demo-guiada) recorre la ficha, la evaluación, la comparación A–D, la selección pendiente y el impacto vial en el margen. Un agente con Mistral y OpenRouter lee solicitudes y avisos escritos, propone la alternativa y responde al cierre vial usando los agentes de dominio de `03_backend/data/` como herramientas. La conexión de la ingesta con la API forma parte del siguiente tramo de validación. El alcance de producto se describe en [Organización](ORGANIZACION.md).

## Problema

La información de un proyecto está fragmentada entre planos, especificaciones técnicas (EETT), presupuestos, estudios de suelo, cronogramas, cotizaciones, normativa, información municipal y territorial, y proyectos históricos. Cuando cambia una decisión de diseño, las consecuencias en otras especialidades no se ven a tiempo. El conocimiento acumulado en proyectos anteriores no se aprovecha de forma sistemática.

Evidencia chilena verificada (detalle, página y redacción segura en `RESEARCH_PLAN.md` y `02_planificacion/data/evidence.json`):

- CNP 2020: en obra pública tradicional, el 71% de los proyectos modificados tuvo al menos un cambio de diseño; ≈35% de las modificaciones de contrato del MOP se originan en preinversión o diseño deficientes; proyectos con atrasos por diseño deficiente muestran sobrecostos de 4% a 22%.
- Morales et al., *Buildings* 2022: 17 edificios en altura en Chile registraron 2.690 RFI; 1.098 por información insuficiente y 506 por información en conflicto.
- Contraloría (2016): licitar con proyectos incompletos es una falencia recurrente (caso Corredor Independencia, ingeniería de aguas lluvias).

Cuidado: estas cifras describen pérdidas del sector, no ahorros del producto. El ahorro es una hipótesis a validar en piloto (H2, H4).

## Las tres propuestas, integradas

| Propuesta | Qué hace | Lugar en el MVP |
|---|---|---|
| 1. Efecto dominó de las modificaciones | Consecuencias arquitectónicas, estructurales, técnicas, económicas, normativas, temporales y documentales de un cambio | **Núcleo de la demo** (+2 pisos) |
| 2. Información faltante e inconsistencias | Antecedentes faltantes, contradicciones entre documentos, partidas omitidas, solicitudes de información, verificación de correcciones | Dentro de la evaluación inicial (fallas plantadas); RFIs y verificador en P1 |
| 3. Externalidades y otros proyectos | Obras públicas cercanas, cambios normativos, restricciones municipales | Cierre vial simulado y control sin cruce en P0; conectores en P2 |

## Cliente

- **Usuario principal:** jefe de oficina técnica de la constructora.
- **Usuario operativo:** profesional de estudio de propuestas.
- **Comprador:** gerencia técnica o de desarrollo.
- **Mercado de entrada:** constructoras grandes y medianas; SII 2025 (preliminar): 1.281 grandes + 2.796 medianas = 4.077 empresas del rubro F.

El día después de la hackathon, el jefe de oficina técnica carga los antecedentes de una oportunidad, ve sus proyectos similares, la viabilidad normativa de la zona y el impacto de cada cambio que pide el mandante en costo y plazo, y envía solicitudes de información.

## Orientaciones del mentor (Matías Vásquez) y cómo se reflejan

| Orientación (síntesis, no validación comercial) | Decisión |
|---|---|
| Cliente: oficina técnica | Personas P1–P3, D-001 |
| Acelerar la evaluación de viabilidad; cotizaciones toman ~1 mes | Estimación con rangos desde históricos (COST-01); H2 a validar |
| Aprovechar proyectos históricos | Agente Match explicable (MATCH-01/02) |
| Normativa municipal y ubicación específica | Providencia EA5 con cita y supuesto predial (RES-01, NORM-01/02), D-010 |
| Mostrar cómo un cambio afecta costo, normativa y tiempo | Caso +2 pisos, 800 m² y cambio de oferta (demo pasos 3–5) |
| Cotización automática a proveedores es difícil | Fuera del MVP (D-012) |
| Complementar herramientas existentes | Entrada Excel/PDF, salida informe/RFI; sin reemplazar Presto/ERP |
| Investigar competidores nacionales e internacionales | `COMPETITIVE_ANALYSIS.md` (Join como primera comparación) |
| Externalidades: prioridad secundaria | Aviso simulado en P0; conectores y mapa en P2 (EXT-01, FE-10) |

El caso de prueba usa los límites base EA5 citados en el art. 4.3.11, cuadro 16, p. 49 de la Ordenanza Local de Providencia. En un predio real se verifica la zona, normativa aplicable y CIP.

## Lo que pide el track

| Indicación | Respuesta |
|---|---|
| Una etapa concreta del diseño o de la propuesta | Estudio de propuesta y evaluación de viabilidad, incluidos los cambios del mandante durante el desarrollo |
| Quién la usaría al día siguiente | El jefe de oficina técnica y su profesional de estudio de propuestas |
| De dónde saca la información el agente | Documentos del proyecto, proyectos históricos de la constructora y normativa pública (PRC, OGUC vía BCN) con cita |
| Cómo se revisa lo que propone | Evidencia y origen del dato en cada hallazgo, trazas por agente, estado fijado por reglas y validación de un profesional |

## MVP (alcance comprometido = P0)

Experiencia vertical completa sobre un proyecto residencial **sintético** en Providencia, bajo supuesto EA5. El mandante pide 800 m² construidos adicionales, un máximo de 56 días y al menos 15% de margen sobre una venta fija de 21.000 UF.

```mermaid
flowchart LR
  I[Ingesta] --> M[Match explicable] --> O[Orquestación] --> E[Evaluación]
  E --> C[Cambio +2 pisos] --> R[Reevaluación selectiva] --> A[Alternativas]
  A --> H[Revisión humana]
  A --> MON[Monitoreo con aviso vial]
  MON -. evento .-> R
```

| Componente | En la hackathon |
|---|---|
| Ingesta PDF/Excel → ficha | Funcional sobre documentos demo nacidos digitales; ficha de referencia como respaldo |
| Match con 10 comparables sintéticos y un descarte | Funcional, híbrido (atributos + texto), explicable |
| Orquestador + 4 agentes | Funcionales, en paralelo, con trazas |
| Normativa | Control base EA5 con cita; condiciones sin respaldo quedan no verificables |
| Costos y plazos | Presupuesto incremental simulado y margen calculado; rangos cuando hay respaldo |
| Efecto dominó | Grafo de dependencias real (YAML) y propagación determinista |
| Monitoreo | Por eventos, con activación selectiva |
| Externalidades | Aviso vial simulado con tramo, fechas y control negativo |
| BIM, cálculo estructural, cumplimiento exhaustivo, cotización a proveedores | Fuera de alcance |

Datos: históricos, proyecto actual, CIP y obra cercana son **sintéticos y etiquetados**; parámetros de zona y artículos OGUC son **reales** con cita. La interfaz nunca muestra resultados escritos a mano.

## Los 12 diferenciadores

| # | Diferenciador | Cómo lo cumple el diseño |
|---|---|---|
| 1 | Inteligencia histórica | Match explicable contra proyectos propios; desviaciones históricas alimentan rangos |
| 2 | Evaluación multidisciplinaria | 4 agentes de dominio en paralelo; el orquestador detecta contradicciones |
| 3 | Efecto dominó | Grafo de dependencias de diseño → cadena causal visible |
| 4 | Evaluación continua | Monitor por eventos internos, externos y periódicos |
| 5 | Proactividad | Información faltante, partidas omitidas y contradicciones sin que nadie pregunte |
| 6 | Contexto territorial | Zona del PRC con cita; aviso vial simulado y conectores territoriales en P2 |
| 7 | Impacto económico | Cada riesgo técnico → delta en UF (rango) y en días |
| 8 | Trazabilidad | AgentRun con entrada, modelo, evidencia y motivo de activación |
| 9 | Integración | Entra Excel/PDF; sale informe y RFI; complementa Presto/ERP |
| 10 | Escalabilidad | Contrato común de agentes y `watches` declarativos |
| 11 | Validación humana | Estado por reglas, nunca "cumple" sin antecedentes, revisión profesional |
| 12 | Aprendizaje organizacional | Decisiones validadas como conocimiento (P3, en el pitch) |

## Supuestos y restricciones

- Hackathon de fin de semana; **no hay horario oficial cargado**: todo se planifica en horas relativas (H0…) y la capacidad se configura en el centro de operaciones. Supuesto: ~28 h de trabajo por persona en ~38 h de reloj (demo el domingo, según la mentoría).
- 3 desarrolladores (Lucho, Camilo, Vicho) y 1 perfil de negocio (Javi), que trabaja en paralelo desde H0.
- El modo en vivo usa Mistral AI u OpenRouter con su propia clave. El modo local sirve para desarrollar la interfaz y ensayar la demo.
- Sin despliegues externos: la demo corre local (Docker Compose) con laptop de respaldo.
- No se inventan normativa, licencias, APIs ni cifras: lo no verificado se marca.
- El sistema no reemplaza la aprobación de arquitectos, ingenieros ni de la DOM.

## Críticas a las hipótesis iniciales (y qué cambiamos)

1. **"Un agente por especialidad, todo vía LLM"** → los números, la propagación y el estado se calculan en código; el LLM extrae, explica y sintetiza (D-003). Más confiable y testeable.
2. **"Embeddings bastan para el Match"** → con 10 comparables sintéticos, los atributos estructurados explican más que los vectores; full-text + atributos en P0, embeddings en P1.
3. **"Agente temporal independiente"** → capacidad dentro de Costos y Plazos (D-007).
4. **"16 entidades"** → 12 tablas con `findings` polimórficos y `events` unificados (`DATA_MODEL.md`).
5. **"Lucho hace todos los agentes"** → simulando esa división con el mismo backlog, Lucho quedaba con ~30 h de P0 y el plan terminaba en ~H34, sobre la capacidad de 28 h. Los agentes de dominio pasan a Camilo, la API a Vicho y Javi produce la normativa y el proyecto demo: 21–23 h por persona y fin en H27,25 (D-011).
6. **"Ingesta de planos"** → ficha paramétrica + documentos; sin BIM ni CAD en P0 (D-002).
7. **"P1 entra si sobra tiempo"** → el plan muestra que P0 llena la capacidad; P1 es stretch y nunca después del feature freeze.
