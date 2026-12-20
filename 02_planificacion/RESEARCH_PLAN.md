# Plan de investigación y validación (Javi)

Objetivo: que cada afirmación del pitch tenga fuente o entrevista, y que los datos de la demo sean realistas. Javi trabaja en paralelo desde H0 y sus entregables desbloquean tareas técnicas (ver `TEAM_RESPONSIBILITIES.md`).

Regla de oro: **diferenciar dato verificado, estimación e hipótesis**. No inventar cifras de mercado. No presentar pérdidas del sector como ahorro del producto. No atribuir todos los sobrecostos a cambios de diseño.

## 1. Validación del problema

- **Usuario:** jefe de oficina técnica; **operativo:** profesional de estudio de propuestas; **comprador:** gerencia técnica o de desarrollo (H1).
- **Métricas a levantar en entrevistas:** días por evaluación de viabilidad (H2), cambios del mandante por proyecto y horas por reevaluación (H4), horas por revisión normativa (H5), dónde viven los históricos (H3), herramientas que no reemplazarían (H7), confianza con evidencia visible (H8), rango de precio aceptable (H6), ranking de dolores (H9).
- **Meta:** 3–5 entrevistas de 15 minutos antes de H14 (RES-05), síntesis en H16 (RES-06). Registrar en el centro de operaciones (*Investigación → Entrevistas*) sin datos personales: fecha, cargo y tipo de empresa.
- **Casos reales:** pedir a cada entrevistado un caso de cambio que se detectó tarde (sin nombres de proyecto si no autorizan).
- **Consentimiento:** preguntar si se puede citar por cargo; nunca publicar nombres sin permiso.

## 2. Investigación competitiva

Javi compara primero Join con el mismo expediente y contrasta Procore AI, TrunkChange, TestFit, CABES, CABIDAS y 2IT. Verificar por separado costos, norma citada y respuesta al cierre. La diferencia sobre el flujo completo queda como hipótesis.

## 3. Mercado y negocio (P1)

- **TAM/SAM/SOM con método explícito (RES-09):** partir de datos verificados (SII 2025: 4.077 constructoras grandes y medianas; CChC MACh: inversión 2027 +5,8%). Todo lo demás se presenta como estimación con supuestos visibles (p. ej., oficinas técnicas por empresa, adopción). Las cifras de Grand View Research para LatAm son estimaciones de terceros.
- **Precio (RES-10):** comparables públicos verificados — UpCodes USD 39–68/usuario/mes, Togal.AI USD 299/usuario/mes, OneEstimate USD 3.896–7.200/año; Procore sin precio público. Hipótesis de suscripción por oficina técnica a validar (H6).
- **ROI para el cliente:** horas por evaluación × costo hora × evaluaciones al año, con valores de entrevistas; mostrar como hipótesis hasta tener piloto.
- **GTM:** piloto con una constructora mediana y cinco cambios cerrados de dos tipologías; canal CChC; complemento de Excel/Presto/ERP.
- **Barreras de adopción:** confianza en la IA (H8), datos históricos desordenados (H3), seguridad de datos, integración con herramientas existentes.

## 4. Normativa y fuentes públicas

**Providencia EA5** es el supuesto del predio ficticio. RES-01 guarda la ordenanza municipal de referencia, art. 4.3.11, cuadro 16, p. 49. Ocupación, constructibilidad y distanciamientos de B quedan pendientes. Para un predio real, contrastar plano oficial, condiciones vigentes y CIP.

## 5. Evidencia

Estados: **verificado**, **parcialmente verificado**, **no encontrado**. Solo se usan en el pitch las dos primeras, con la redacción segura. Excluir E6 (Comisaría de Antofagasta, sin respaldo verificable) y E9 (GPR, descripción institucional sin medición independiente) del pitch.

## 6. Piloto con una constructora

