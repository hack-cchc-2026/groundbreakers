# GroundZero

**Agentes que revisan el proyecto mientras se diseña, para que los errores aparezcan cuando todavía cuesta poco corregirlos.**

Equipo Groundbreakers · La Hack 2026 CChC · Track 01, *Agentes para el desarrollo del proyecto*

[App desplegada](https://groundzero-cchc.vercel.app) · [Por qué existe](#el-dolor) · [Qué hace hoy](#qué-hace-groundzero-hoy) · [Estructura](#estructura-del-repositorio) · [Cómo ejecutarlo](#cómo-ejecutarlo) · [Pruebas](#pruebas-y-evidencia)

---

## El dolor

En agosto de 2016, la Corte Suprema condenó al Fisco a pagar **251.824,49 UF**, cerca de 6.600 millones de pesos de la época, a la constructora del Hospital Militar de La Reina. El monto cubría los mayores costos de las modificaciones al proyecto original, que se formalizaron en cinco convenios y **alargaron el plazo del contrato en un 69 %** ([Poder Judicial](https://www.pjud.cl/prensa-y-comunicaciones/noticias-del-poder-judicial/145402), [Mediabanco](https://www.mediabanco.com/?p=39765)).

Diez años después, los plazos siguen pesando sobre toda la industria. En enero de 2026, la Cámara Chilena de la Construcción propuso postergar la caducidad de los permisos de edificación de unas **65.000 viviendas** que aún no iniciaban obras, y el Gobierno extendió esa vigencia hasta marzo de 2027 ([Radio Agricultura](https://www.radioagricultura.cl/noticias/nacional/deficit-habitacional-cchc-entrega-sus-propuestas-para-enfrentar-la-crisis_20260128/), [Minvu](https://www.minvu.gob.cl/noticia/gobierno-firma-nueva-prorroga-en-la-vigencia-de-permisos-de-construccion-por-doce-meses-adicionales/)). Con ese margen, cada ronda de correcciones en diseño o en permisos consume un tiempo que el proyecto no tiene.

Una parte importante de estas demoras no nace en la obra, sino antes. Errores normativos, especialidades que no calzan entre sí y planos que no coinciden con el presupuesto se descubren cuando el proyecto ya pidió su permiso o cuando la obra ya empezó, y entonces corregirlos cuesta margen, plazo y conflictos con el mandante.

### A quién le duele

A la **oficina técnica** de la constructora y al **coordinador del proyecto**. Cuando el mandante pide un cambio de diseño, tienen pocos días para decidir qué alternativa ofrecer, a qué precio y en qué plazo. Para responder, cruzan a mano planos, planillas, presupuestos, cartas Gantt y aclaraciones repartidos en archivos y versiones que rara vez coinciden. En ese cruce, un solo antecedente que falta cambia la decisión:

- Si falta una cota sanitaria, una partida queda sin precio y el costo del cambio sale incompleto.
- Si hay un cierre vial cerca, el acceso de camiones puede quedar bloqueado y una alternativa ya evaluada deja de ser viable.
- Si cambia una norma o la versión de un plano, el cálculo hecho deja de valer.

Cada hallazgo tardío abre otra ronda de revisiones entre especialistas. Si aparece después de comprometer un costo o una fecha, la constructora lo paga.

## Por qué llegamos a esta solución

Partimos de la pregunta que plantea el Track 01: ¿cómo hacer que el diseño y la definición del proyecto sigan vivos mientras se construye? Cada decisión de GroundZero responde a una parte del dolor.

| Lo que observamos | Lo que decidimos |
|---|---|
| La información existe, pero está repartida y desalineada entre documentos y versiones. | Antes de opinar, GroundZero une los documentos en una **ficha versionada** donde cada dato conserva su archivo, página y fecha. Si dos documentos no coinciden, avisa en vez de elegir uno en silencio. |
| Revisar un proyecto exige varias miradas a la vez: normativa, ingeniería, costos, plazos y antecedentes de obras parecidas. | Un **agente por especialidad** trabaja sobre la misma versión de la ficha, y una mesa de agentes compara las alternativas de un cambio. |
| Una cifra equivocada en una oferta cuesta caro. | Áreas, costos, plazos, margen y reglas normativas se calculan con **código reproducible**. El modelo de lenguaje lee, explica y redacta, pero no calcula. Una regla sin datos queda como *no verificable*, nunca como *cumple*. |
| El proyecto cambia durante todo el diseño y la construcción. | Cada documento nuevo crea una versión y se **reevalúa lo afectado**. Los avisos externos, como un cierre vial, también disparan una reevaluación. |
| La responsabilidad técnica es de un profesional. | **La decisión es humana.** El agente propone y muestra su evidencia, la oficina técnica aprueba y las versiones anteriores se conservan. |
| El equipo ya trabaja en carpetas compartidas y correo. | GroundZero importa archivos desde **OneDrive o Google Drive** y responde a cada archivo subido con un **correo de diagnóstico**. |

## Qué hace GroundZero hoy

1. **Crea un proyecto a partir de sus archivos.** Primero se suben los documentos, en PDF o XLSX, desde el equipo o desde una carpeta compartida. GroundZero extrae la ficha base (nombre, comuna, zona, pisos, superficies, plazo y costo) y muestra de qué archivo y página salió cada dato. La persona valida esa ficha y, si quiere, agrega obras anteriores como referencia.
2. **Diagnostica cada archivo.** Señala los campos que faltan y los que se contradicen entre documentos, y envía un correo de feedback al equipo por cada subida y por cada caso revisado.
3. **Revisa con agentes especializados.** Normativa, Ingeniería, Costos y plazos, Match y Mercado trabajan como herramientas de un agente que coordina y redacta. Las tareas simples van a Mistral y las complejas a OpenRouter, cada una con respaldo. Match busca obras terminadas parecidas, trae lo que ocurrió en ellas (por ejemplo, un ajuste sanitario y su costo) y explica qué conviene verificar antes de cotizar.
4. **Compara alternativas.** En el caso de prueba, el mandante pide sumar 800 m². GroundZero compara cuatro formas de hacerlo, calcula su costo, plazo y margen, y descarta las que la norma no permite. Una mesa de cinco especialistas discute las opciones y separa los cambios que los agentes pueden hacer solos en la ficha de las tareas que necesitan a una persona, como planos, CIP, cotizaciones o cálculo estructural.
5. **Sigue la obra.** Lee los avisos que llegan a una bandeja, como correos o publicaciones de cierres viales. Si un cierre cruza el programa de entregas, recalcula el margen de la oferta y compara esperar el desvío con adelantar el acopio. También revisa los casos registrados en cada proyecto y publica su actividad en vivo.
6. **Deja la decisión a la oficina técnica.** La alternativa propuesta queda pendiente de revisión y la versión aprobada se mantiene hasta que una persona decida.

Todo funciona sin conexión a los modelos: con `DEMO_REPLAY=1`, las respuestas del agente salen de 56 casos grabados y la pantalla indica si cada respuesta es grabada o en vivo.

### Lo que todavía no hace

- Un informe con el nivel de madurez del proyecto.
- Una pestaña para aplicar o rechazar con un clic los cambios sugeridos dentro de un Word, PDF o Excel.
- Datos de más comunas. Hoy cubre Providencia, Ñuñoa y Las Condes, y marca como sintéticos los datos que no se encontraron.
- La importación desde OneDrive y Google Drive en la versión desplegada. El código está listo, pero falta configurar las credenciales OAuth del equipo en Vercel.
- La lectura de planos complejos, la edición CAD y el OCR de documentos escaneados.

Los proyectos, documentos y cifras de la demo son **sintéticos o simulados**. La zona del predio de Providencia es un supuesto que en un proyecto real se confirma con el plano, la normativa y el CIP.

## Las cinco preguntas del desafío

Las bases piden que cada solución responda estas preguntas (Anexo 1).

| Pregunta | Respuesta |
|---|---|
| **¿Quién es su dueño?** | La oficina técnica de la constructora, y dentro de ella el coordinador del proyecto o el equipo de estudio de propuestas. |
| **¿Cuándo actúa?** | Cuando se sube o actualiza un documento, cuando se registra un caso, cuando llega un aviso externo y cuando el mandante pide un cambio. |
| **¿Hasta dónde llega sola?** | Lee, cruza, calcula, detecta discrepancias, propone alternativas y redacta borradores. Solo cambia la ficha cuando la opción no tiene objeciones y ningún error reportado antes pide confirmarlo. No aprueba alternativas, no modifica planos y no envía consultas a proveedores sin aprobación. |
| **¿Cómo se corrige?** | Cada hallazgo cita su fuente. La persona corrige los campos de la ficha, y cada corrección queda como una revisión nueva. Si reporta un error en un cambio que hizo un agente, queda una lección: ese cambio deja de aplicarse solo y pide confirmación. |
| **¿Qué necesita para funcionar en una empresa real?** | Acceso a la carpeta del proyecto, la normativa y el plan regulador de sus comunas, un histórico anonimizado de obras propias, la lista de destinatarios del correo y claves de los proveedores de modelos. También un piloto que compare la precisión de las alertas y los tiempos con una revisión manual. |

## Cómo leer este repositorio frente a la rúbrica

Rúbrica de selección de finalistas, según las [bases del concurso](https://cdn.prod.website-files.com/66e838bf0c96df9e55a46891/6b2448a067a3d05424be0bc5_v4%20Bases%20Generales%20Hack%20CChC%202026.pdf). Cada criterio se califica de 1 a 7.

| Criterio | Peso | Dónde verlo |
|---|---:|---|
| Pertinencia frente al desafío | 25 % | [El dolor](#el-dolor), [las cinco preguntas](#las-cinco-preguntas-del-desafío) y el [contexto del Track 01](01_contexto/). |
| Avance construido durante la hackathon | 30 % | La declaración de trabajo previo fue «No hay trabajo previo». El primer commit del equipo es del 18 de diciembre. La evidencia de que funciona está en la [app desplegada](https://groundzero-cchc.vercel.app) y en las [pruebas](#pruebas-y-evidencia). |
| Calidad y adecuación de las decisiones técnicas | 25 % | [Decisiones técnicas](#decisiones-técnicas), [arquitectura](02_planificacion/ARCHITECTURE.md) y [registro de decisiones](02_planificacion/DECISIONS.md). |
| Valor de uso y experiencia | 20 % | El flujo de [nuevo proyecto](#qué-hace-groundzero-hoy), la revisión humana y [las cinco preguntas](#las-cinco-preguntas-del-desafío). |

En la final, los pesos son: demostración funcional 30 %, pertinencia e impacto 25 %, decisiones técnicas 25 % y claridad de la presentación 20 %.

## Arquitectura

```mermaid
flowchart LR
  OT([Oficina técnica]) --> APP[App web<br/>React + Vite]
  ARCH[Archivos PDF y XLSX<br/>equipo, OneDrive o Drive] --> APP
  AV[Avisos externos<br/>correos y cierres viales] --> API
  APP --> API[API FastAPI<br/>03_backend/domino]
  API --> FICHA[Ficha versionada<br/>con evidencia]
  API --> AG[Agente coordinador<br/>Mistral y OpenRouter]
  AG --> DOM[Agentes de dominio<br/>03_backend/data]
  DOM --> N[Normativa]
  DOM --> I[Ingeniería]
  DOM --> C[Costos y plazos]
  DOM --> M[Match]
  DOM --> MK[Mercado]
  DOM --> KB[(Base de conocimiento<br/>Neon Postgres)]
  API --> MAIL[Correo de feedback<br/>Gmail SMTP]
  API --> MESA[Mesa de agentes<br/>alternativas]
  MESA --> OT
```

En la versión desplegada, Vercel sirve la app y una función de Python (`api/index.py`) que lee archivos y envía los correos de feedback. El resto de la API se ejecuta en local.

## Decisiones técnicas

- **Código para lo calculable y modelos para lo lingüístico.** Los agentes de dominio calculan con reglas reproducibles. El modelo decide qué herramienta consultar y redacta, y el código valida su respuesta antes de aceptarla.
- **Evidencia en cada dato.** Cada valor guarda su origen (`real`, `histórico`, `simulado` o `sintético`) y su referencia al documento. `null` significa desconocido, cero es una magnitud y una lista vacía es una búsqueda sin resultados.
- **Ruteo por complejidad con respaldo.** Las tareas simples van a Mistral y las complejas a OpenRouter. Si un proveedor falla, la tarea pasa al otro, y si fallan ambos se usa el cálculo local y la traza lo indica.
- **Demo reproducible.** Cada respuesta de los modelos se graba y se puede repetir con `DEMO_REPLAY=1`, sin red ni costo. Así la demo no depende del wifi del evento.
- **Simple antes que distribuido.** Un proceso FastAPI, una base Postgres en Neon para la base de conocimiento y eventos por SSE, sin colas ni microservicios.
- **Datos privados fuera del repositorio público.** La base de conocimiento vive en Neon, y las credenciales, la lista de destinatarios y los expedientes privados quedan fuera de Git.

El detalle y las alternativas descartadas están en el [registro de decisiones](02_planificacion/DECISIONS.md).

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

Abre [los proyectos](http://127.0.0.1:5173/#/proyectos) o [la demo guiada de Providencia](http://127.0.0.1:5173/demo). Con la API encendida, la app entra en modo vivo y muestra qué agente, proveedor y modelo atendió cada tarea. Si la API no responde, usa la simulación local.

`DEMO_REPLAY=1` no necesita claves. Para usar los modelos en vivo, copia `.env.example` a `.env`, completa `MISTRAL_API_KEY` y `OPENROUTER_API_KEY` y fija `DEMO_REPLAY=0`. `make api` lee `.env` sin mostrar las claves. El correo se configura según [AGENTE_CORREO.md](03_backend/domino/notify/AGENTE_CORREO.md).

### Recorrido de la demo guiada

En [`/demo`](http://127.0.0.1:5173/demo), pulsa **Reiniciar demo** y evalúa la ficha base. La solicitud del mandante viene escrita: al pulsar **Interpretar y evaluar**, el agente la lee como 6 pisos, resume la reevaluación y propone una alternativa con sus motivos. Compara las alternativas A a D y elige B, que queda pendiente de revisión mientras la versión aprobada sigue siendo `rev_A`. En **Cierre vial simulado**, el agente convierte el aviso municipal en un tramo y unos días, y la pantalla muestra el margen con 300, 350 y 400 UF de acopio: **15,24 %, 15,00 % y 14,76 %**. El agente recomienda adelantar el acopio por 300 UF. **Probar aviso sin cruce** comprueba que un cierre que no afecta la obra no cambia nada.

## Pruebas y evidencia

Resultados del 19 de diciembre de 2026 sobre esta versión. Los comandos y el detalle de cada suite están en [06_pruebas](06_pruebas/README.md).

| Suite | Qué comprueba | Resultado |
|---|---|---|
| API, agente y correo (`make e2e`) | Endpoints, ingesta de PDF y XLSX, diagnóstico por archivo, correo, mesa de agentes y base de conocimiento | 146 pruebas; 3 omitidas porque requieren el servidor MCP o consultar Neon en vivo |
| Agente con respuestas grabadas (`make agent-eval`) | Ruteo, uso de herramientas y verificación de cada respuesta | 56 de 56 casos |
| Agentes de dominio | Match, alternativas, evaluación por especialidad, ingesta y almacén | Todas pasan |
| Ensayo con expedientes | Seis expedientes sintéticos con 54 PDF leídos de punta a punta | 6 de 6 |
| App web (`node --test`) | Casos, entregas, importación desde Drive y OneDrive, historial, avisos, modo vivo, informes, estudio y eliminación de proyectos | 82 pruebas |
| Plan del equipo | Coherencia de tareas, hitos y documentos generados | 30 pruebas |

## Componentes y servicios externos

Declarados según las bases del concurso:

- **Backend:** Python, FastAPI, pypdf, openpyxl, psycopg y el protocolo AG-UI para los eventos.
- **Frontend:** React, Vite, Three.js, lucide-react, jsPDF, docx y MSAL para OneDrive.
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

- Poder Judicial. [Corte Suprema condena al Estado a pagar 251.824,49 UF a la constructora del Hospital Militar](https://www.pjud.cl/prensa-y-comunicaciones/noticias-del-poder-judicial/145402), agosto de 2016.
- Mediabanco. [Reseña del fallo: cinco convenios de modificación y plazo ampliado en un 69 %](https://www.mediabanco.com/?p=39765).
- Radio Agricultura. [CChC entrega sus propuestas para enfrentar el déficit habitacional](https://www.radioagricultura.cl/noticias/nacional/deficit-habitacional-cchc-entrega-sus-propuestas-para-enfrentar-la-crisis_20260128/), 28 de enero de 2026.
- Minvu. [Gobierno firma nueva prórroga en la vigencia de permisos de construcción por doce meses](https://www.minvu.gob.cl/noticia/gobierno-firma-nueva-prorroga-en-la-vigencia-de-permisos-de-construccion-por-doce-meses-adicionales/), 18 de febrero de 2026.
