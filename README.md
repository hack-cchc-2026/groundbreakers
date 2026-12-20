# GroundZero

**Agentes de IA que revisan un proyecto de construcción mientras se diseña, para detectar discrepancias antes de que se conviertan en retrasos y sobrecostos.**

Equipo Groundbreakers · La Hack 2026 CChC · Track 01, *Agentes para el desarrollo del proyecto*

[App desplegada](https://groundzero-cchc.vercel.app) · [El dolor](#el-dolor) · [La propuesta](#la-propuesta) · [Arquitectura](#arquitectura-técnica) · [Estructura](#estructura-del-repositorio) · [Cómo ejecutarlo](#cómo-ejecutarlo) · [Pruebas](#pruebas-y-evidencia)

> **En 30 segundos.** La oficina técnica sube los documentos del proyecto. GroundZero los une en una ficha versionada donde cada dato conserva su archivo y página, y un equipo de agentes (Normativa, Ingeniería, Costos y plazos, Match y Mercado) busca lo que no calza. Los cálculos los hace código reproducible y los modelos de lenguaje solo leen, explican y redactan. Cada archivo recibe un diagnóstico por correo, cada cambio se reevalúa y la decisión final siempre es de una persona.

---

## El dolor

### 2016 · Hospital Militar de La Reina

El 30 de agosto de 2016, la Corte Suprema condenó al Estado de Chile a pagar **251.824,49 UF**, más de **6.600 millones de pesos**, por los sobrecostos generados durante la construcción del Hospital Militar de La Reina.

¿La razón? Modificaciones tardías en el diseño, inconsistencias entre planos y descoordinación entre especialidades. El proyecto acumuló **781 presupuestos** asociados a modificaciones, y su plazo original creció un **69 %**: **586 días adicionales** de construcción.

### 2026 · Las Condes

El 8 de octubre de 2026, lluvias que estaban pronosticadas desbordaron los cauces naturales de Las Condes y provocaron un aluvión que afectó a miles de personas. Una de las medidas preventivas, las mallas de contención de sus cuencas, arrastraba un retraso en su inicio de operación desde septiembre.

### Hoy · 65.000 viviendas

Diez años después del fallo, cumplir los plazos sigue siendo un desafío. La Cámara Chilena de la Construcción advierte que cerca de **65.000 viviendas** en todo Chile podrían verse afectadas si no se extienden los plazos de los permisos de edificación vigentes, y ha planteado prorrogarlos para incorporarlas a la oferta nacional.

### El patrón

Tenemos que ser más eficientes en la gestión de los proyectos. Gran parte de los retrasos se produce en la etapa de diseño. Muchos proyectos solicitan sus permisos con errores normativos, lo que provoca rechazos, y muchas de las demoras en obra podrían evitarse con una mejor fase de diseño. Los errores normativos, las incompatibilidades entre especialidades y las discrepancias de diseño se detectan cuando corregirlos ya es caro.

### A quién le duele

A la **oficina técnica** de la constructora y al **coordinador del proyecto**. Cuando el mandante pide un cambio de diseño, tienen pocos días para decidir qué alternativa ofrecer, a qué precio y en qué plazo. Para responder, cruzan a mano planos, planillas, presupuestos, cartas Gantt y aclaraciones repartidos en archivos y versiones que rara vez coinciden. En ese cruce, un solo antecedente que falta cambia la decisión:

- Si falta una cota sanitaria, una partida queda sin precio y el costo del cambio sale incompleto.
- Si hay un cierre vial cerca, el acceso de camiones puede quedar bloqueado y una alternativa ya evaluada deja de ser viable.
- Si cambia una norma o la versión de un plano, el cálculo hecho deja de valer.

Cada hallazgo tardío abre otra ronda de revisiones entre especialistas. Si aparece después de comprometer un costo o una fecha, la constructora lo paga en margen, en plazo o en conflictos con el mandante.

**¿Y si pudiéramos detectar estos problemas antes de que se conviertan en retrasos y sobrecostos?**

## Por qué llegamos a esta solución

Partimos de la pregunta del Track 01: ¿cómo hacer que el diseño y la definición del proyecto sigan vivos mientras se construye? Cada decisión de GroundZero responde a una parte del dolor.

| Lo que observamos | Lo que decidimos |
|---|---|
| La información existe, pero está repartida y desalineada entre documentos y versiones. | Antes de opinar, GroundZero une los documentos en una **ficha versionada** donde cada dato conserva su archivo, página y fecha. Si dos documentos no coinciden, avisa en vez de elegir uno en silencio. |
| Revisar un proyecto exige varias miradas a la vez: normativa, ingeniería, costos, plazos y antecedentes de obras parecidas. | Un **agente por especialidad** trabaja sobre la misma versión de la ficha, y una **mesa de agentes** discute las alternativas de cada cambio. |
| Una cifra equivocada en una oferta cuesta caro. | Áreas, costos, plazos, margen y reglas normativas se calculan con **código reproducible**. El modelo de lenguaje lee, explica y redacta, pero no calcula. Una regla sin datos queda como *no verificable*, nunca como *cumple*. |
| El proyecto cambia durante todo el diseño y la construcción. | Cada documento nuevo crea una versión y se **reevalúa lo afectado**. Los avisos externos, como un cierre vial, también disparan una reevaluación. |
| La responsabilidad técnica es de un profesional. | **La decisión es humana.** El agente propone y muestra su evidencia, la oficina técnica aprueba y las versiones anteriores se conservan. |
| El equipo ya trabaja en carpetas compartidas y correo. | GroundZero importa archivos desde **OneDrive o Google Drive** y responde a cada archivo subido con un **correo de diagnóstico**. |

**Qué conseguimos:** menos tiempo en el análisis de congruencia de cada actualización del proyecto, menos rechazos de permisos y menos contingencias en la obra.

## La propuesta

GroundZero es un sistema de agentes de inteligencia artificial que detecta discrepancias y asiste de manera continua durante el desarrollo de un proyecto.

1. En la plataforma web se crea un proyecto con su ubicación y la carpeta de OneDrive o Google Drive donde se desarrolla.
2. Con acceso a esa carpeta, los agentes buscan discrepancias geométricas, normativas, geotécnicas y de coordinación entre especialidades.
3. A partir de ese análisis generan un informe con el nivel de madurez del proyecto, las discrepancias encontradas y las recomendaciones de mejora.
4. El informe llega al coordinador del proyecto por Gmail.
5. En la pestaña de cambios sugeridos, el coordinador implementa o rechaza con un clic cada sugerencia sobre un Word, PDF o Excel.
6. Cada vez que se actualiza un documento, los agentes vuelven a evaluar las áreas afectadas y mantienen un seguimiento continuo del proyecto.

### Qué está construido

| Pieza de la propuesta | Estado | Cómo funciona hoy |
|---|---|---|
| Crear un proyecto desde sus archivos | ✅ Hecho | El asistente pide primero los archivos (PDF o XLSX, locales o de la nube), extrae la ficha base con su origen, la deja validar y después permite agregar obras anteriores como referencia. |
| Importar desde OneDrive y Google Drive | ✅ Hecho en código | Selector de Google Picker y de Microsoft Graph con varios archivos a la vez. En la versión desplegada falta cargar las credenciales OAuth del equipo. |
| Discrepancias normativas | ✅ Hecho | Pisos y altura contra la zona, constructibilidad, ocupación de suelo y subdivisión mínima. Sin superficie de terreno, informa el mínimo que haría falta en vez de declarar cumplimiento. |
| Discrepancias geométricas entre documentos | ✅ Hecho | Al unir archivos, cada campo guarda de dónde salió; si dos documentos traen valores distintos se marca el conflicto. |
| Coordinación entre especialidades | ✅ Hecho | Ingeniería revisa especialidades y documentos, y marca las etapas que un cambio obliga a revisar. |
| Geotecnia | 🟡 Parcial | Ingeniería informa el estado de excavación y los hallazgos sanitarios. Falta un estudio de suelos como fuente. |
| Diagnóstico por correo de cada archivo y caso | ✅ Hecho | Gmail SMTP, también desde la versión desplegada. |
| Informe con nivel de madurez | ⏳ Pendiente | Hoy hay informes y comparaciones en el estudio de alternativas, sin un índice de madurez. |
| Cambios sugeridos con un clic | 🟡 Parcial | La mesa de agentes ya aplica con un clic los cambios sobre la ficha y los revierte si alguien reporta un error. Falta aplicarlos dentro del Word, PDF o Excel original. |
| Reevaluación continua | ✅ Hecho | Cada documento crea una versión. Un presupuesto XLSX vinculado en Google Drive se consulta cada 5 segundos: cada revisión nueva del archivo actualiza el costo y el margen en una versión nueva, y si la lectura falla se conserva la última válida. Los casos y avisos de la bandeja los revisa el agente y se publican en vivo. |

## Recorrido del producto

1. **Crea el proyecto a partir de sus archivos.** GroundZero extrae nombre, comuna, zona, pisos, superficies, plazo y costo, y muestra de qué archivo y página salió cada dato.
2. **Diagnostica cada archivo.** Señala los campos que faltan y los que se contradicen entre documentos, con la hoja o página, la celda o línea y la corrección concreta. Envía ese diagnóstico por correo al equipo.
3. **Revisa con agentes especializados.** Normativa, Ingeniería, Costos y plazos, Match y Mercado trabajan como herramientas de un agente coordinador. Match busca obras terminadas parecidas, trae lo que ocurrió en ellas (por ejemplo, un ajuste sanitario y su costo) y explica qué conviene verificar antes de cotizar.
4. **Compara alternativas.** Para un cambio pedido por el mandante, calcula costo, plazo y margen de cada alternativa y descarta las que la norma no permite. La mesa de agentes discute las opciones y separa los cambios que puede hacer sola de las tareas que necesitan a una persona.
5. **Sigue la obra.** Lee los avisos que llegan a una bandeja, como correos o publicaciones de cierres viales. Si un cierre cruza el programa de entregas, recalcula el margen y compara esperar el desvío con adelantar el acopio.
6. **Genera documentos.** Prepara entregables para municipalidades, licitaciones, mandantes y gestión interna en Word, PDF y Excel.
7. **Deja la decisión a la oficina técnica.** La alternativa propuesta queda pendiente de revisión y la versión aprobada se mantiene hasta que una persona decida.

## Las cinco preguntas del desafío

Las bases piden que cada solución responda estas preguntas (Anexo 1).

| Pregunta | Respuesta |
|---|---|
| **¿Quién es su dueño?** | La oficina técnica de la constructora, y dentro de ella el coordinador del proyecto o el equipo de estudio de propuestas. |
| **¿Cuándo actúa?** | Cuando se sube o actualiza un documento, cuando se registra un caso, cuando llega un aviso externo y cuando el mandante pide un cambio. |
| **¿Hasta dónde llega sola?** | Lee, cruza, calcula, detecta discrepancias, propone alternativas y redacta borradores. Solo cambia la ficha cuando la opción no tiene objeciones y ningún error reportado antes pide confirmarlo. No aprueba alternativas, no modifica planos y no envía consultas a proveedores sin aprobación. |
| **¿Cómo se corrige?** | Cada hallazgo cita su fuente. La persona corrige los campos de la ficha, y cada corrección queda como una revisión nueva. Si reporta un error en un cambio que hizo un agente, el agente explica su equivocación, revierte el cambio y guarda una lección: ese cambio deja de aplicarse solo y pide confirmación. |
| **¿Qué necesita para funcionar en una empresa real?** | Acceso a la carpeta del proyecto, la normativa y el plan regulador de sus comunas, un histórico anonimizado de obras propias, la lista de destinatarios del correo y claves de los proveedores de modelos. También un piloto que compare la precisión de las alertas y los tiempos con una revisión manual. |

## Cómo leer este repositorio frente a la rúbrica

Rúbrica de selección de finalistas, según las [bases del concurso](https://cdn.prod.website-files.com/66e838bf0c96df9e55a46891/6b2448a067a3d05424be0bc5_v4%20Bases%20Generales%20Hack%20CChC%202026.pdf). Cada criterio se califica de 1 a 7.

| Criterio | Peso | Dónde verlo |
|---|---:|---|
| Pertinencia frente al desafío | 25 % | [El dolor](#el-dolor), [las cinco preguntas](#las-cinco-preguntas-del-desafío) y el [contexto del Track 01](01_contexto/). |
| Avance construido durante la hackathon | 30 % | La declaración de trabajo previo fue «No hay trabajo previo» y el primer commit del equipo es del 18 de diciembre. La evidencia está en la [app desplegada](https://groundzero-cchc.vercel.app), el [estado de cada pieza](#qué-está-construido) y las [pruebas](#pruebas-y-evidencia). |
| Calidad y adecuación de las decisiones técnicas | 25 % | [Arquitectura técnica](#arquitectura-técnica), [decisiones técnicas](#decisiones-técnicas) y el [registro de decisiones](02_planificacion/DECISIONS.md). |
| Valor de uso y experiencia | 20 % | El [recorrido del producto](#recorrido-del-producto), la revisión humana y [las cinco preguntas](#las-cinco-preguntas-del-desafío). |

En la final, los pesos son: demostración funcional 30 %, pertinencia e impacto 25 %, decisiones técnicas 25 % y claridad de la presentación 20 %.

## Arquitectura técnica

```mermaid
flowchart LR
  OT(["Oficina técnica"]) --> APP["App web<br/>React 19 + Vite"]
  NUBE["OneDrive o Google Drive"] --> APP
  APP -->|"HTTP y SSE"| API["API FastAPI<br/>03_backend/domino"]
  AV["Avisos externos<br/>correos y cierres viales"] --> WS["Espacio de trabajo<br/>bandeja y casos"]
  WS --> API
  API --> ING["Ingesta por reglas<br/>PDF y XLSX"]
  ING --> FICHA[("Ficha versionada<br/>con evidencia")]
  API --> AG["Agente coordinador<br/>Mistral y OpenRouter"]
  AG -->|"herramientas"| DOM["Agentes de dominio<br/>03_backend/data"]
  DOM --> FICHA
  DOM --> KB[("Base de conocimiento<br/>Neon Postgres")]
  API --> MESA["Mesa de agentes"]
  MESA --> DOM
  API --> MAIL["Correo<br/>Gmail SMTP"]
  MAIL --> OT
  MESA -->|"propuestas y tareas humanas"| OT
```

| Capa | Tecnología | Carpeta | Responsabilidad |
|---|---|---|---|
| Interfaz | React 19, Vite 7, Three.js | [`04_frontend/`](04_frontend/README.md) | Cartera, nuevo proyecto, casos, avisos, estudio de alternativas, mesa de agentes y entregables. |
| API | Python, FastAPI, SSE, AG-UI | [`03_backend/domino/api/`](03_backend/domino/api/main.py) | 63 endpoints: ficha y versiones, ingesta, evaluaciones, alternativas, revisión humana, eventos, agente, mesa y espacio de trabajo. |
| Agente coordinador | Mistral y OpenRouter, con llamadas a herramientas | [`03_backend/domino/agent/`](03_backend/domino/agent/README.md) | Decide qué consultar, redacta y pasa por verificaciones antes de responder. |
| Agentes de dominio | Python sin modelos | [`03_backend/data/`](03_backend/data/) | Normativa, Ingeniería, Costos y plazos, Match y Mercado, con reglas reproducibles. |
| Mesa de agentes | Python y modelos solo para redactar | [`03_backend/domino/deliberation/`](03_backend/domino/deliberation/engine.py) | Discusión de alternativas, cambios aplicables y tareas humanas. |
| Conocimiento | Neon Postgres | [`03_backend/domino/kb/`](03_backend/domino/kb/__init__.py) | Ordenanza, norma por zona, edificios, unidades y parámetros, con su fuente. |
| Correo | Gmail SMTP, Gmail API, Resend o bandeja local | [`03_backend/domino/notify/`](03_backend/domino/notify/AGENTE_CORREO.md) | Diagnóstico por archivo y por caso, resumen del proyecto y servidor MCP. |
| Despliegue | Vercel | [`api/`](api/index.py), [`vercel.json`](vercel.json) | App estática y función de Python para leer archivos y enviar correos. |

### Flujo al crear un proyecto

```mermaid
sequenceDiagram
  actor OT as Oficina técnica
  participant APP as App web
  participant API as API
  participant ING as Ingesta y diagnóstico
  participant DOM as Agentes de dominio
  participant MAIL as Correo
  OT->>APP: Sube PDF y XLSX
  APP->>API: POST /api/ingest/preview
  API->>ING: Lee cada archivo con reglas fijas
  ING-->>API: Campos con archivo y página, conflictos y problemas por archivo
  API->>MAIL: Diagnóstico de cada archivo al equipo
  API-->>APP: Ficha base propuesta
  OT->>APP: Valida la ficha y agrega obras de referencia
  APP->>API: Evaluación de la versión
  API->>DOM: Normativa, Ingeniería, Costos y plazos, Match y Mercado
  DOM-->>API: Hallazgos con evidencia
  API-->>APP: Eventos por SSE y resultado
  OT->>APP: Aprueba, pide aclaraciones o rechaza
```

### Ingesta y ficha versionada

- Lee **PDF con texto digital y XLSX** de hasta 10 MiB, hasta 12 archivos por subida. Los PDF de láminas se reconocen por su encabezado (ARQ-01, SAN-01, PRE-01…) y traen el cuadro base y propuesta, la zona y el terreno, el plazo o las partidas del presupuesto.
- La lectura usa **reglas fijas**: etiquetas, alias y formatos de número. No participa ningún modelo de lenguaje.
- Cada valor guarda su archivo, su hoja o página, su localizador y su origen: `real`, `histórico`, `simulado` o `sintético`. `null` significa desconocido, cero es una magnitud y una lista vacía es una búsqueda sin resultados.
- Al unir varios archivos, gana el primero que trae cada dato, las listas se suman y las partidas se acumulan. Los valores distintos quedan como **conflictos**.
- Cada corrección crea una revisión nueva con responsable y motivo. Si la revisión de origen quedó desactualizada, la API responde `409`.
- Una obra anterior (`historico`) se lee igual y se compara con el proyecto actual.

### Agentes de dominio

Todos calculan con código. Ninguno usa un modelo de lenguaje.

| Agente | Qué revisa | Reglas principales |
|---|---|---|
| **Normativa** | Pisos, altura y superficie contra la norma de la zona | Constructibilidad, ocupación de suelo y subdivisión mínima con fracciones exactas. Sin la superficie del terreno no declara cumplimiento. |
| **Costos y plazos** | Costo, margen y plazo de cada alternativa | Compara adelantar el acopio con esperar el desvío ante un cierre vial. Evita falsas alarmas si las fechas no se cruzan y se detiene si la ubicación no es precisa. |
| **Plazos** | Plazo de la ficha, plazo adicional y máximo del mandante | Compara en días enteros y suma la duración de obras comparables si Match se activó. Un plazo desconocido se informa como faltante. |
| **Ingeniería** | Especialidades y documentos del proyecto | Marca cada etapa como presente, declarada sin documento, faltante o por revisar por el cambio. Informa hallazgos sanitarios y el estado de la excavación. |
| **Match** | Obras anteriores de la constructora | Pesos fijos: tipología 0,30, superficie total 0,25, pisos 0,15, comuna 0,15 y materialidad 0,15. Un atributo desconocido no suma, la confianza baja y otras tipologías se excluyen. Sin históricos no se activa ni inventa riesgos. |
| **Mercado** | Entorno construido, precios de venta y pendiente del predio | Medianas, percentiles, valor de venta y relación con el precio del contrato. Usa los edificios reales de Neon cuando existen y marca como sintéticos los demás. |

`comparar_alternativas` filtra por superficie, norma, plazo, margen y evidencia, separa las pendientes de evidencia y ordena las admisibles por mayor margen, con el menor plazo como desempate.

### Agente coordinador

El modelo decide qué consultar y redacta. Las cifras salen de las herramientas.

| Nivel | Tareas | Modelo preferido | Respaldo |
|---|---|---|---|
| Simple | `resumir_evaluacion`, `interpretar_solicitud`, `interpretar_aviso`, `nota_correo`, `revisar_caso`, `clasificar_aviso`, `consultar_conocimiento` | Mistral (`mistral-small-latest`) | OpenRouter (`mistralai/mistral-small-2603`). La interpretación, el resumen, la revisión de casos y la clasificación de avisos escalan al modelo fuerte si ninguno las resuelve |
| Complejo | `proponer_solucion`, `responder_cierre_vial`, `debatir_turno`, `moderar_deliberacion`, `analizar_error` | OpenRouter (`anthropic/claude-sonnet-5.5` con respaldos) | Mistral (`mistral-large-latest`) |

Herramientas disponibles: `consultar_caso`, `evaluar_alternativa`, `comparar_alternativas`, `buscar_antecedentes`, `verificar_configuracion`, `comparar_cifras`, `analizar_mercado`, `borrador_consulta_proveedor`, `consultar_norma_zona`, `buscar_ordenanza`, `comparables_entorno` y `parametros_demo`.

Antes de aceptar una respuesta, el código verifica:

1. **El esquema**, con pydantic.
2. **La coherencia con las herramientas.** El veredicto de cada alternativa debe coincidir con `comparar_alternativas`, y la estrategia ante un cierre con el semáforo de `evaluar_alternativa`.
3. **Las cifras.** Toda cifra del texto debe aparecer en las entradas o en los resultados de las herramientas.

Si algo falla, el error vuelve al modelo, con un máximo de dos correcciones. Si fallan todos los proveedores, la tarea devuelve su resultado determinista y la traza lo marca como `fallback`. Las métricas que se muestran se adjuntan desde las herramientas, nunca desde el texto del modelo.

**Demo reproducible.** Con `DEMO_REPLAY=1`, las respuestas salen de grabaciones indexadas por un hash de la tarea, el modelo, los mensajes y las herramientas. Como las herramientas son deterministas, cada corrida grabada se repite paso a paso, sin red ni costo. La batería tiene 56 casos.

### Mesa de agentes

Cinco especialistas (Arquitectura, Normativa, Ingeniería, Costos y Plazos) discuten las alternativas de un cambio en rondas que se transmiten en vivo por SSE y por el protocolo AG-UI.

- **El código decide:** cada postura sale de los agentes de dominio. Se descartan las opciones con objeciones, gana la de mayor margen y, si empatan, la de menor plazo. El modelo solo redacta cada intervención y el cierre.
- **Cambios en la ficha:** se aplican sin aprobación solo si la opción es totalmente viable y ninguna lección anterior pide confirmarlos. Si no, quedan como propuesta para aplicar con un clic.
- **Tareas humanas:** planos, CIP, cotizaciones o cálculo estructural, con el archivo, la ubicación y el cambio que hay que hacer.
- **Mejora continua:** si alguien reporta un error, el agente explica su equivocación, revierte el cambio y guarda una lección que sobrevive al reinicio de la demo.

### El caso de prueba

El escenario de Providencia es sintético. La versión aprobada `rev_A` tiene 4 pisos de 400 m², 1.600 m² en total y 12 m de altura. El mandante pide **800 m² más** en un plazo máximo de 8 semanas. El precio de venta está fijo en **21.000 UF** y el margen mínimo es **15 %**, así que el costo no puede superar **17.850 UF**.

| Alternativa | Configuración | Costo directo | Plazo | Resultado |
|---|---|---:|---:|---|
| A | Dos pisos más, 6 × 400 m², 18 m | 16.000 UF | 8 semanas | Descartada: supera la altura máxima base (18 m frente a 16 m, y 6 pisos frente a 5) |
| **B** | **Un piso más y planta ampliada, 5 × 480 m², 15 m** | **17.500 UF** | **6 semanas** | **En evaluación: cumple altura y superficie y deja 350 UF de holgura antes del acopio** |
| C | Redistribución interna | 12.000 UF | 5 semanas | Descartada: no suma los 800 m² |
| D | Ampliación horizontal, 4 × 600 m² | 19.000 UF | 9 semanas | Descartada: supera el plazo y el costo máximo |

Después llega un **cierre vial** simulado en el acceso principal durante las semanas 3 y 4, que coinciden con las entregas. Adelantar el acopio suma una semana y su costo depende de lo que se negocie con el proveedor:

| Costo del acopio | Margen | Lectura |
|---:|---:|---|
| 300 UF | 15,24 % | Queda 50 UF sobre el mínimo |
| 350 UF | 15,00 % | Justo en el límite |
| 400 UF | 14,76 % | Bajo el mínimo: hay que negociar o cambiar de estrategia |

El margen se calcula como (precio − costo − acopio) / precio y se compara antes de redondear. Un aviso de cierre que no cruza las fechas de la obra no cambia nada.

### Espacio de trabajo vivo

La cartera, los casos y la bandeja de avisos salen de [`05_datos/demo/workspace.json`](05_datos/demo/workspace.json), con datos simulados. Nada llega estructurado: el agente revisa cada caso con `revisar_caso` y convierte cada aviso en una alerta con `clasificar_aviso`. Los avisos llegan de a uno cada 45 segundos (`WORKSPACE_FEED_SECONDS`) y la actividad se publica por SSE en `/api/workspace/stream`, que acepta `Last-Event-ID` para reanudar.

### Correo

- **Diagnóstico por archivo y por caso.** Con `MAIL_FEEDBACK=1`, cada subida y cada caso revisado generan un solo correo al grupo configurado. El texto sale de reglas fijas, sin modelo, con un tope de 30 correos por hora.
- **Lista cerrada.** Solo se envía a ids o grupos registrados en `destinatarios.json`, nunca a direcciones escritas a mano.
- **Transportes.** Bandeja local (`.outbox/`), Gmail SMTP, API de Gmail o Resend.
- **Servidor MCP.** Arma el resumen del proyecto y pide confirmación explícita antes de enviar. El despachador automático por evento existe y está apagado por defecto (`MAIL_AUTO=0`).

### Base de conocimiento

Vive en Neon Postgres, fuera del repositorio. Sus tablas son `kb_fuente`, `kb_norma_zona`, `kb_fragmento` (con búsqueda de texto completo), `kb_punto_referencia`, `kb_edificio`, `kb_unidad` y `kb_parametro`. Cada registro guarda su fuente, su página o URL y si es real. Los agentes de dominio la usan mediante una foto local que se toma una vez por proceso. `make kb-check` valida la carpeta local y `make kb-load` la carga en una sola transacción.

### Interfaz

| Módulo | Carpeta | Qué hace |
|---|---|---|
| Cartera | `src/Projects.jsx` | Obras, prioridades del agente de cartera, búsqueda, favoritos, vista de cuadrícula o lista y eliminación. |
| Nuevo proyecto | `src/ProjectWizard.jsx` | Archivos primero, validación de la ficha extraída y referencias. |
| Casos y avisos | `src/Cases.jsx`, `src/Notices.jsx` | Casos por obra revisados por el agente y avisos clasificados. |
| Estudio | `src/study/` | Comparación de alternativas, versiones, procedencia de cada dato, monitoreo e informes. |
| Mesa de agentes | `src/coordination/` | Mesa 3D en Three.js con la actividad de cada especialista. |
| Entregables | `src/deliveries/` | Documentos para municipalidades, licitaciones, mandantes y gestión interna en Word, PDF y Excel. |
| Nube | `src/drive/` | Google Picker y OneDrive mediante MSAL y Microsoft Graph, y sincronización del presupuesto vinculado en Drive. |
| Modo vivo | `src/live/` | Conexión con la API, eventos SSE y panel de agentes. |

La app busca la API al abrir. Si responde, entra en **modo vivo** y guarda en el navegador con el prefijo `gb.live.`. Si no responde en 2,5 segundos, usa la **simulación local** con el prefijo `gb.demo.` y guarda los archivos originales en IndexedDB.

### API

| Grupo | Endpoints principales |
|---|---|
| Ficha y versiones | `GET /api/projects/{id}/sheet`, `POST /api/projects/{id}/sheet/corrections`, `GET /api/projects/{id}/versions/{a}/diff/{b}` |
| Documentos e ingesta | `POST /api/ingest/preview`, `POST /api/projects/{id}/documents/extract`, `POST /api/projects/{id}/documents/commit` |
| Evaluación y alternativas | `POST /api/projects/{id}/evaluations`, `GET /api/evaluations/{id}/stream`, `POST /api/projects/{id}/change-requests`, `GET /api/evaluations/{id}/alternatives` |
| Revisión humana | `POST /api/alternatives/{id}/select`, `POST /api/evaluations/{id}/reviews`, `GET /api/projects/{id}/reviews` |
| Antecedentes y mercado | `GET /api/projects/{id}/matches`, `POST /api/projects/{id}/history/import`, `GET /api/market` |
| Cierre vial y eventos | `POST /api/events/external`, `GET /api/projects/{id}/closure/storage`, `GET /api/projects/{id}/events` |
| Agente | `POST /api/agent/interpret-change`, `POST /api/agent/interpret-notice`, `POST /api/agent/solutions`, `GET /api/agent/jobs/{id}` |
| Mesa de agentes | `POST /api/projects/{id}/deliberations`, `GET /api/deliberations/{id}/stream`, `POST /api/deliberations/{id}/modifications/{n}/report`, `POST /api/ag-ui/deliberacion` |
| Espacio de trabajo | `GET /api/workspace`, `GET /api/workspace/stream`, `POST /api/workspace/reviews`, `POST /api/workspace/inbox` |
| Correo | `POST /api/notify/caso` |

La API documenta OpenAPI en `/docs` y el contrato completo está en [API_CONTRACTS.md](02_planificacion/API_CONTRACTS.md).

### Despliegue

[groundzero-cchc.vercel.app](https://groundzero-cchc.vercel.app) se construye desde la raíz con [`vercel.json`](vercel.json): Vercel compila `04_frontend/` y publica [`api/index.py`](api/index.py) como función de Python. La función expone solo `POST /api/ingest/preview` y `POST /api/notify/caso`, envía los correos antes de responder y toma los destinatarios y la contraseña de las variables de entorno de Vercel. El resto de la API se ejecuta en local.

### Seguridad y datos

- El repositorio es público. Las claves van en `.env`, que nunca se sube, y `.env.example` solo trae valores inocuos.
- La lista real de destinatarios, la bandeja local, la base de conocimiento local, los expedientes privados (`data/privado/`, `01_contexto/privado/`) y las lecciones (`.groundzero/`) están ignorados por Git.
- Las claves nunca se imprimen: `make api` y la CLI del agente leen `.env` sin mostrarlo.
- Los datos de la demo son sintéticos o simulados y están marcados como tales.

## Decisiones técnicas

- **Código para lo calculable y modelos para lo lingüístico.** Un error en una oferta cuesta margen, así que las cifras no pueden depender de un modelo. El modelo elige herramientas y redacta, y el código valida.
- **Evidencia en cada dato.** La oficina técnica necesita saber de dónde sale cada número para defenderlo ante el mandante o la municipalidad.
- **Ruteo por complejidad con respaldo.** Las tareas simples van a un modelo barato y rápido, y las complejas a uno más capaz. Si un proveedor falla, la tarea pasa al otro, y si fallan ambos se usa el cálculo local.
- **Demo reproducible.** Grabar cada respuesta permite probar y presentar sin red ni costo, y comprobar que los cambios no rompen el comportamiento.
- **Simple antes que distribuido.** Un proceso FastAPI, Postgres en Neon y eventos por SSE, sin colas ni microservicios. Alcanza para el problema y para el tiempo disponible.
- **Datos privados fuera del repositorio público.** La base de conocimiento vive en Neon, y las credenciales, la lista de destinatarios y los expedientes privados quedan fuera de Git.

El detalle y las alternativas descartadas están en el [registro de decisiones](02_planificacion/DECISIONS.md) y en la [arquitectura](02_planificacion/ARCHITECTURE.md).

## Estructura del repositorio

Las carpetas están numeradas en el orden en que conviene leerlas: del problema al código y a la evidencia.

```text
.
├── 01_contexto/        El problema: bases del Track 01, contexto del caso, ficha de postulación y diagrama de agentes
├── 02_planificacion/   Cómo se organizó el equipo: tareas, roadmap, arquitectura, decisiones, contratos y centro de operaciones
├── 03_backend/         API FastAPI y agentes
│   ├── domino/         API, agente coordinador, mesa de agentes, correo, base de conocimiento y espacio de trabajo
│   ├── data/           Agentes de dominio deterministas: ingesta, Match, normativa, ingeniería, costos, plazos y mercado
│   └── tests/          Pruebas de la API, el agente, el correo y la lectura de expedientes
├── 04_frontend/        App web en React y Vite: cartera, nuevo proyecto, casos, avisos, estudio y demo guiada
├── 05_datos/           Datos sintéticos de la demo, respuestas grabadas del agente y datos de mercado por comuna
├── 06_pruebas/         Cómo verificar el prototipo: suites, comandos, resultados y ensayo con expedientes
├── api/                Función de Python para Vercel (lectura de archivos y correo de feedback)
├── AGENTS.md           Instrucciones para asistentes de programación que trabajen en el repositorio
├── Makefile            Atajos para la API, las pruebas y el agente
├── requirements.txt    Dependencias de la función de Vercel
└── vercel.json         Construcción y rutas del despliegue
```

Cada carpeta numerada tiene su propio README.

## Cómo ejecutarlo

### En línea

Abre [groundzero-cchc.vercel.app](https://groundzero-cchc.vercel.app). La versión desplegada funciona en modo demo: los proyectos se guardan en el navegador, y la lectura de archivos y el correo de feedback pasan por la función de Vercel.

### En local

Necesitas Python 3.11 o superior y Node.js 22.12 o superior. Desde la raíz del repositorio, inicia la API:

```sh
python3 -m venv .venv
.venv/bin/python -m pip install -r 03_backend/requirements.txt
DEMO_REPLAY=1 make api PYTHON=.venv/bin/python
```

En otra terminal, inicia la app:

```sh
cd 04_frontend
npm ci
npm run dev -- --host 127.0.0.1 --strictPort
```

Abre [los proyectos](http://127.0.0.1:5173/#/proyectos) o [la demo guiada de Providencia](http://127.0.0.1:5173/demo). La API queda en [127.0.0.1:8000](http://127.0.0.1:8000/api/health), con OpenAPI en [`/docs`](http://127.0.0.1:8000/docs).

### Comandos

| Comando | Qué hace |
|---|---|
| `make api` | Inicia la API y lee `.env` sin mostrar las claves. |
| `make seed` | Restaura el caso de demo en la API. |
| `make e2e` | Corre las pruebas del backend. |
| `make agent-status` | Muestra qué modelo atiende cada tarea. |
| `make agent-eval` | Repite los 56 casos del agente con las respuestas grabadas, sin red. |
| `make agent-record` | Llama a los modelos en vivo y regraba las respuestas. Gasta crédito. |
| `make mail-mcp` | Inicia el servidor MCP de correo. |
| `make kb-check`, `make kb-load` | Valida y carga la base de conocimiento en Neon. |

### Variables de entorno

Copia [`.env.example`](.env.example) a `.env`. Sin claves, `DEMO_REPLAY=1` hace funcionar todo.

| Variable | Uso |
|---|---|
| `DEMO_REPLAY` | `1` usa las respuestas grabadas; `0` llama a los modelos en vivo. |
| `MISTRAL_API_KEY`, `OPENROUTER_API_KEY` | Claves de los proveedores de modelos. |
| `MISTRAL_MODEL`, `MISTRAL_COMPLEX_MODEL`, `OPENROUTER_MODEL`, `OPENROUTER_SIMPLE_MODEL`, `OPENROUTER_FALLBACKS` | Modelo de cada nivel y sus respaldos. |
| `KB_SOURCE`, `DATABASE_URL` | Base de conocimiento en Neon; `KB_SOURCE=off` la desactiva. |
| `MAIL_TRANSPORT`, `MAIL_FEEDBACK`, `MAIL_FEEDBACK_GROUP`, `MAIL_AUTO` | Transporte del correo, diagnóstico por archivo y despachador automático. |
| `GMAIL_SENDER`, `GMAIL_APP_PASSWORD` | Cuenta emisora y contraseña de aplicación de Gmail. |
| `WORKSPACE_FEED_SECONDS` | Cada cuántos segundos llega un aviso a la bandeja; `0` lo desactiva. |
| `VITE_DOMINO_API_URL`, `VITE_FILES_API_URL` | Dirección de la API y de la lectura de archivos para la app. |
| `VITE_GOOGLE_DRIVE_CLIENT_ID`, `VITE_GOOGLE_DRIVE_API_KEY`, `VITE_GOOGLE_DRIVE_PROJECT_NUMBER`, `VITE_ONEDRIVE_CLIENT_ID` | Selectores de Google Drive y OneDrive. |

La configuración del correo está en [AGENTE_CORREO.md](03_backend/domino/notify/AGENTE_CORREO.md) y la de Drive y OneDrive en el [README de la app](04_frontend/README.md).

### Recorrido de la demo guiada

En [`/demo`](http://127.0.0.1:5173/demo), pulsa **Reiniciar demo** y evalúa la ficha base. La solicitud del mandante viene escrita: al pulsar **Interpretar y evaluar**, el agente la lee como 6 pisos, resume la reevaluación y propone una alternativa con sus motivos. Compara las alternativas A a D y elige B, que queda pendiente de revisión mientras la versión aprobada sigue siendo `rev_A`. En **Cierre vial simulado**, el agente convierte el aviso municipal en un tramo y unos días, y la pantalla muestra el margen con 300, 350 y 400 UF de acopio: **15,24 %, 15,00 % y 14,76 %**. El agente recomienda adelantar el acopio por 300 UF. **Probar aviso sin cruce** comprueba que un cierre que no afecta la obra no cambia nada.

## Pruebas y evidencia

Resultados del 19 de diciembre de 2026, sin red ni claves. Los comandos y el detalle de cada suite están en [06_pruebas](06_pruebas/README.md).

| Suite | Qué comprueba | Resultado |
|---|---|---|
| API, agente y correo (`make e2e`) | Endpoints, ingesta de PDF y XLSX, diagnóstico por archivo, correo, mesa de agentes y base de conocimiento | 146 pruebas; 3 omitidas porque requieren el servidor MCP o consultar Neon en vivo |
| Agente con respuestas grabadas (`make agent-eval`) | Ruteo, uso de herramientas y verificación de cada respuesta | 56 de 56 casos |
| Agentes de dominio | Match, alternativas, evaluación por especialidad, ingesta y almacén | Todas pasan |
| Ensayo con expedientes | Seis expedientes sintéticos con 54 PDF leídos de punta a punta | 6 de 6 |
| App web (`node --test`) | Casos, entregas, importación desde Drive y OneDrive, historial, avisos, modo vivo, informes, estudio y eliminación de proyectos | 82 pruebas |
| Plan del equipo | Coherencia de tareas, hitos y documentos generados | 30 pruebas |

## Estado y próximos pasos

- Informe con el nivel de madurez del proyecto, enviado al coordinador por Gmail.
- Aplicar o rechazar con un clic los cambios sugeridos dentro del Word, PDF o Excel original.
- Cargar las credenciales OAuth de Google y Microsoft en Vercel para importar desde la nube en la versión desplegada.
- Datos de más comunas. Hoy cubre Providencia, Ñuñoa y Las Condes, y marca como sintéticos los datos que no se encontraron.
- Unir la demo guiada con el espacio de proyectos.
- Un estudio de suelos como fuente para la revisión geotécnica, y OCR para documentos escaneados.
- Un piloto con una constructora para medir la precisión de las alertas y los tiempos frente a una revisión manual.

La zona del predio de Providencia es un supuesto de la simulación. En un proyecto real se confirma con el plano, la normativa y el CIP.

## Componentes y servicios externos

Declarados según las bases del concurso:

- **Backend:** Python, FastAPI, pypdf, openpyxl, psycopg y el protocolo AG-UI para los eventos.
- **Frontend:** React, Vite, Three.js, lucide-react, jsPDF, docx, write-excel-file y MSAL.
- **Modelos de lenguaje:** Mistral y OpenRouter.
- **Infraestructura:** Vercel (app y función de Python), Neon Postgres (base de conocimiento) y Gmail SMTP (correo).
- **Selectores de archivos:** Google Picker para Drive y Microsoft Graph para OneDrive.
- **Desarrollo:** el equipo usó asistentes de programación con IA, y responde por las decisiones técnicas de lo que presenta.

## Equipo

| Persona | Rol |
|---|---|
| Lucho | Frontend, experiencia de uso y orquestación |
| Vicho | API, integración, agente con modelos de lenguaje, correo y despliegue |
| Camilo | Datos, ingesta y agentes de dominio |
| Javi | Investigación, evidencia y pitch |

El reparto completo de tareas está en [ORGANIZACION.md](02_planificacion/ORGANIZACION.md).

## Fuentes

- Poder Judicial. [Corte Suprema condena al Estado a pagar 251.824,49 UF por sobrecostos del Hospital Militar](https://www.pjud.cl/prensa-y-comunicaciones/noticias-del-poder-judicial/145402), agosto de 2016.
- Mediabanco. [Reseña del fallo sobre el Hospital Militar de La Reina](https://www.mediabanco.com/?p=39765).
- Documento sobre las modificaciones del Hospital Militar de La Reina, publicado en es.scribd.com.
- Cámara Chilena de la Construcción. *Acceso a la Vivienda*.
- Radio Agricultura. [CChC entrega sus propuestas para enfrentar el déficit habitacional](https://www.radioagricultura.cl/noticias/nacional/deficit-habitacional-cchc-entrega-sus-propuestas-para-enfrentar-la-crisis_20260128/), 28 de enero de 2026.
- Minvu. [Gobierno firma nueva prórroga en la vigencia de permisos de construcción por doce meses](https://www.minvu.gob.cl/noticia/gobierno-firma-nueva-prorroga-en-la-vigencia-de-permisos-de-construccion-por-doce-meses-adicionales/), 18 de febrero de 2026.