El [PDF de contexto, pp. 18 y 22](../01_contexto/Contexto_completo_Hack_CChC_2026.pdf) propone cinco cambios cerrados de dos tipologías. Entregar el expediente disponible en la fecha de cada decisión y reservar el desenlace. Alternar casos con y sin asistencia. Registrar minutos totales, correcciones, alertas confirmadas y omitidas, error absoluto de costo para el mismo alcance y fecha, y proporción de hallazgos con versión, localizador y responsable.

Usar [Papudo, respuestas B4, D2, D3 y E1](https://app.bomberos.cl/saweb/src/upload/2016/12/7.%20Respuesta%20a%20Consultas.pdf#page=1) como ejercicio adicional. Un presupuestador confirma si cada obligación se excluyó, tiene cobertura o sigue sin respaldo.

## 7. Entregables

| Tarea | Entregable | Desbloquea |
|---|---|---|
| RES-04 | Guion de entrevistas y contactos | RES-05 |
| RES-03 | Rangos para el dataset | DATA-04, COST-01 |
| RES-01 | Referencia EA5 con cita y condiciones pendientes | NORM-01, DATA-05 |
| DATA-05 | Proyecto demo con fallas plantadas | ingesta, agentes |
| NORM-01 | Reglas de zona + OGUC con cita | Agente Normativo |
| RES-07 | Evidencia revisada | Pitch |
| RES-11 | Personas | Pitch, UI |
| RES-05 / RES-06 | Entrevistas y síntesis | Pitch, H1–H9 |
| RES-08 | Diapositiva de competencia | Pitch |
| RES-09 / RES-10 (P1) | Mercado y modelo de negocio | Pitch |
| RES-02 (P1) | Grafo de dependencias validado | AGT-04 |

## Hipótesis, guion, evidencia y fuentes (generado desde `data/research.json`, `data/evidence.json` y `data/sources.json`)

<!-- AUTOGEN:hypotheses:start -->
<!-- Sección generada por scripts/build.mjs. No editar a mano. -->

| Id | Hipótesis | Métrica | Método | Éxito | Estado | Evidencia |
|---|---|---|---|---|---|---|
| H1 | La oficina técnica es el usuario y su gerencia el comprador. | Quién decide la compra de software técnico en ≥3 entrevistas | Entrevistas | ≥2 de 3 lo confirman | en_validacion | Mentoría inicial apunta a la oficina técnica. |
| H2 | Evaluar la viabilidad y el costo de una oportunidad toma semanas, principalmente por cotizaciones. | Días por evaluación | Entrevistas | Mediana ≥ 2 semanas | en_validacion | Mentor: la cotización puede tomar cerca de un mes. |
| H3 | Las constructoras tienen históricos (presupuestos, partidas, plazos) reutilizables, aunque desordenados. | Formato y ubicación de históricos | Entrevistas | ≥2 de 3 tienen presupuestos históricos en Excel/Presto | en_validacion | Mentor: el Excel del proyecto vive en la constructora; constructoras grandes tienen mucha información. |
| H4 | Los cambios del mandante durante el desarrollo son frecuentes y caros de reevaluar. | Cambios por proyecto y horas por reevaluación | Entrevistas + evidencia CNP/RFI | Cambios relevantes en la mayoría de los proyectos | en_validacion | CNP 2020: 71% de proyectos de obra pública modificados tuvo cambios de diseño (E1). |
| H5 | La revisión normativa por comuna es un dolor relevante en la etapa de viabilidad. | Horas por revisión normativa y rechazos por normativa | Entrevistas | ≥2 de 3 lo mencionan sin preguntar | en_validacion | Mentor: cada comuna tiene sus restricciones; permisos 225 días reales vs 90 esperables (prensa, competitors.json). |
| H6 | Existe disposición a pagar una suscripción por oficina técnica o por proyecto evaluado. | Rango de precio aceptable | Entrevistas + comparables públicos | Rango compatible con USD 300–1.000/mes por oficina | sin_validar | Comparables: UpCodes USD 39–68/usuario/mes; Togal USD 299/usuario/mes; OneEstimate USD 3.896–7.200/año. |
| H7 | Prefieren un complemento a sus herramientas (Excel, Presto, ERP) antes que una plataforma nueva que lo reemplace todo. | Reacción a 'plataforma' vs 'complemento' | Entrevistas | Mayoría prefiere complemento | en_validacion | Mentor: integrarse a lo que ya usan. |
| H8 | Aceptan recomendaciones de IA si muestran evidencia y dejan la decisión al profesional. | Confianza declarada con y sin evidencia | Entrevistas mostrando la demo | ≥2 de 3 confiarían con evidencia visible | sin_validar |  |
| H9 | Las externalidades (obras cercanas, cambios normativos) importan, pero son secundarias frente a viabilidad y costo. | Ranking de dolores | Entrevistas | Externalidades fuera del top 2 | en_validacion | Mentor: relevantes pero de prioridad secundaria. |

### Guion de entrevista (15 min)

**Contexto (2 min)**

1. ¿Cuál es tu rol y en qué tipo de empresa trabajas (constructora, inmobiliaria, oficina de proyectos)?
2. ¿Cuántas personas hay en la oficina técnica y cuántos proyectos evalúan al año?

**Proceso actual (4 min)**

1. Cuéntame la última vez que evaluaron la viabilidad de un proyecto nuevo: ¿qué pasos siguieron y cuánto tardaron?
2. ¿Dónde vive la información (Excel, Presto, ERP, Drive, correo)?
3. ¿En qué parte se pierde más tiempo?

**Cambios y efecto dominó (3 min)**

1. ¿Con qué frecuencia el mandante pide cambios después de la primera evaluación?
2. Cuando cambia algo (pisos, superficie, materialidad), ¿cómo saben qué más se afecta? ¿Cuánto tardan en reevaluar costo y plazo?
3. ¿Recuerdas un caso en que un cambio generó un problema detectado tarde? ¿Qué costó?

**Información faltante y normativa (3 min)**

1. ¿Qué antecedentes faltan con más frecuencia al empezar a evaluar?
2. ¿Cómo revisan la normativa de la comuna (PRC, CIP)? ¿Quién lo hace y cuánto toma?

**Históricos y herramientas (2 min)**

1. ¿Usan proyectos anteriores para estimar? ¿Cómo los encuentran?
2. ¿Qué software usan hoy y qué no reemplazarían?

**Valor y cierre (1 min)**

1. Si esto te ahorrara tiempo en cada evaluación, ¿quién decidiría comprarlo y cuánto sería razonable pagar?
2. ¿Puedo citarte (sin nombre o con cargo) en nuestra presentación? ¿A quién más debería entrevistar?

### Evidencia verificada

| Id | Estado | Redacción segura | Fuente | Ubicación | URL |
|---|---|---|---|---|---|
| E1 | verificado | Según la Comisión Nacional de Productividad (2020), en obra pública tradicional el 71% de los proyectos que se modificaron tuvo al menos un cambio de diseño. | Productividad en el Sector de la Construcción (informe final, noviembre 2020), Comisión Nacional de Productividad (hoy Comisión Nacional de Evaluación y Productividad, CNEP), 2020 | Cap. 4, pág. 171 (texto previo al Hallazgo 4.5, nota 302); Cap. 5, Tabla 5.3, pág. 221; también págs. 440 y 444. El sitio original comisiondeproductividad.cl ya no está en línea: copia en Internet Archive. | https://web.archive.org/web/2021/https://www.comisiondeproductividad.cl/wp-content/uploads/2020/11/Comisi%C3%B3n-Nacional-de-Productividad-Informe-Productividad-en-la-Construccion.pdf |
| E2 | verificado | La Comisión Nacional de Productividad estima que cerca del 35% de las modificaciones de contrato que tramita el MOP cada año se originan en una preinversión o un diseño deficientes. | Productividad en el Sector de la Construcción (informe final, noviembre 2020), Comisión Nacional de Productividad (hoy Comisión Nacional de Evaluación y Productividad, CNEP), 2020 | Cap. 4, pág. 171 (Hallazgo 4.5, notas 303-304); Resumen ejecutivo pág. 29; versión inglesa del resumen ejecutivo pág. 6 (https://cnep.cl/cnep/english/completed-studies/productivity-in-the-construction-sector-november-2020/Productivity-in-the-Construction-Sector.pdf). | https://web.archive.org/web/2021/https://www.comisiondeproductividad.cl/wp-content/uploads/2020/11/Comisi%C3%B3n-Nacional-de-Productividad-Informe-Productividad-en-la-Construccion.pdf |
| E3 | verificado | En inversión pública chilena, los proyectos con atrasos atribuibles a un diseño deficiente muestran sobrecostos de entre 4% y 22% sobre su costo original (CNP, 2020). | Productividad en el Sector de la Construcción (informe final, noviembre 2020), Comisión Nacional de Productividad (hoy Comisión Nacional de Evaluación y Productividad, CNEP), 2020 | Cap. 4, pág. 170 (Hallazgo 4.3, notas 297-298). | https://web.archive.org/web/2021/https://www.comisiondeproductividad.cl/wp-content/uploads/2020/11/Comisi%C3%B3n-Nacional-de-Productividad-Informe-Productividad-en-la-Construccion.pdf |
| E4 | verificado | Un estudio de 17 edificios en altura en Chile registró 2.690 consultas formales (RFI): 158 por proyecto en promedio (Morales et al., Buildings, 2022). | Potential Application of BIM in RFI in Building Projects (Morales, Herrera, Muñoz-La Rivera, Atencio, Nuñez), MDPI – Buildings 12(2):145, doi:10.3390/buildings12020145, 2022 | Secciones 2.2 (Tabla 1) y 4.3 (Figura 6). | https://www.mdpi.com/2075-5309/12/2/145 |
| E5 | verificado | De esas consultas, 1.098 se originaron en información insuficiente y 506 en información en conflicto entre documentos del proyecto. | Potential Application of BIM in RFI in Building Projects, MDPI – Buildings 12(2):145, 2022 | Sección 4.3, Figura 8. | https://www.mdpi.com/2075-5309/12/2/145 |
| E6 | no_encontrado | No usar en el pitch. Reemplazar por el caso Puerto Natales (E8) o Corredor Independencia (E7), que sí tienen fuente. |  |  |  |
| E7 | verificado | La Contraloría identifica como dificultad recurrente licitar obras con proyectos incompletos o sin el detalle necesario; en el Corredor Independencia, por ejemplo, se contrató sin la ingeniería de detalle de aguas lluvias, que tardó más de dos años. | Estudio sobre observaciones y recomendaciones en la ejecución de contratos de obra pública, Contraloría General de la República, División de Infraestructura y Regulación, 2016 | Págs. impresas 10-11 (resultados), 16-17 (categorías: 'Falencias en proceso de diseño' 85 observaciones) y 62 ('Proyectos incompletos en la etapa de licitación'). Casos: https://interferencia.cl/articulos/obras-en-av-independencia-contraloria-ordena-serviu-reintegrar-201-millones-y-abre ; https://www.emol.com/noticias/Nacional/2025/08/05/1174132/contraloria-pagos-improcedentes-mop-concesionaria.html | https://www.ceacgr.cl/CEA/pdf/publicaciones/Estudio-OOPP-CGR.pdf |
| E8 | parcialmente_verificado | No atribuir a Contraloría 'problemas de coordinación' en Independencia. Usar: 'En Puerto Natales, Contraloría constató que Vialidad pavimentaba mientras Obras Hidráulicas excavaba en los mismos caminos: el contrato vial quedó paralizado al menos 215 días por falta de coordinación'. | Serviu pagó $2.500 millones por atrasos en el corredor de Independencia (BioBioChile) / Productividad en el Sector de la Construcción (CNP), BioBioChile; Interferencia; Comisión Nacional de Productividad; Diario Financiero, 2019 / 2020 / 2026 | CNP 2020: Tabla 6.4 (pág. 263) y págs. 266-267, notas 561-562 (https://web.archive.org/web/2021/https://www.comisiondeproductividad.cl/wp-content/uploads/2020/11/Comisi%C3%B3n-Nacional-de-Productividad-Informe-Productividad-en-la-Construccion.pdf). Interferencia: https://interferencia.cl/articulos/obras-en-av-independencia-contraloria-ordena-serviu-reintegrar-201-millones-y-abre . Puerto Natales: https://www.df.cl/regiones/magallanes/empresas/choque-de-obras-por-10-500-millones-contraloria-ordena-sumario-al-mop . No se obtuvo el PDF original de los informes CGR (solo prensa). | https://www.biobiochile.cl/noticias/nacional/region-metropolitana/2019/01/11/serviu-pago-5-millones-de-dolares-por-los-atrasos-en-el-corredor-de-independencia.shtml |
| E9 | parcialmente_verificado | Excluir del pitch. Referencia descriptiva de una empresa, sin resultados independientes. | Nuestra metodología: Gestión cambio manteniendo el control de la obra, Constructora GPR, 2026 | Artículo institucional del 19 de marzo de 2026 | https://www.gpr.cl/constructora/nuestra-metodologia-gestion-cambio-manteniendo-el-control-de-la-obra/ |

### Fuentes públicas chilenas

| Fuente | Institución | Acceso | Auth | Hackathon | Prioridad | Restricciones | URL |
|---|---|---|---|---|---|---|---|
| Geoportal IDE MINVU – geoservicios de Planes Reguladores (PRC, PRMS, límites urbanos, patrimonio) | Ministerio de Vivienda y Urbanismo (MINVU) | api | ninguna | sí | P0 | Los atributos solo traen zona y usos de suelo: NO traen altura, constructibilidad, ocupación ni densidad (hay que cargarlas desde la ordenanza local). El campo de decreto muestra D. 129 de 1989 aunque la capa ya incluye zonas de la MPRC-18 (Z-1D): no sirve para determinar vigencia. El portal declara estar 'en actualización'. | https://geoide.minvu.cl/server/rest/services/IPT/PRC_RM_Norte/FeatureServer/17/query |
| Planes Reguladores Comunales – ordenanzas locales y planos publicados por cada municipio | Municipalidades (Asesoría Urbana / DOM) | descarga | ninguna | sí | P0 | Formato y calidad heterogéneos entre comunas; textos refundidos municipales no reemplazan al decreto oficial publicado en el Diario Oficial; hay que revisar modificaciones, planes seccionales y fallos posteriores. La vigencia exacta para un predio se acredita con el CIP. | https://providencia.cl/provi/municipalidad/servicios/plan-regulador-comunal/plan-regulador-comunal-providencia |
| Ley Chile – servicio XML de normas (OGUC DS 47/1992 y LGUC DFL 458/1975) | Biblioteca del Congreso Nacional (BCN) | api | ninguna | sí | P0 | El XML de la OGUC pesa ~5 MB; algunas tablas vienen como imagen (p. ej., ángulos de rasante del art. 2.6.3), no como texto. Cachear localmente y citar la fuente; no golpear el servicio en cada consulta. | https://www.leychile.cl/Consulta/obtxml?opt=7&idNorma=8201 |
| MOP – Visor de Obras y servicio ArcGIS VISOR_OBRA_MOP | Ministerio de Obras Públicas (DGOP) | api | ninguna | sí | P1 | Solo contratos MOP: no incluye obras SERVIU, municipales ni Metro (consulta por comuna Ñuñoa devolvió 0 contratos). Es el backend del visor, no una API documentada: puede cambiar sin aviso. Contiene nombres de inspectores fiscales: no exhibirlos en la demo. | https://rest-sit.mop.gob.cl/arcgis/rest/services/DGOP/VISOR_OBRA_MOP/MapServer/0/query |
| API Mercado Público | Dirección ChileCompra (Ministerio de Hacienda) | api | registro/ticket gratuito | parcial | P2 | El ticket se pide con ClaveÚnica y un formulario con nombre, RUT y email (1 ticket por persona); sin ticket responde 'Ticket no válido' (probado). Límite 10.000 consultas/día; se debe citar a ChileCompra; el servicio puede modificarse o suspenderse. MOP y MINVU no están obligados a emitir por Mercado Público las órdenes de compra de contratos de obra pública: cobertura parcial de obras. | https://api.mercadopublico.cl/servicios/v1/publico/licitaciones.json |
| ChileCompra – Datos Abiertos (descarga masiva) | Dirección ChileCompra | descarga | ninguna | sí | P3 | Datos agregados de compras; misma limitación de cobertura de obra pública MOP/MINVU. Términos y condiciones de ChileCompra. | https://datos-abiertos.chilecompra.cl/ |
| Contraloría General de la República – dictámenes e informes de auditoría | Contraloría General de la República (CGR) | web | ninguna | parcial | P2 | No se verificó API oficial; informes en PDF heterogéneos. Útil como evidencia y 'lecciones aprendidas', no como fuente en tiempo real. | https://www.contraloria.cl/web/cgr/ |
| Direcciones de Obras Municipales – permisos, CIP y DOM en Línea | Municipalidades / MINVU (plataforma DOM en Línea) | web | ClaveÚnica | parcial | P1 | Sin API; formatos y periodicidad heterogéneos. El CIP se emite a petición (máx. 7 días, 15 sin catastro), no se consulta masivamente. Trámites requieren ClaveÚnica (no usar cuentas personales para la demo). Portal Transparencia rechazó acceso automatizado (HTTP 403). | https://domenlinea.minvu.cl/ |
| IDE Chile – Geoportal y catálogo nacional de información geoespacial | Infraestructura de Datos Geoespaciales de Chile (IDE Chile) | web | ninguna | parcial | P2 | Calidad y vigencia dispar por capa; hay que elegir y probar capa por capa. No se probó un endpoint WMS/WFS concreto. | https://www.ide.cl/ |
| SEA – e-SEIA (proyectos en evaluación ambiental) | Servicio de Evaluación Ambiental (SEA) | scraping | ninguna | parcial | P2 | No se verificó API ni descarga masiva oficial; la página de búsqueda carga con JavaScript ofuscado (dificulta scraping). Expedientes voluminosos. Respetar carga del servidor. | https://www.sea.gob.cl/ |
| MINVU – Circulares DDU (División de Desarrollo Urbano) | MINVU | descarga | ninguna | sí | P1 | Varias circulares modifican o derogan otras: revisar el índice antes de citar. Algunos PDF pueden ser escaneados. | https://www.minvu.gob.cl/elementos-tecnicos/circulares-division-de-desarrollo-urbano-ddu/circulares-generales-por-numero/ |
| MINVU Centro de Estudios de Ciudad y Territorio (observatoriourbano.minvu.cl redirige aquí) – estadísticas | MINVU | descarga | ninguna | sí | P3 | Agregado por comuna, no por proyecto. Uso autorizado citando la fuente. | https://observatoriourbano.minvu.cl/ |
| INE – Estadísticas de permisos de edificación | Instituto Nacional de Estadísticas (INE) | web | ninguna | parcial | P3 | No se confirmó API ni formato de descarga. Desde dic-2020 se eliminó el número de permiso de bases y plataformas geográficas: no se puede enlazar a un expediente. | https://www.ine.gob.cl/estadisticas/economia/edificacion-y-construccion/permisos-de-edificacion |
| CChC – Indicadores de la construcción | Cámara Chilena de la Construcción (CChC) | web | ninguna | parcial | P3 | Sin descarga ni API verificada. No se confirmó en fuente oficial la serie vigente del Índice de Costo de Edificación (una fuente secundaria menciona 'ICE Altura' desde 2011). Preguntar a mentores CChC por acceso a datos. | https://cchc.cl/indicadores |
| datos.gob.cl – Portal de datos abiertos del Estado (CKAN) | Gobierno de Chile | api | ninguna | sí | P2 | Calidad y actualización dispares; algunos datasets están restringidos (package_show 'situacion-contratos' → error de autorización). | https://datos.gob.cl/api/3/action/package_search |

### Comuna demo: Providencia, EA5 (supuesto del predio ficticio)

Ordenanza Local Refundida PRCP 2007, mayo de 2025. Referencia de simulación.

| Parámetro | Valor | Unidad | Referencia | Verificado |
|---|---|---|---|---|
| Máximo base de pisos | 5 | pisos | Art. 4.3.11, cuadro 16, p. 49 | sí |
| Máximo base de altura | 16 | m | Art. 4.3.11, cuadro 16, p. 49 | sí |

Verificado en la ordenanza municipal enlazada. La aplicabilidad a un predio real requiere plano oficial, normativa vigente y CIP de la DOM. Ocupación, distanciamientos, constructibilidad y estructura de B quedan en revisión.

Documento: https://www.providencia.cl/provi/site/docs/20260105/20260105103237/ordenanza_refundida.pdf#page=49

### Artículos OGUC

| Artículo | Tema | Resumen | URL |
|---|---|---|---|
| 1.1.2 | Definiciones (constructibilidad, ocupación de suelo, densidad) | Define coeficiente de constructibilidad (número que multiplicado por la superficie del predio fija los m² máximos construibles), coeficiente de ocupación de suelo, densidad y densidad bruta. | https://www.bcn.cl/leychile/navegar?idNorma=8201 |
| 1.4.4 | Certificado de Informaciones Previas (CIP) | La DOM emite en máx. 7 días (15 sin información catastral) el CIP con las normas urbanísticas del IPT aplicables al predio: usos, agrupamiento, constructibilidad, ocupación, alturas, adosamientos, distanciamientos, antejardines, rasantes, entre otras. | https://www.bcn.cl/leychile/navegar?idNorma=8201 |
| 2.4.1 | Estacionamientos | Todo edificio debe proyectarse con la dotación mínima de estacionamientos que fije el Instrumento de Planificación Territorial, con excepciones (monumentos nacionales, zonas típicas, conservación histórica, etc.). | https://www.bcn.cl/leychile/navegar?idNorma=8201 |
| 2.6.1 | Sistemas de agrupamiento | El agrupamiento (aislado, pareado o continuo) se determina en los Planes Reguladores Comunales o Seccionales. | https://www.bcn.cl/leychile/navegar?idNorma=8201 |
| 2.6.2 | Adosamiento | Regula la edificación contigua a deslindes; la longitud del adosamiento no puede exceder el 40% del deslinde común, entre otras condiciones. | https://www.bcn.cl/leychile/navegar?idNorma=8201 |
| 2.6.3 | Distanciamientos y rasantes | Las edificaciones aisladas deben cumplir distanciamientos a deslindes y no sobrepasar las rasantes, cuyo ángulo máximo se fija en una tabla (en el XML de BCN viene como imagen). | https://www.bcn.cl/leychile/navegar?idNorma=8201 |
| 2.6.11 | Alternativa a rasantes (volumen teórico / sombras) | Permite sobrepasar rasantes si la sombra proyectada sobre vecinos no supera la del volumen teórico edificable, acreditado con plano comparativo. | https://www.bcn.cl/leychile/navegar?idNorma=8201 |
| 5.1.6 | Permiso de edificación de obra nueva | Lista los documentos que deben presentarse al Director de Obras Municipales para obtener el permiso de edificación de obra nueva. | https://www.bcn.cl/leychile/navegar?idNorma=8201 |


<!-- AUTOGEN:hypotheses:end -->
