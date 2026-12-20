# Análisis competitivo

Investigación del 2026-12-18 con fuentes públicas (sitios oficiales, documentación y prensa). Detalle en `02_planificacion/data/competitors.json`. `?` = no se encontró información pública; no se asume.

## Lectura rápida

**Primera comparación: [Join](https://join.build/platform/preconstruction-intelligence/).** Introducir el mismo expediente para medir reconstrucción de evidencia, comparación de opciones y reevaluación ante el cierre vial. El PDF también incluye one.network como referencia británica para coordinación vial.

- **El problema está validado afuera.** Trunk Tools (TrunkChange) ya traza las especialidades afectadas por un cambio y redacta la orden de cambio; Archistar prechequea normativa para permisos en Australia. Son referentes, no competidores directos en Chile.
- **Plataformas grandes avanzan con IA genérica.** Procore AI, Autodesk Forma Assistant y Bluebeam + Firmus AI agregan asistentes y agentes sobre sus propios datos; ninguno publica evaluación normativa comunal chilena.
- **En Chile y LatAm:** REVI (CChC + CENIA) trabaja el lado del permiso municipal y es gratuito: **aliado**, no rival. iConstruye y PlanOK cubren compras y gestión; OneEstimate cubre presupuestos con IA.
- **Nuestro espacio:** etapa de estudio de propuesta y viabilidad, **memoria histórica propia de la constructora + efecto dominó explicable + normativa de la comuna con cita**, como complemento de Excel, Presto y ERP.

## Posicionamiento

```mermaid
quadrantChart
  title Etapa y profundidad local
  x-axis Obra en ejecución --> Diseño y propuesta
  y-axis Genérico --> Normativa y datos locales
  quadrant-1 Nuestro foco
  quadrant-2 Permisos locales
  quadrant-3 Gestión de obra global
  quadrant-4 Diseño global
  Trunk Tools: [0.3, 0.2]
  Procore AI: [0.2, 0.25]
  Autodesk Forma: [0.55, 0.3]
  Archistar: [0.75, 0.6]
  REVI: [0.65, 0.85]
  OneEstimate: [0.7, 0.45]
  GroundZero: [0.85, 0.85]
```

Posiciones cualitativas del equipo para la conversación, no mediciones.

## Diferenciación defendible

1. **Historia propia:** el Match compara con proyectos de la misma constructora; comprobar cuánto recupera cada herramienta con el mismo expediente autorizado.
2. **Cadena causal explicable:** el efecto dominó sale de un grafo de dependencias revisable, no de una respuesta opaca.
3. **Normativa comunal chilena con cita y "no verificable"** cuando falta un dato.
4. **Complemento, no reemplazo:** entra Excel/PDF y sale informe y RFI.
5. **Riesgo:** un incumbente puede agregar normativa chilena. Respuesta: velocidad, foco en oficina técnica y datos históricos propios de cada cliente.

## Matriz, detalle y mercado (generado desde `data/competitors.json`)

<!-- AUTOGEN:matrix:start -->
<!-- Sección generada por scripts/build.mjs. No editar a mano. -->

| Producto | País | Amenaza | Match histórico | Impacto de cambios | Inconsistencias | Normativa | Costos | Monitoreo | Externalidades | Chile | Precio |
|---|---|---|---|---|---|---|---|---|---|---|---|
| Join (referente) | EE.UU. | alta | parcial | parcial | desconocido | desconocido | sí | desconocido | desconocido | desconocido | No usado como referencia de precio |
| Trunk Tools (referente) | EE.UU. | alta | desconocido | sí | sí | no | parcial | parcial | no | desconocido | no público (página de precios con demo) |
| Archistar (AI PreCheck + plataforma de factibilidad) (referente) | Australia | media | desconocido | parcial | parcial | sí | parcial | desconocido | parcial | no | no público (registro gratuito para empezar; planes en página aparte) |
| Procore AI (agentes, Agent Builder) | EE.UU. | alta | desconocido | parcial | parcial | no | desconocido | desconocido | no | desconocido | no público: precio según volumen anual de construcción (ACV) y productos; usuarios ilimitados |
| Autodesk Forma (ex Autodesk Construction Cloud) + Autodesk Assistant | EE.UU. | alta | desconocido | desconocido | parcial | no | parcial | parcial | no | desconocido | no verificado (precio se carga dinámicamente en la tienda Autodesk; no se capturó) |
| Bluebeam + Firmus AI (Nemetschek) | EE.UU. (grupo Nemetschek, Alemania) | media | desconocido | parcial | sí | no | desconocido | no | no | desconocido | no público |
| Document Crunch (Trimble) | EE.UU. | baja | desconocido | desconocido | parcial | no | no | parcial | no | no | no público |
| CivCheck (Clariti) | Canadá / EE.UU. | baja | no | no | parcial | sí | no | no | no | desconocido | no público (demo y calculadora ROI) |
| UpCodes | EE.UU. | baja | no | no | no | sí | no | parcial | no | desconocido | Essentials USD 39/usuario/mes (anual) o 45 (mensual); Professional USD 59 (anual) o 68 (mensual); Enterprise a cotizar (incluye AI Plan Review) |
| nPlan | Reino Unido | baja | parcial | parcial | no | no | parcial | parcial | desconocido | desconocido | no público (agendar llamada) |
| ALICE Technologies | EE.UU. | baja | desconocido | parcial | no | no | desconocido | desconocido | no | desconocido | no público |
| TestFit | EE.UU. | baja | desconocido | parcial | no | parcial | parcial | no | parcial | desconocido | no verificado (página de precios no consultada) |
| Togal.AI | EE.UU. | baja | no | desconocido | desconocido | no | parcial | no | no | desconocido | Growth USD 299/usuario/mes facturado anual; Business (4+ usuarios) a cotizar |
| ConCntric | EE.UU. | baja | parcial | parcial | desconocido | no | parcial | desconocido | no | desconocido | no público (demo) |
| REVI: Permisos con IA (CChC + CENIA) | Chile | media | no | no | sí | sí | no | no | no | sí | gratuito para municipios y usuarios (según prensa) |
| iConstruye | Chile | media | no | no | no | no | parcial | no | desconocido | sí | no público (demo/cotizar) |
| OneEstimate | Latinoamérica (origen no verificado) | media | parcial | desconocido | no | no | sí | no | no | parcial | PRO USD 3.896/año; BUSINESS USD 5.076/año; GLOBAL USD 7.200/año; usuario adicional USD 15/mes; créditos IA extra |
| Foco en Obra | Chile | baja | no | no | no | no | parcial | parcial | no | sí | no público |
| PlanOK | Chile | baja | no | no | no | no | no | no | no | sí | no público |
| CABES (referente) | Chile | media | desconocido | desconocido | desconocido | sí | desconocido | desconocido | desconocido | sí | No usado como referencia de precio |
| CABIDAS (referente) | Chile | media | desconocido | desconocido | desconocido | sí | desconocido | desconocido | desconocido | sí | No usado como referencia de precio |
| 2IT (referente) | Chile | media | desconocido | desconocido | desconocido | parcial | desconocido | desconocido | parcial | sí | No usado como referencia de precio |

### Detalle por competidor

**Join** — Agrupa datos de costos e históricos para comparar estimaciones y decisiones de diseño.

_Nuestra diferencia:_ Comparar ambos flujos con el mismo expediente, incluyendo la norma local y el aviso de acceso.

Fuentes: https://join.build/platform/preconstruction-intelligence/

**Trunk Tools** — Plataforma de agentes de IA sobre documentos de obra: Cortex mapea relaciones entre planos y documentos; TrunkChange detecta eventos de cambio (boletín o respuesta RFI), rastrea especialidades afectadas y redacta la orden de cambio con costo estimado; TrunkCoordinate cruza planos de especialidades contra sí y contra especificaciones.

_Nuestra diferencia:_ Trunk opera en obra con documentos ya emitidos en EE.UU.; nosotros actuamos antes (evaluación y diseño), con normativa chilena por comuna e historial propio de la constructora.

Fuentes: https://www.trunktools.com/ · https://trunktools.com/tools/trunkchange/ · https://trunktools.com/blog/change-events-in-construction/

**Archistar (AI PreCheck + plataforma de factibilidad)** — AI PreCheck revisa completitud del expediente y cumplimiento de planos contra zonificación y código de edificación digitalizados, con citas y evidencia visual; para desarrolladores ofrece búsqueda de sitios, factibilidad/ROI indicativo y diseño generativo 3D comparando rendimiento.

_Nuestra diferencia:_ Archistar valida normativa para permisos en Australia/Norteamérica; nosotros encadenamos normativa chilena con impacto estructural, costo y plazo dentro de la oficina técnica.

Fuentes: https://www.archistar.ai/aiprecheck/ai-plan-review/ · https://archistar.ai/for-developers/

**Procore AI (agentes, Agent Builder)** — Capa de IA de Procore con agentes de búsqueda profunda (respuestas con citas sobre planos, specs, RFIs), revisión de submittals contra specs/contratos, RFI, daily log y revisión de contratos; Agent Builder permite crear agentes propios.

_Nuestra diferencia:_ Procore es la plataforma de gestión de obra; nosotros somos inteligencia previa a la decisión (historial + normativa local + efecto dominó), integrable a Procore en vez de reemplazarlo.

Fuentes: https://www.procore.com/helix · https://www.procore.com/pricing

**Autodesk Forma (ex Autodesk Construction Cloud) + Autodesk Assistant** — Nube de construcción de Autodesk con IA integrada: Autodesk Assistant (preguntas en lenguaje natural, resumir y validar información), evaluación de riesgos de calidad/seguridad, gestión documental que extrae datos de planos e identifica problemas de diseño de alto riesgo, y automatización de preconstrucción.

_Nuestra diferencia:_ Autodesk optimiza datos dentro de su ecosistema; nosotros razonamos sobre dependencias entre especialidades y normativa comunal chilena, aceptando PDF/Excel además de BIM.

Fuentes: https://www.autodesk.com/solutions/aec/construction-ai-software · https://www.autodesk.com/products/forma-build/overview

**Bluebeam + Firmus AI (Nemetschek)** — Firmus revisa juegos de planos PDF 2D en preconstrucción y marca información faltante, brechas de alcance y conflictos entre especialidades (AI-REVIEW), y compara revisiones (AI-MATCH); Bluebeam lo adquirió en sep-2025 para integrarlo a sus flujos de revisión desde 2026.

_Nuestra diferencia:_ Firmus detecta inconsistencias en planos; nosotros además explicamos la consecuencia (normativa, costo, plazo) y la contrastamos con proyectos históricos.

Fuentes: https://press.bluebeam.com/2025/09/bluebeam-acquires-firmus-ai-to-accelerate-intelligence-for-drawing-reviews-and-financial-risk-mitigation/

**Document Crunch (Trimble)** — IA para revisión de contratos y documentos: detecta riesgos contractuales, incumplimientos de especificación y fallas de notificación; genera playbooks y avisos de atraso. Trimble anunció su adquisición el 2-abr-2026; usado en más de 10.000 proyectos.

_Nuestra diferencia:_ Document Crunch cubre riesgo contractual en Norteamérica; nuestro foco es diseño, normativa y efecto dominó técnico-económico.

Fuentes: https://news.trimble.com/2026-04-02-Trimble-to-Acquire-Document-Crunch-to-Add-AI-Powered-Risk-Management-and-Document-Compliance-to-Trimble-Construction-One-Project-Delivery-Ecosystem

**CivCheck (Clariti)** — Revisión guiada de planos con IA para gobiernos locales: chequea completitud y cumplimiento (zonificación, edificación, incendio, accesibilidad, sanitario, estructural) con portal para solicitantes y aprobación humana obligatoria; usado por Denver, Honolulu y otras ciudades.

_Nuestra diferencia:_ CivCheck sirve al municipio (en Chile ese rol lo ocupa REVI); nosotros servimos a la constructora antes de ingresar el permiso.

Fuentes: https://www.claritisoftware.com/products/civcheck-ai-plan-review-software · https://www.route-fifty.com/artificial-intelligence/2026/05/denver-launches-ai-platform-boost-permitting-efficiency-and-housing-development/413733/

**UpCodes** — Buscador de códigos de construcción con Copilot AI (respuestas acotadas a la jurisdicción con citas) y calculadora de código; 'AI Plan Review' marca problemas de cumplimiento en planos cargados (solo plan Enterprise).

_Nuestra diferencia:_ UpCodes es consulta normativa genérica de EE.UU.; nosotros aplicamos OGUC/PRC por comuna al proyecto concreto y propagamos el impacto.

Fuentes: https://up.codes/pricing

**nPlan** — Pronóstico probabilístico de riesgo de plazo entrenado con más de 780.000 cronogramas históricos; productos para proyecto, portafolio, generación de cronogramas desde documentos y un agente (Barry) para informes de aseguramiento.

_Nuestra diferencia:_ nPlan aprende de cronogramas ajenos para megaproyectos; nosotros usamos el historial propio de la constructora y cubrimos diseño, normativa y costo.

Fuentes: https://nplan.io/

**ALICE Technologies** — Optimización de cronogramas con IA que automatiza escenarios 'qué pasa si' a partir de programas Primavera P6 o MS Project; incluye analítica de calidad de cronograma, baselines desde modelos 3D y un agente conversacional.

_Nuestra diferencia:_ ALICE simula escenarios de plazo; nosotros simulamos escenarios de diseño multi-especialidad (normativa, estructura, costo y plazo).

Fuentes: https://www.alicetechnologies.com/

**TestFit** — Factibilidad inmobiliaria con generación de layouts de sitio (edificios y estacionamientos); rendimiento, costos y tabulaciones se actualizan al editar; add-ons de datos de sitio/zonificación y pro forma financiero.

_Nuestra diferencia:_ TestFit recalcula rendimiento en etapa de cabida; nosotros evaluamos el efecto de un cambio en un proyecto ya diseñado (estructura, normativa, presupuesto, plazo).

Fuentes: https://www.testfit.io/

**Togal.AI** — Cubicación (takeoff) automatizada con IA sobre planos arquitectónicos: detecta, mide, compara y etiqueta espacios y elementos; incluye chat y búsqueda de símbolos.

_Nuestra diferencia:_ Togal entrega cantidades; nosotros usamos cantidades como insumo para razonar el impacto de un cambio y compararlo con el historial.

Fuentes: https://www.togal.ai/pricing

**ConCntric** — Plataforma de preconstrucción para contratistas generales que convive con su software de estimación: estructura datos de proyectos pasados, presupuesto y planificación, ingeniería de valor y agente IA 'Amplify'.

_Nuestra diferencia:_ ConCntric explota historial de costos en EE.UU.; nosotros cruzamos historial con normativa local y dependencias técnicas entre especialidades.

Fuentes: https://www.concntric.com/

**REVI: Permisos con IA (CChC + CENIA)** — Iniciativa público-privada con dos asistentes: Norman (revisores DOM) y Clara (solicitantes); checklist documental, chat normativo con referencias y chequeo automático de completitud y consistencia. Base: LGUC, OGUC, ordenanzas PRC (sin planos) y circulares DDU; en v1 procesa solo texto, no planos.

_Nuestra diferencia:_ REVI acelera la revisión del permiso en la DOM; nosotros trabajamos aguas arriba en la constructora (historial, efecto dominó, costo, plazo). Aliado natural: nuestro agente normativo puede preparar expedientes 'listos para REVI'.

Fuentes: https://www.24horas.cl/actualidad/nacional/cchc-y-cenia-lanzan-herramienta-de-ia-para-acelerar-tramitacion-de-permisos · https://www.pauta.cl/economia/2026/08/28/ia-entra-a-las-direcciones-de-obras-herramienta-de-la-cchc-reduce-hasta-50-los-tiempos-de-tramitacion.html

**iConstruye** — Plataforma de abastecimiento para la construcción: marketplace de cotizaciones y órdenes de compra, contratación y subcontratos, bodega, facturación y pagos; opera en Chile, Colombia y México y desarrolla agentes de IA para compras (piloto).

_Nuestra diferencia:_ iConstruye gestiona compras y costos reales; nosotros los usamos como fuente de precios e historial para evaluar decisiones de diseño. Integración, no competencia directa.

Fuentes: https://www.iconstruye.com/ · https://portalinnova.cl/?p=178534

**OneEstimate** — Presupuestos de obra con IA para Latinoamérica: genera análisis de precios unitarios desde especificaciones (base de más de 10.700 APU), cubicación sobre PDF, lectura de facturas, importación IFC y Excel.

_Nuestra diferencia:_ OneEstimate arma presupuestos; nosotros explicamos cómo cambia el presupuesto cuando cambia el diseño y qué otras especialidades y normas se ven afectadas.

Fuentes: https://oneestimate.ai/es

**Foco en Obra** — Plataforma chilena de gestión de obra: control de avance basado en programa, Foco Costos (costos a la fecha, valor ganado, proyección a término) y módulos de prevención con IA.

_Nuestra diferencia:_ Foco en Obra controla la ejecución; nosotros apoyamos decisiones de diseño y evaluación antes y durante la obra.

Fuentes: https://portalinnova.cl/foco-en-obra-presenta-potente-herramienta-digital-para-gestionar-costos-y-presupuestos-de-obra/

**PlanOK** — SaaS chileno para inmobiliarias: preventa con IA para leads, venta, postventa, gestión documental y portal de propietarios; más de 250 clientes en Latinoamérica.

_Nuestra diferencia:_ PlanOK cubre el ciclo comercial y postventa; sus datos de postventa podrían alimentar nuestras lecciones aprendidas.

Fuentes: https://www.planok.com/

**CABES** — Usa CIP y normativa para estimar cabida y volumen, con módulo financiero aparte.

_Nuestra diferencia:_ Comparar la trazabilidad predial y el salto desde cabida hasta impacto en la oferta.

Fuentes: https://www.cabes.cl/engine

**CABIDAS** — Calcula cabida normativa y escenarios preliminares para vivienda colectiva.

_Nuestra diferencia:_ Probar si el análisis permite seguir el cambio desde el Excel hasta una consulta de costos.

Fuentes: https://cabidas.app/es-CL

**2IT** — Combina capas espaciales públicas y propias para analizar PRC, riesgos y mercado.

_Nuestra diferencia:_ Comparar detección territorial y trazabilidad de su impacto en un calendario de entregas.

Fuentes: https://2it.cl/preguntas-frecuentes

### Datos de mercado

| Métrica | Valor | Año | Estado | Fuente | URL |
|---|---|---|---|---|---|
| Crecimiento de la inversión en construcción 2026 (estimación de cierre) | +0,8% real anual | 2026 | verificado | CChC, Informe MACh (actualización nov-2026), vía Portal Innova | https://portalinnova.cl/cchc-estima-que-la-inversion-en-construccion-creceria-08-en-2026-y-proyecta-un-alza-de-58-para-2027/ |
| Proyección de inversión en construcción 2027 | +5,8% real anual (infraestructura +6,0%; vivienda +5,4%) | 2027 | verificado | CChC, Informe MACh (nov-2026), vía Portal Innova | https://portalinnova.cl/cchc-estima-que-la-inversion-en-construccion-creceria-08-en-2026-y-proyecta-un-alza-de-58-para-2027/ |
| Ocupados en construcción | 743 mil (+20 mil en 12 meses) | 2026 (septiembre) | verificado | CChC, Informe MACh (nov-2026), vía Portal Innova | https://portalinnova.cl/cchc-estima-que-la-inversion-en-construccion-creceria-08-en-2026-y-proyecta-un-alza-de-58-para-2027/ |
| Superficie autorizada en permisos de edificación | 8,8 millones m² (−11,7% vs 2024); mínimo de la serie 1992–2025 | 2025 | verificado | INE, citado por CChC (nota BioBio reproducida por CPI) | https://cpichile.org/alarmante-gremio-de-la-construccion-advierte-que-permisos-de-edificacion-tocaron-minimos-historicos/ |
| Viviendas autorizadas y superficie de vivienda | 69.058 viviendas (−19,7%); 6 millones m² de vivienda (−13,4%) | 2025 | verificado | INE, citado por CChC | https://cpichile.org/alarmante-gremio-de-la-construccion-advierte-que-permisos-de-edificacion-tocaron-minimos-historicos/ |
| Permisos de edificación registrados | 7.741 registros (−0,8% vs 2023) | 2024 | verificado | INE, nota de prensa 22-05-2025 | https://www.ine.gob.cl/sala-de-prensa/prensa/general/noticia/2025/05/22/permisos-de-edificaci%C3%B3n-disminuyeron-0-8-en-2024 |
| Superficie autorizada, variación interanual último mes publicado | −7,4% | 2026 (octubre) | verificado | INE, Permisos de edificación | https://www.ine.gob.cl/estadisticas/economia/edificacion-y-construccion/permisos-de-edificacion |
| Empresas del rubro F Construcción | 121.648 empresas | 2025 (año comercial, preliminar) | verificado | SII, Estadísticas de empresas por rubro (PUB_RUBR) | https://www.sii.cl/sobre_el_sii/estadisticas_de_empresas.html |
| Empresas de construcción grandes y medianas (proxy de mercado objetivo) | 1.281 grandes + 2.796 medianas = 4.077 | 2025 (año comercial, preliminar) | verificado | SII, empresas por rubro y tramo de ventas (PUB_TRAM5_RUBR) | https://www.sii.cl/sobre_el_sii/estadisticas_de_empresas.html |
| Ventas anuales y empleo dependiente del rubro construcción | 1.231 millones de UF en ventas; 1.088.283 trabajadores dependientes informados | 2025 (año comercial, preliminar) | verificado | SII, Estadísticas de empresas por rubro (PUB_RUBR) | https://www.sii.cl/sobre_el_sii/estadisticas_de_empresas.html |
| Plazo real del permiso de edificación | 225 días reales vs 90 días esperables; 468 días promedio sumando todos los permisos del proyecto | 2025 (Ranking ProVivienda 2025) | verificado | Colliers, Ranking de Trámites ProVivienda 2025, vía Diario Estrategia | https://www.diarioestrategia.cl/texto-diario/mostrar/5337218/permisologia-proyectos-vivienda-tardan-555-dias-fines-decada-pasada |
| Adopción de REVI (IA para permisos, CChC) | 17 comunas activas; meta 22 a fines de 2026 y 75 a fines de 2027 | 2026 (agosto) | verificado | Pauta, citando a CChC | https://www.pauta.cl/economia/2026/08/28/ia-entra-a-las-direcciones-de-obras-herramienta-de-la-cchc-reduce-hasta-50-los-tiempos-de-tramitacion.html |
| Órdenes de compra procesadas en iConstruye | Más de $2,2 billones CLP | 2025 (a septiembre) | verificado | Comunicado iConstruye vía Portal Innova | https://portalinnova.cl/?p=178534 |
| Mercado LatAm de software de gestión de construcción | USD 759,8 millones (2025) → USD 1.607,8 millones (2033); CAGR 10,1% | 2025 | estimación | Grand View Research (Horizon, resumen público) | https://www.grandviewresearch.com/horizon/outlook/construction-management-software-market/latin-america |
| Mercado LatAm de software de estimación de construcción | USD 74,7 millones (2025) → USD 192,1 millones (2033); CAGR 12,75% | 2025 | estimación | Grand View Research (Horizon, resumen público) | https://www.grandviewresearch.com/horizon/outlook/construction-estimating-software-market/latin-america |
| Mercado global de tecnología para la construcción | USD 7.000 millones (2025) → USD 30.000 millones (2035) | 2025 | estimación | Future Market Insights, citado en comunicado de iConstruye (Portal Innova) | https://portalinnova.cl/?p=178534 |
| Precio de referencia: UpCodes (normativa + Copilot AI) | USD 39–45/usuario/mes (Essentials); USD 59–68/usuario/mes (Professional); Enterprise a cotizar | 2026 | verificado | UpCodes, página de precios | https://up.codes/pricing |
| Precio de referencia: Togal.AI (takeoff con IA) | USD 299/usuario/mes facturado anual (≈ USD 3.588/usuario/año) | 2026 | verificado | Togal.AI, página de precios | https://www.togal.ai/pricing |
| Precio de referencia: OneEstimate (presupuestos con IA, LatAm) | USD 3.896 / 5.076 / 7.200 por año (PRO / BUSINESS / GLOBAL) | 2026 | verificado | OneEstimate, sitio oficial | https://oneestimate.ai/es |
| Modelo de precio de referencia: Procore | Sin precio público; cobro anual por producto según volumen anual de construcción (ACV); usuarios ilimitados | 2026 | verificado | Procore, página de precios | https://www.procore.com/pricing |
| Rango de precio por usuario en SaaS de IA para construcción (comparables) | USD 39–299/usuario/mes | 2026 | estimación | Derivado de UpCodes y Togal.AI (precios verificados) | https://up.codes/pricing |
| Tamaño típico de una oficina técnica | Sin dato publicado |  | hipótesis | No encontrado; avisos laborales solo describen cargos (jefe OT, profesional OT, asistente) | https://www.chiletrabajos.cl/trabajo/jefe-de-oficina-tecnica-santiago-3919996 |
| Tiempo/costo de un estudio de propuestas (presupuesto para licitación) | Sin dato publicado |  | hipótesis | No encontrado en fuentes abiertas chilenas |  |
| Número de empresas socias de la CChC | Sin dato encontrado |  | hipótesis | No encontrado en prensa; revisar memoria anual CChC |  |

### Herramientas que ya usan las oficinas técnicas

| Herramienta | Uso | Integración |
|---|---|---|
| Excel | Cubicaciones, APU, cuadros comparativos de cotizaciones y proyecciones financieras. | Formato puente obligatorio: importar/exportar .xlsx en el MVP. |
| AutoCAD (DWG) y planos PDF | Planos 2D; avisos de oficina técnica piden 'Excel y AutoCAD'. | MVP debe leer PDF; DWG vía conversión (p. ej. APS Model Derivative) en una etapa posterior. |
| Revit / IFC (BIM) | Modelos BIM de arquitectura y especialidades. | Autodesk Model Derivative API traduce más de 70 formatos y extrae jerarquías y propiedades; IFC como formato abierto. |
| Presto | Presupuestos, mediciones y APU; documentado como herramienta de presupuestación en una constructora chilena. | Integra CAD, IFC y Revit; en el caso chileno el presupuesto se exporta a SAP Business One. |
| ONDAC (Notrasnoches Presupuesto de Obras) | Base chilena de precios unitarios y software de presupuestos desde 1978. | Fuente candidata de precios referenciales; intercambia datos vía IFC. |
| SAP Business One / Softland / Microsoft Dynamics | ERP financiero-contable y control presupuestario por compromisos. | Fuente de costos reales históricos; en el MVP usar exportaciones Excel/CSV, no conexión directa. |
| iConstruye | Compras, órdenes de compra, contratos y subcontratos; requerido en avisos de jefe de oficina técnica. | Fuente de precios reales y proveedores; integración a SAP B1 documentada en caso chileno. |
| Microsoft Project | Programación de obra. | Formato XML abierto (MSPDI) con tareas, recursos, asignaciones y calendarios; P6 lo importa/exporta. |
| Oracle Primavera P6 | Programación de proyectos grandes (infraestructura, minería). | Importa/exporta XER, P6 XML, XLS, MPX y MS Project XML. |
| Power BI | Reportes consolidados de costos desde ERP, compras y Excel. | Salida opcional: exponer resultados como tabla/CSV consumible por BI. |
| Oracle Aconex | Entorno común de datos: control documental, correspondencia y flujos de aprobación. | Uso en constructoras chilenas no verificado; página Oracle Chile devolvió 403. Tratar como integración futura. |
| DOM en Línea (MINVU) | Trámites digitales ante Direcciones de Obras con Clave Única: permisos, autorizaciones, certificados. | Sin API pública documentada en la página; generar expedientes compatibles en vez de integrarse. |
| Portal IPT (MINVU) | Información, reportes y visualizaciones de instrumentos de planificación territorial por región y comuna. | Fuente para el agente normativo comunal; disponibilidad de geoservicios/descargas no confirmada. |
| API Mercado Público (ChileCompra) | Licitaciones y órdenes de compra del Estado. | JSON/XML con ticket (Clave Única), 10.000 solicitudes/día; útil para monitorear obras públicas cercanas (externalidades). |
| Ley Chile (BCN) | Texto vigente de leyes y decretos (LGUC, OGUC). | BCN declara servicio web de datos abiertos, sin URL ni formato en la página; para el MVP, descargar normas puntuales. |
| REVI (CChC + CENIA) | Asistentes IA para revisión de permisos en DOM (Norman) y solicitantes (Clara). | Sin API conocida; posicionarnos como complemento aguas arriba y explorar alianza con CChC. |


<!-- AUTOGEN:matrix:end -->
