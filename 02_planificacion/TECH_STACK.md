# Stack tecnológico

Investigación hecha el 2026-12-18 con fuentes oficiales (GitHub, PyPI, npm, páginas de precios y archivos LICENSE). Datos completos, con enlaces, en `02_planificacion/data/stack.json`; vista interactiva en el centro de operaciones (*Stack*). Una opción marcada "sin verificar" no se usa sin confirmarla.

Tipos: **Open source** (licencia OSI, sin plan pago necesario) · **Open core** (núcleo abierto con partes o servicio comercial) · **Freemium** (servicio con plan gratuito limitado) · **Pago**.

## Principios de elección

1. Una sola base para relacional, texto y vectores (PostgreSQL + pgvector).
2. Cálculos en código determinista; el LLM extrae, explica y sintetiza.
3. Sin servicios pagados salvo tokens del LLM; todo lo demás open source y local.
4. Nada en P0 que requiera GPU, cuentas corporativas o integraciones con terceros.
5. Evitar AGPL/GPL en el producto (PyMuPDF, xeokit, LibreDWG) para no cerrar opciones comerciales.

## Tres configuraciones evaluadas

| | Velocidad | Autonomía / open source | **Híbrido (recomendado)** |
|---|---|---|---|
| LLM | Claude API | Ollama con modelo local | Claude API + caché de replay |
| Agentes | LangGraph o Pydantic AI | Orquestador propio | Orquestador propio (asyncio + Pydantic) |
| Datos | Supabase o Neon gestionado | Postgres + pgvector local | Postgres + pgvector + full-text en Docker |
| Embeddings | Voyage AI | bge-m3 local | bge-m3 local (P1) |
| Observabilidad | LangSmith | Langfuse self-hosted | Trazas propias en la UI |
| Publicación | Vercel/Render | Local | Local + laptop B |
| A favor | Menos setup, URL pública | Sin costo por token, offline, datos no salen | Calidad + demo reproducible offline + licencias permisivas |
| En contra | Internet y planes gratuitos con límites; Vercel Hobby es solo uso personal/no comercial | Calidad del LLM local en español y JSON; RAM/GPU | Requiere crédito de API y Docker |

**Recomendación:** híbrido. **Contingencia:** el mismo stack con SQLite, sin embeddings y `DEMO_REPLAY=1` si la API o la red fallan. Si no hay acceso a la API del LLM a la hora 3, decidir otro proveedor detrás del mismo adaptador del runtime (una clase) y registrarlo en `DECISIONS.md`.

## Notas sobre el LLM

- El runtime (`03_backend/domino/runtime/`) usa Chat Completions con *function calling* para Mistral AI directo y OpenRouter. Cada tarea tiene un nivel: las simples van primero a Mistral y las complejas primero a OpenRouter, y cada nivel tiene respaldo en el otro proveedor. Los modelos se configuran con `MISTRAL_*` y `OPENROUTER_*`.
- El modo local se activa con `DEMO_REPLAY=1` y reproduce respuestas grabadas de los modelos. La API registra proveedor, modelo, latencia y tokens cuando el proveedor informa su uso.
- Las salidas estructuradas se validan con Pydantic y se contrastan con las herramientas antes de aceptarlas. Ver el [README del agente](../03_backend/domino/agent/README.md).

## Correo del proyecto

- Servidor MCP con el SDK oficial `mcp` 2.4 (`MCPServer`, transporte stdio), en `03_backend/requirements-mcp.txt`.
- Envío por Gmail SMTP (`smtp.gmail.com:465`) con contraseña de aplicación de la cuenta emisora. Llega a varios destinatarios sin dominio propio.
- Alternativas implementadas: la API de Gmail (OAuth con alcance `gmail.send`) y Resend. Con el remitente de prueba `onboarding@resend.dev`, Resend solo entrega al correo del dueño de la cuenta; para otros destinatarios necesita un dominio verificado.
- Entregas automáticas a cargo del agente Mistral (D-015).

## Hallazgos de la investigación que cambian decisiones

- `microsoft/autogen` está archivado; su sucesor es Microsoft Agent Framework (MIT).
- Kùzu (base de grafos) fue archivado el 2025-10-10: no usar.
- PyMuPDF es AGPL-3.0: preferir pdfplumber o Docling (MIT).
- Marker: código Apache-2.0 desde 2026-07-17, pero los pesos usan una licencia OpenRAIL-M modificada con límites comerciales.
- Arize Phoenix es Elastic License 2.0 (no OSI).
- Gemini en plan gratuito usa los datos para mejorar productos: no apto para datos de clientes.
- Render: la base Postgres gratuita expira a los 30 días.
- APScheduler 4 sigue en alfa: usar 3.x.
- EasyOCR sin release desde 2024-09; rank_bm25 sin release desde 2022; sqlite-vec pre-1.0.
- Apache AGE solo soporta PostgreSQL 11–18.

## Decisión por categoría y alternativas (generado desde `data/stack_decisions.json` y `data/stack.json`)

<!-- AUTOGEN:stack:start -->
<!-- Sección generada por scripts/build.mjs. No editar a mano. -->

| Categoría | Elección | Respaldo | Prioridad | Por qué |
|---|---|---|---|---|
| Frameworks multiagente y orquestación | Orquestador propio (asyncio + Pydantic) | LangGraph | P0 | El flujo es un DAG pequeño y conocido (Match → hasta 4 agentes → consolidación). ~300 líneas propias dan control total de la activación selectiva, la trazabilidad y el replay; LangGraph queda como plan B si el equipo ya lo domina. |
| Proveedores y runtimes de LLM | Mistral AI directo u OpenRouter | Caché de replay offline (AGT-02) | P0 | Chat Completions con proveedor y modelo configurables. Validar las salidas estructuradas de los agentes con Pydantic cuando se integre AGT-01. |
| Salidas estructuradas y validación | Pydantic v2 + structured outputs nativos | Instructor | P0 | Los mismos modelos Pydantic definen el contrato, validan la salida del LLM y generan los tipos TypeScript. |
| Parsing de PDF y documentos | pdfplumber | Docling | P0 | MIT, liviano y suficiente para PDFs nacidos digitales (EETT de la demo). Docling (MIT) si hay layouts complejos. Se descarta PyMuPDF por AGPL-3.0. |
| OCR | Fuera de P0 | Tesseract | P3 | Los documentos de la demo son digitales. OCR solo si un entrevistado aporta un escaneado real. |
| Extracción de tablas y Excel | pandas + openpyxl | pdfplumber (tablas) | P0 | Los presupuestos viven en Excel (exportes de Presto/ERP); pandas los normaliza en minutos. |
| BIM/IFC y visores 3D | Fuera de P0 (visión): IfcOpenShell + That Open Engine | web-ifc | P3 | No construir un BIM. La ficha paramétrica representa el proyecto; IFC es la evolución natural (LGPL y MIT). Se evita xeokit por AGPL. |
| CAD DXF/DWG | Fuera de P0 (visión): ezdxf | ODA File Converter (licencia no verificada) | P3 | Leer DXF es posible, pero interpretar planos no aporta a la demo en un fin de semana. |
| Base de datos relacional | PostgreSQL en Docker Compose | Neon (free tier) o SQLite | P0 | Idéntico en las 3 máquinas y sin depender de internet en la demo. Neon si alguien no puede correr Docker; SQLite como modo degradado sin vectores. |
| Búsqueda vectorial | pgvector | Sin vectores (solo full-text) | P1 | Vive en la misma base; con 10 comparables sintéticos los vectores son un plus, no el núcleo del Match. |
| Grafo de dependencias | NetworkX (DDG en memoria, definido en YAML) | Tablas nodes/edges en Postgres | P0 | El grafo de dependencias tiene decenas de nodos: no justifica Neo4j (GPL) ni una base de grafos. |
| Búsqueda híbrida / RAG | Full-text de Postgres (config spanish) + pgvector con Reciprocal Rank Fusion | rank_bm25 en memoria | P0 | Búsqueda híbrida sin framework extra; el puntaje del Match es explicable porque combina atributos estructurados con texto. |
| Embeddings multilingües (español) | BAAI/bge-m3 local, vectores precalculados en el dataset | Voyage AI | P1 | MIT, multilingüe y sin clave adicional; se calcula una vez y se versiona con el dataset. |
| Eventos, colas y programación | asyncio + tabla events (+ APScheduler 3.x en P1) | Postgres LISTEN/NOTIFY | P0 | Un solo proceso basta para la demo. APScheduler 4 sigue en alfa: usar 3.x. Redis/Celery/Temporal son excesivos. |
| Observabilidad y trazas de agentes | Trazas propias (AgentRun en DB, visibles en la UI) | Langfuse self-hosted | P0 | La trazabilidad es parte del producto, no solo depuración: el jurado debe verla en la interfaz. |
| Mapas y GIS | MapLibre GL JS + Shapely para distancias | Leaflet | P2 | Solo para externalidades; respetar la política de uso de Nominatim (o geocodificar a mano la dirección demo). |
| Frontend del dashboard | React + Vite + TypeScript + Tailwind + shadcn/ui + React Flow + Recharts | Mismo stack sin shadcn | P0 | React Flow resuelve la vista de agentes en vivo; shadcn acelera una UI profesional. |
| Backend / API | FastAPI | — | P0 | Python comparte modelos Pydantic con los agentes; SSE y OpenAPI listos. |
| Testing | pytest + Vitest (+ Playwright smoke en P1) | Solo pytest de API | P0 | El test E2E de API (INT-04) es el que protege la demo. |
| Despliegue | Local con Docker Compose en la laptop de presentación | Laptop B con modo replay | P0 | Sin dependencia de deploys externos el día del pitch. Vercel Hobby es solo para uso personal o no comercial; no hace falta. |

### Alternativas investigadas por categoría

Metadatos verificados el 2026-12-18. Método: Metadatos (licencia SPDX, estrellas, archivado, último release) obtenidos el 2026-12-18 vía GitHub REST API (gh, autenticado), PyPI JSON API y registro npm; precios, free tiers y términos leídos en páginas oficiales (WebFetch/Firecrawl) y licencias leídas en archivos LICENSE/README. Campos no confirmados se marcan 'no verificado'. Hallazgos transversales: microsoft/autogen ARCHIVADO (sucesor: Microsoft Agent Framework, MIT, python-1.29.0 del 2026-12-18); Kùzu archivado (2025-10-10); repo langsmith-sdk archivado (movido a langsmith-python); Marker relicenció su código de GPL-3.0 a Apache-2.0 (2026-07-17) pero los pesos siguen con OpenRAIL-M modificada; AGPL en PyMuPDF y xeokit; Phoenix bajo ELv2; Vercel Hobby solo uso no comercial; Gemini free tier usa los datos para entrenar; Claude API sin free tier; Fly.io (no incluido abajo): free solo para org personal con tarjeta (USD 5/mes de uso), cuentas nuevas USD 1 de crédito; Gemini embeddings (gemini-embedding-001) gratis en free tier, USD 0.15/MTok pago.

#### Frameworks multiagente y orquestación

Orquestar el agente coordinador y los especialistas (arquitectura, ingeniería, costo/plazo, normativa) en paralelo, con estado compartido y trazas por paso.

| Opción | Tipo | Licencia | Madurez | Costo | Ajuste | Riesgos | Enlace |
|---|---|---|---|---|---|---|---|
| LangGraph | Open source | MIT | alta: v1.3.5 (2026-12-18); ~46,5k estrellas en GitHub (2026-12-18); repo activo. | Gratis (MIT). Productos de LangChain para despliegue/observabilidad (LangSmith) son aparte y pagos. | 4/5 | Modelo de grafo de estado (nodos, reducers, checkpointers) tiene curva de aprendizaje; Requiere Python >=3.11; Ecosistema LangChain cambia rápido: fijar versiones en requirements; Riesgo de sobre-ingeniería si el flujo es simple (fan-out/fan-in fijo) | https://www.langchain.com/langgraph |
| Pydantic AI | Open source | MIT | alta: v2.82.0 (2026-12-16); ~21,8k estrellas (2026-12-18); ya en serie 2.x. | Gratis (MIT); se paga solo el proveedor LLM. | 4/5 | Orquestación multiagente más 'a mano' que LangGraph (delegación entre agentes en código); Requiere Python >=3.11; Cadencia de releases muy alta (2.82 en pocos meses): fijar versión; Algunas integraciones (p. ej. observabilidad) empujan a productos propios de Pydantic (no verificado en detalle) | https://ai.pydantic.dev |
| CrewAI | Open source | MIT | alta: v1.15.54 (2026-12-19 UTC); ~62k estrellas (2026-12-18). | Gratis (MIT) el framework; plataforma empresarial aparte (no verificado precio). | 3/5 | Abstracción de alto nivel (roles/crews): menos control fino del flujo y del estado; No soporta Python 3.14 (requires_python <3.14); Versiones muy frecuentes: fijar versión; Depurar agentes 'autónomos' con roles puede ser opaco frente al jurado si no se trazan | https://www.crewai.com |
| Claude Agent SDK (Anthropic) | Pago | Código del SDK: MIT (LICENSE del repo); el uso se rige por Anthropic Commercial Terms of Service; empaqueta el CLI de Claude Code | media: v0.2.200 (2026-12-18), aún 0.x; ~8,8k estrellas (2026-12-18). | Sin free tier: se paga por tokens de la API de Claude (compra mínima USD 5). Ver categoría llm. | 3/5 | Solo modelos Claude; Pensado como agente de código/archivos: herramientas built-in (Read/Write/Edit/Bash) que hay que restringir con permisos; Anthropic no permite ofrecer login de claude.ai a usuarios finales: usar API key; Lock-in de proveedor; API 0.x puede cambiar | https://code.claude.com/docs/en/agent-sdk/overview |

#### Proveedores y runtimes de LLM

Razonamiento de los agentes y extracción estructurada desde documentos técnicos en español.

| Opción | Tipo | Licencia | Madurez | Costo | Ajuste | Riesgos | Enlace |
|---|---|---|---|---|---|---|---|
| Anthropic Claude API | Pago | Propietario (API comercial); SDK Python 'anthropic' Apache-2.0 | alta: SDK anthropic 2.23.0 (2026-12-18); modelos actuales Opus 5.5, Sonnet 5.5, Haiku 5.5 (contexto 1M). | Sin free tier ni créditos gratis (compra mínima USD 5). Por MTok entrada/salida: Haiku 5.5 $0.10/$0.50 (prompts <=100k), Sonnet 5.5 $2/$10, Opus 5.5 $4/$20. Batch API -50%; cache hits muy baratos. | 5/5 | Structured outputs (output_config.format, JSON Schema) GA en todos los modelos, pero incompatibles con Citations (error 400); Subconjunto de JSON Schema con límites de complejidad; Costo si se usa el modelo grande en bucles multiagente: usar Haiku/Sonnet en especialistas; Los documentos del cliente salen a la nube: aclarar confidencialidad en el pitch | https://platform.claude.com/docs/en/about-claude/pricing |
| OpenAI API | Pago | Propietario (API comercial); SDK Python 'openai' Apache-2.0 | alta: SDK openai 3.74.1 (2026-12-18); familia gpt-6.x y gpt-5.4-mini/nano listadas en precios. | No se encontró free tier de API en la página oficial. Ejemplos por MTok: gpt-6-luna $0.10/$0.50, gpt-5.4-mini $0.75/$4.50, gpt-6.2-sol $2/$10. | 4/5 | Structured Outputs estricto (Responses API: text.format json_schema, strict) soporta solo un subconjunto de JSON Schema; Primera llamada con esquema nuevo tiene latencia extra; Costo por tokens; Datos a la nube | https://developers.openai.com/api/docs/pricing |
| Google Gemini API (free tier) | Freemium | Propietario; SDK 'google-genai' Apache-2.0 | alta: SDK google-genai 3.12.0 (2026-12-18); free tier incluye Gemini 3.8 Flash, 3.6 Flash, 3.5/3.1/2.5 Flash-Lite, Gemini 4 Hydrogen, Gemini Helium. | Free tier sin costo para varios modelos Flash/Flash-Lite y embeddings; pago más barato: Gemini 2.5 Flash-Lite $0.10/$0.40 por MTok. Límites de tasa del free tier: no publicados por modelo en la doc (ver panel AI Studio) — no verificado. | 4/5 | Structured output vía response_format (mime_type application/json + schema); Gemini 4 Carbon/Neon y 3.1 Pro no están en free tier; Límites de tasa 'no garantizados'; El free tier USA el contenido para mejorar productos de Google: no subir documentos confidenciales de constructoras; Cuotas bajas pueden cortar la demo en vivo | https://aistudio.google.com/docs/pricing |
| Ollama (local) | Open source | MIT | alta: v0.40.24 (2026-12-17); ~190k estrellas (2026-12-18); cliente Python ollama 0.6.5. | Gratis (cómputo propio). | 3/5 | Structured outputs con JSON Schema en el campo 'format' (y response_format vía API compatible OpenAI); NO soportado en Ollama cloud; Modelos locales pequeños razonan peor en tareas largas multi-documento; Latencia alta en laptops sin GPU durante la demo; Descarga de modelos pesados con wifi del evento | https://ollama.com |

#### Salidas estructuradas y validación

Asegurar que cada agente devuelva JSON validado (hallazgos, impactos, faltantes) que el orquestador y el dashboard puedan consumir sin romperse.

| Opción | Tipo | Licencia | Madurez | Costo | Ajuste | Riesgos | Enlace |
|---|---|---|---|---|---|---|---|
| Pydantic v2 | Open source | MIT | alta: v2.14.4 (2026-11-19); ~30k estrellas (2026-12-18). | Gratis. | 5/5 | Solo valida/serializa; no obliga al LLM a cumplir el esquema por sí mismo; Ninguno relevante para hackathon | https://docs.pydantic.dev |
| Instructor | Open source | MIT | alta: v1.18.0 (2026-11-26); ~14,2k estrellas (2026-12-18). | Gratis. | 3/5 | Capa extra redundante si el proveedor ya soporta JSON Schema nativo; Reintentos de validación multiplican tokens; Dependencia adicional que sigue cambios de SDKs de proveedores | https://python.useinstructor.com |
| Structured outputs nativos del proveedor (Anthropic / OpenAI / Gemini / Ollama) | Freemium | Depende del proveedor (APIs propietarias; Ollama MIT) | alta: Anthropic: GA ('stable') en todos los modelos vía output_config.format; OpenAI: text.format json_schema strict; Gemini: response_format con schema; Ollama: campo format. | Sin costo extra salvo tokens del prompt de sistema adicional. | 5/5 | Cada proveedor soporta un subconjunto distinto de JSON Schema; Anthropic: incompatible con Citations; OpenAI: primera llamada con esquema nuevo más lenta; Ollama cloud no lo soporta; Cambiar de proveedor obliga a revisar compatibilidad de esquemas: mantener esquemas simples | https://platform.claude.com/docs/en/build-with-claude/structured-outputs |

#### Parsing de PDF y documentos

Convertir EETT, memorias, estudios de suelo y bases técnicas en markdown/JSON con tablas para RAG y extracción.

| Opción | Tipo | Licencia | Madurez | Costo | Ajuste | Riesgos | Enlace |
|---|---|---|---|---|---|---|---|
| Docling (IBM / docling-project) | Open source | MIT | alta: v2.159.1 (2026-12-16); ~72k estrellas (2026-12-18). | Gratis (MIT). | 5/5 | Más lento que parsers puramente heurísticos en PDFs grandes; Planos (dibujos vectoriales) no se convierten en información estructurada útil; Descarga de modelos en la primera ejecución: precalentar caché antes del evento | https://docling-project.github.io/docling/ |
| PyMuPDF | Open core | AGPL-3.0 o licencia comercial de Artifex (dual) | alta: v2.3 (2026-12-18); ~11,4k estrellas (2026-12-18). | Gratis bajo AGPL; uso en producto cerrado/SaaS requiere licencia comercial (precio no verificado). | 3/5 | Extracción de tablas y layout complejo menos robusta que Docling; TRAMPA AGPL: si el producto se ofrece como servicio en red, obliga a liberar el código o comprar licencia comercial | https://pymupdf.readthedocs.io |
| Unstructured (open source) | Open core | Apache-2.0 | alta: v0.27.39 (2026-12-02); ~16k estrellas (2026-12-18). | Librería gratis; la plataforma/API gestionada es paga (precio no verificado). | 2/5 | Requiere Python >=3.11,<3.15; Instalación pesada por dependencias nativas; Tiempo de setup alto en un fin de semana | https://docs.unstructured.io |
| Marker (datalab) | Open core | Código Apache-2.0 (relicenciado desde GPL-3.0 el 2026-07-17); pesos de modelos: AI Pubs Open Rail-M modificada (gratis para investigación, uso personal y startups con < USD 5M de financiamiento/ingresos) | alta: v2.2.1 (2026-12-07 GitHub / 2026-11-27 PyPI); ~41k estrellas (2026-12-18). | Gratis bajo la licencia de pesos para startups < USD 5M; uso comercial mayor requiere plan pago. | 3/5 | Modelos pesados; primera ejecución descarga pesos; Licencia de pesos NO es OSI: revisar si la constructora cliente supera USD 5M | https://www.datalab.to |

#### OCR

Leer planos escaneados, certificados y anexos sin capa de texto.

| Opción | Tipo | Licencia | Madurez | Costo | Ajuste | Riesgos | Enlace |
|---|---|---|---|---|---|---|---|
| Tesseract (+ pytesseract) | Open source | Apache-2.0 | alta: v5.5.5 (2026-11-26); ~78k estrellas (2026-12-18); pytesseract 0.3.13 (2024-08). | Gratis. | 4/5 | Calidad limitada en texto pequeño/rotado de planos y en tablas; Wrapper pytesseract sin releases desde 2024-08 | https://tesseract-ocr.github.io |
| PaddleOCR | Open source | Apache-2.0 | alta: v3.8.0 (2026-12-03); ~94,7k estrellas (2026-12-18); PP-OCRv6 (50 idiomas en un modelo, incl. latinos), PaddleOCR-VL-1.8 (0,9B) y PP-StructureV3 a Markdown/JSON. | Gratis. | 3/5 | Depende del framework PaddlePaddle (ecosistema distinto a PyTorch); Instalación y compatibilidad de versiones pueden consumir horas | https://www.paddleocr.ai |
| docTR (Mindee) | Open source | Apache-2.0 | media: v1.2.0 (2026-11-24); ~6,5k estrellas (2026-12-18). | Gratis. | 3/5 | Requiere Python >=3.11; Comunidad más pequeña; Menos ejemplos para español técnico | https://mindee.github.io/doctr/ |
| EasyOCR | Open source | Apache-2.0 | media: Última release v1.7.2 (2024-09-24); ~30k estrellas; commits hasta 2026-11. | Gratis. | 2/5 | Sin releases en más de 2 años; Mantenimiento lento: posibles incompatibilidades con versiones nuevas de PyTorch/Python | https://www.jaided.ai/easyocr/ |

#### Extracción de tablas y Excel

Llevar partidas de presupuestos (Excel) y tablas de cubicaciones/EETT en PDF a datos tabulares comparables con proyectos históricos.

| Opción | Tipo | Licencia | Madurez | Costo | Ajuste | Riesgos | Enlace |
|---|---|---|---|---|---|---|---|
| Camelot | Open source | MIT | media: v2.2.0 (2026-11-21); ~3,9k estrellas (2026-12-18). | Gratis. | 4/5 | Parsers base (lattice/stream/network/hybrid) requieren PDF con capa de texto; Escaneados solo con flavor 'ml' + extra OCR; Ajuste de parámetros por tipo de tabla consume tiempo | https://camelot-py.readthedocs.io |
| pdfplumber (tablas) | Open source | MIT | alta: v0.11.11 (2026-11-21); ~11k estrellas (2026-12-18). | Gratis. | 4/5 | 'Funciona mejor en PDFs generados por máquina que en escaneados' (README); Aún 0.x | https://github.com/jsvine/pdfplumber |
| pandas + openpyxl | Open source | pandas BSD-3-Clause; openpyxl MIT | alta: pandas 3.1.2 (2026-11-30), ~50,8k estrellas; openpyxl 3.1.5 (2024-06-28). | Gratis. | 5/5 | Presupuestos reales traen celdas combinadas, subtotales y formatos heterogéneos: requiere normalización; openpyxl sin releases desde 2024-06; pandas 3.x cambió APIs respecto a 2.x: usar ejemplos recientes | https://pandas.pydata.org |

#### BIM/IFC y visores 3D

Leer modelos IFC (elementos, pisos, cantidades) y visualizarlos para mostrar el efecto dominó de un cambio.

| Opción | Tipo | Licencia | Madurez | Costo | Ajuste | Riesgos | Enlace |
|---|---|---|---|---|---|---|---|
| IfcOpenShell | Open source | LGPL-3.0-or-later | alta: PyPI ifcopenshell 0.9.0.post1 (2026-10-15); ~3,1k estrellas (2026-12-18). | Gratis. | 4/5 | Requiere Python >=3.10,<3.16; API extensa; documentación dispersa; LGPL: OK para uso como librería; modificar la librería implica liberar cambios | https://ifcopenshell.org |
| That Open Engine (@thatopen/components) | Open source | MIT | media: npm @thatopen/components 3.6.1 (2026-12-08); ~0,8k estrellas. Sucesor de IFC.js: el org IFCjs redirige a ThatOpen y web-ifc-viewer dice 'DEPRECATED, use components'. | Gratis (MIT). | 4/5 | Requiere conocer la API de Three.js; Conversión IFC a Fragments para rendimiento; Cambios de API entre versiones mayores (2.x a 3.x) | https://docs.thatopen.com/intro |
| web-ifc | Open source | MPL-2.0 | media: npm web-ifc 0.0.81 (2026-11-23), aún 0.0.x; ~1,1k estrellas. | Gratis. | 3/5 | Bajo nivel: lectura/escritura IFC, sin visor; Versión 0.0.x: API inestable | https://github.com/ThatOpen/engine_web-ifc |
| xeokit SDK | Open core | AGPL-3.0 o licencia comercial (Creoox) | alta: v2.6.115 (2026-12-15); ~1k estrellas. | Gratis bajo AGPL; licencia comercial a consultar (precio no verificado). | 2/5 | Integración IFC suele requerir conversión previa (no verificado en detalle); TRAMPA AGPL: integrarlo obliga a liberar el proyecto bajo AGPLv3 o comprar licencia | https://xeokit.io |

#### CAD DXF/DWG

Leer planos DWG/DXF (capas, textos, bloques) para detectar elementos y referencias faltantes.

| Opción | Tipo | Licencia | Madurez | Costo | Ajuste | Riesgos | Enlace |
|---|---|---|---|---|---|---|---|
| ezdxf | Open source | MIT | alta: v1.4.5 (2026-10-16); ~1,6k estrellas (2026-12-18). | Gratis. | 5/5 | Solo DXF nativo; DWG vía add-on 'odafc' que llama a ODA File Converter; Planos reales con XREF/bloques anidados requieren limpieza | https://ezdxf.mozman.at |
| LibreDWG (GNU) | Open source | GPL-3.0-or-later | media: v0.15 (2026-11-28); ~1,7k estrellas; lee todas las versiones DWG, algunos objetos avanzados R2010+ se omiten. | Gratis. | 2/5 | API en C; bindings Python limitados (no verificado); GPL: enlazarla en un producto distribuido obliga a GPL; usarla como herramienta CLI externa evita mezclar | https://www.gnu.org/software/libredwg/ |
| ODA File Converter (sin verificar) | Freemium | Propietario gratuito; probablemente bajo 'ODA Community User Agreement 09-2025' (licencia limitada, revocable; prohíbe redistribuirlo dentro de aplicaciones comerciales) — aplicabilidad explícita al conversor no verificada | alta: ODA Platform 27.11 (2026-11-27); descargas para Windows, macOS y Linux (GUI y CLI). | Gratis para uso como herramienta; SDK de ODA es pago. | 4/5 | Binario cerrado; no se puede empaquetar dentro del producto comercial; Términos de licencia pueden cambiar; ODA puede retirar descargas (Wikipedia reporta retiro temporal en 2024, sin cita) | https://www.opendesign.com/guestfiles/oda_file_converter |

#### Base de datos relacional

Persistir proyectos, documentos, hallazgos, ejecuciones de agentes y eventos en un solo lugar consultable.

| Opción | Tipo | Licencia | Madurez | Costo | Ajuste | Riesgos | Enlace |
|---|---|---|---|---|---|---|---|
| PostgreSQL | Open source | PostgreSQL License (permisiva) | alta: PostgreSQL 19.0 publicado 2026-11-19; 18.7 vigente. Repo GitHub es mirror (~23k estrellas). | Gratis. | 5/5 | Búsqueda full-text con configuración 'spanish' (stemmer Snowball incluido), pero ranking ts_rank no es BM25; PG19 es muy reciente: verificar compatibilidad de extensiones (pgvector/AGE) o usar PG18 | https://www.postgresql.org |
| SQLite | Open source | Dominio público | alta: v3.55.0 (2026-12-07). | Gratis. | 3/5 | Un escritor a la vez; no apto para workers concurrentes intensivos; Sin LISTEN/NOTIFY para eventos; Migrar luego a Postgres duplica trabajo | https://www.sqlite.org |
| Neon (Postgres serverless) | Freemium | Apache-2.0 (repo neondatabase/neon); servicio gestionado propietario | alta: Página de precios actualizada 2026-12-14; repo ~23,5k estrellas (último push 2026-08-31). | Free permanente sin tarjeta: 100 proyectos, 1 GB/proyecto (20 GB total), 100 CU-hora/proyecto/mes, 10 branches, scale-to-zero tras 5 min (no desactivable), pgvector incluido. | 4/5 | Cold start tras scale-to-zero; Egress público 5 GB/proyecto; Dependencia de internet del evento; Repo principal sin pushes desde 2026-08 (no verificado si se movió) | https://neon.com/pricing |
| Supabase | Freemium | Apache-2.0 (repo); servicio gestionado propietario | alta: ~116k estrellas (2026-12-18); self-host release v1.26.08 (2026-08-07). | Free: 2 proyectos activos, DB 500 MB, pausa tras 1 semana inactivo, 5 GB egress, 1 GB storage, 500k invocaciones Edge Functions, Realtime 200 conexiones. | 4/5 | DB de 500 MB limita embeddings de muchos documentos; Doc de pgvector no indica restricción por plan (asumido disponible en Free, no verificado); Pausa por inactividad: reactivar antes de la demo | https://supabase.com/pricing |

#### Búsqueda vectorial

Almacenar embeddings de documentos y proyectos históricos para búsqueda semántica.

| Opción | Tipo | Licencia | Madurez | Costo | Ajuste | Riesgos | Enlace |
|---|---|---|---|---|---|---|---|
| pgvector | Open source | PostgreSQL License | alta: v1.0.0 (2026-12-08, primera versión mayor: HNSW con iterative scans por defecto, I/O asíncrono); ~24k estrellas. | Gratis. | 5/5 | v1.0 cambia defaults (probes IVFFlat, iterative scans): revisar notas de upgrade; Disponibilidad de 1.0 en Neon/Supabase no verificada | https://github.com/pgvector/pgvector |
| Qdrant | Open core | Apache-2.0 | alta: v1.20.4 (2026-12-15); ~36k estrellas; qdrant-client 1.20.1. | OSS gratis; Cloud Free Tier gratis indefinido (sin SLA, sin backups, sin escalado). | 3/5 | Otro servicio que operar además de Postgres; Duplicar datos entre Postgres y Qdrant complica consistencia | https://qdrant.tech |
| Chroma | Open core | Apache-2.0 | alta: PyPI chromadb 1.5.9 (2026-05-05); ~29,9k estrellas; repo activo (push 2026-12-18) pero sin release en ~7 meses. | OSS gratis; Chroma Cloud aparte (precio no verificado). | 3/5 | Búsqueda híbrida/filtros menos potentes que SQL; Ritmo de releases irregular en 2026 | https://www.trychroma.com |
| sqlite-vec | Open source | MIT o Apache-2.0 (dual) | baja: v0.1.9 (2026-03-31), pre-1.0; último push 2026-05-18; ~8,3k estrellas. | Gratis. | 2/5 | Búsqueda por fuerza bruta/índices limitados (no verificado en detalle); Pre-1.0 y sin actividad desde mayo 2026 | https://github.com/asg017/sqlite-vec |

#### Grafo de dependencias

Modelar dependencias entre elementos y decisiones de diseño para propagar el impacto de un cambio (efecto dominó).

| Opción | Tipo | Licencia | Madurez | Costo | Ajuste | Riesgos | Enlace |
|---|---|---|---|---|---|---|---|
| NetworkX | Open source | BSD-3-Clause | alta: v3.7 (2026-09-21); ~17,5k estrellas. | Gratis. | 5/5 | Sin persistencia: serializar a JSON/Postgres; Requiere Python >=3.12 (excluye 3.14.1); Ninguno relevante a escala de hackathon | https://networkx.org |
| Neo4j Community Edition | Open core | GPL-3.0 (Community); Enterprise bajo acuerdo comercial | alta: ~17,6k estrellas; driver Python neo4j 6.4.1 (2026-10-15, Apache-2.0). | Gratis Community; la página de licencias describe las ofertas para desarrolladores como 'generalmente gratis y para uso interno no productivo'. | 3/5 | Otro servicio y otro lenguaje de consulta (Cypher); GPL-3.0 y términos de uso de ofertas developer: revisar antes de producción | https://neo4j.com/licensing/ |
| Apache AGE | Open source | Apache-2.0 | media: Último release PG18/v1.8.0-rc0 (2026-07-09, release candidate); soporta Postgres 11-18; ~5k estrellas. | Gratis. | 2/5 | No soporta PostgreSQL 19; Disponibilidad en Neon/Supabase no verificada; Release actual es RC | https://age.apache.org |
| Kùzu | Open source | MIT | baja: ARCHIVADO el 2025-10-10; última versión v0.11.3. README: 'Kuzu is working on something new'. | Gratis. | 1/5 | Sin mantenimiento ni correcciones de seguridad; Proyecto archivado: no usar en proyecto nuevo | https://kuzudb.github.io/docs |

#### Búsqueda híbrida / RAG

Encontrar proyectos históricos y normas similares combinando coincidencia léxica (códigos, partidas, artículos) y semántica.

| Opción | Tipo | Licencia | Madurez | Costo | Ajuste | Riesgos | Enlace |
|---|---|---|---|---|---|---|---|
| Postgres full-text + pgvector + Reciprocal Rank Fusion | Open source | PostgreSQL License | alta: README de pgvector (sección Hybrid Search) recomienda combinar con full-text de Postgres y enlaza ejemplo oficial de RRF en pgvector-python. | Gratis. | 5/5 | ts_rank/ts_rank_cd no son BM25 (no usan estadísticas globales); Hay que escribir la fusión a mano; Calidad depende de normalizar texto técnico (abreviaturas, códigos) | https://github.com/pgvector/pgvector#hybrid-search |
| rank_bm25 | Open source | Apache-2.0 | baja: Última release 0.2.2 (2022-02-16); ~1,4k estrellas. | Gratis. | 3/5 | Índice en memoria: reconstruir al reiniciar; Sin tokenización en español incluida; Sin releases desde 2022 | https://github.com/dorianbrown/rank_bm25 |
| LlamaIndex | Open core | MIT | alta: v0.14.26 (2026-11-13); ~53k estrellas; el repo ahora se describe como 'document processing platform'. | Framework gratis; servicios cloud (parsing) pagos, precio no verificado. | 3/5 | Muchas abstracciones; ocultan el SQL que queremos mostrar; Aún 0.x; cambios de API frecuentes | https://www.llamaindex.ai |
| Haystack (deepset) | Open source | Apache-2.0 | alta: v3.6.0 (2026-12-10); ~27k estrellas. | Gratis. | 3/5 | Requiere Python >=3.11; Pipelines propios: otra capa de orquestación paralela a la de agentes; Solapamiento con el framework de agentes elegido | https://haystack.deepset.ai |

#### Embeddings multilingües (español)

Vectorizar documentos y consultas en español para la búsqueda semántica de proyectos y normativa.

| Opción | Tipo | Licencia | Madurez | Costo | Ajuste | Riesgos | Enlace |
|---|---|---|---|---|---|---|---|
| Voyage AI | Freemium | Propietario (API); SDK voyageai MIT | alta: Familia voyage-4 (large/estándar/lite) vigente; SDK voyageai 0.6.1 (2026-12-07). | 200M tokens gratis por modelo actual (voyage-4, -4-lite, -4-large, context-4, code-4); luego voyage-4 $0.06/MTok, voyage-4-lite $0.02, voyage-4-large $0.12. Modelos antiguos (p. ej. voyage-multilingual-2) sin tokens gratis. | 4/5 | Soporte de español de voyage-4: no indicado en la página de precios (no verificado); Datos a la nube | https://docs.voyageai.com/docs/pricing |
| OpenAI text-embedding-3-small | Pago | Propietario (API) | alta: Listado en precios vigentes: text-embedding-3-small $0.02/MTok; -large $0.13/MTok. | $0.02 por millón de tokens; sin free tier de API encontrado. | 4/5 | Modelo de generación anterior; calidad en español no verificada; Datos a la nube | https://developers.openai.com/api/docs/pricing |
| BAAI/bge-m3 | Open source | MIT | alta: Ficha HF: >100 idiomas, hasta 8192 tokens, dense + sparse + multi-vector (ColBERT); FlagEmbedding v1.4.2 (2026-08-24), ~12,4k estrellas. | Gratis (cómputo propio). | 4/5 | Indexar muchos PDFs en CPU es lento; Descarga del modelo con wifi del evento: precargar | https://huggingface.co/BAAI/bge-m3 |
| intfloat/multilingual-e5-large-instruct | Open source | MIT | alta: Ficha HF: 24 capas, dimensión 1024, máx. 512 tokens, ~100 idiomas (base XLM-RoBERTa). | Gratis (cómputo propio). | 3/5 | Trunca a 512 tokens: requiere chunking fino; Las consultas requieren instrucción de tarea; Olvidar el prefijo de instrucción degrada resultados | https://huggingface.co/intfloat/multilingual-e5-large-instruct |

#### Eventos, colas y programación

Monitoreo continuo: re-evaluar cuando cambia un documento o decisión y emitir eventos al dashboard en vivo.

| Opción | Tipo | Licencia | Madurez | Costo | Ajuste | Riesgos | Enlace |
|---|---|---|---|---|---|---|---|
| asyncio + APScheduler 3.x | Open source | MIT | alta: APScheduler 3.11.3 (2026-06-28) estable; 4.0 sigue en alfa (4.0.0a6); ~7,8k estrellas. | Gratis. | 5/5 | Sin durabilidad entre reinicios salvo jobstore persistente; Un solo proceso; No usar 4.0 alfa (API distinta) | https://apscheduler.readthedocs.io |
| Postgres LISTEN/NOTIFY | Open source | PostgreSQL License | alta: Funcionalidad nativa documentada en PostgreSQL 19. | Gratis. | 4/5 | Payload < 8000 bytes (enviar solo IDs); Se entrega solo al hacer commit; Solo llega a sesiones que ya hicieron LISTEN: no es cola durable (inferido de la doc); Poolers de conexión pueden interferir con LISTEN (no verificado) | https://www.postgresql.org/docs/current/sql-notify.html |
| Redis + RQ | Open source | RQ: BSD-2-Clause; licencia del servidor Redis no verificada aquí | alta: RQ v3.1 (2026-12-10); ~10,7k estrellas. | Gratis (self-host). | 3/5 | Agrega un servicio más; Workers separados del API; Más piezas que operar durante la demo | https://python-rq.org |
| Temporal | Open core | MIT (servidor y SDK) | alta: Servidor v1.33.0 (2026-12-17); SDK temporalio 1.38.0; ~25k estrellas. | OSS gratis; Temporal Cloud pago (precio no verificado). | 1/5 | Modelo de workflows deterministas exige disciplina de código; OVERKILL para un fin de semana: costo de setup > beneficio | https://temporal.io |

#### Observabilidad y trazas de agentes

Trazar cada ejecución (prompts, tokens, latencia, costo) para depurar y mostrar al jurado la cadena de razonamiento.

| Opción | Tipo | Licencia | Madurez | Costo | Ajuste | Riesgos | Enlace |
|---|---|---|---|---|---|---|---|
| Langfuse | Open core | MIT (núcleo) + licencia EE para directorios ee/; copyright ClickHouse, Inc. | alta: v4.101.0 (2026-12-17); ~38,8k estrellas; SDK langfuse 5.3.0. | Cloud Hobby gratis: 50k unidades/mes, 30 días de datos, 2 usuarios, sin tarjeta. Self-host gratis. | 4/5 | Self-host pesado (4 componentes de almacenamiento); Algunas funciones requieren licencia EE; Cloud implica enviar prompts/documentos a terceros | https://langfuse.com |
| Arize Phoenix | Open core | Elastic License 2.0 (source-available, no OSI) | alta: v23.2.0 (2026-12-19); ~12,7k estrellas. | Self-host gratis con todas las funciones (según README). | 4/5 | ELv2 restringe ofrecerlo como servicio gestionado a terceros (cláusula estándar ELv2); No es open source OSI: revisar si se integra al producto | https://arize.com/docs/phoenix |
| OpenTelemetry (SDK + GenAI semconv) | Open source | Apache-2.0 | alta: opentelemetry-sdk 1.46.2 (2026-12-17). Convenciones GenAI movidas a repo propio open-telemetry/semantic-conventions-genai (estado de estabilidad no verificado). | Gratis. | 3/5 | Solo instrumentación: necesita backend para visualizar; Convenciones GenAI aún en evolución | https://opentelemetry.io |
| LangSmith | Freemium | Propietario (servicio); SDK langsmith MIT | alta: SDK langsmith 0.18.0 (2026-12-17). Repo langsmith-sdk ARCHIVADO el 2026-10-16: SDK Python movido a langchain-ai/langsmith-python. | Developer gratis: 5k trazas base/mes, 1 asiento, retención 14 días (trazas base). Self-host solo Enterprise. | 3/5 | Propietario; self-host solo en plan Enterprise; Datos a la nube de terceros | https://www.langchain.com/pricing |

#### Mapas y GIS

Ubicar el terreno y mostrar contexto territorial/municipal (zonificación, infraestructura) junto al análisis.

| Opción | Tipo | Licencia | Madurez | Costo | Ajuste | Riesgos | Enlace |
|---|---|---|---|---|---|---|---|
| MapLibre GL JS | Open source | BSD-3-Clause | alta: v6.23.0 (2026-12-18); ~12,4k estrellas. | Gratis; requiere fuente de teselas/estilo (puede tener costo). | 4/5 | No incluye teselas ni geocodificación; Elegir proveedor de teselas con términos compatibles | https://maplibre.org |
| Leaflet | Open source | BSD-2-Clause | alta: Estable 1.9.4 (2023-05-18); 2.0.0-beta.6 en npm; ~46k estrellas. | Gratis. | 4/5 | Raster/2D; menos adecuado para capas vectoriales pesadas; Transición 1.x a 2.0 (beta): fijar 1.9.4 | https://leafletjs.com |
| Nominatim (API pública OSM) | Open source | Software GPL-3.0; datos ODbL; API pública sujeta a política de uso OSMF | alta: Nominatim v5.3.3 (2026-10-14). | Gratis con límites: máximo 1 req/s por aplicación, User-Agent/Referer identificable, atribución, caché obligatoria. | 3/5 | Prohibido autocompletar, consultas sistemáticas y reventa; Bulk geocoding desaconsejado (4 req/min en scripts recurrentes); Política exige que código generado por LLM la cumpla; Bloqueo en plena demo si se excede: cachear direcciones de antemano; No enviar datos confidenciales | https://operations.osmfoundation.org/policies/nominatim/ |
| Shapely + GeoPandas | Open source | BSD-3-Clause (ambos) | alta: Shapely 2.2.0 (2026-10-07); GeoPandas 1.2.1 (2026-12-02); ~4,6k / ~5,3k estrellas. | Gratis. | 4/5 | Requieren Python >=3.11; Capas municipales chilenas en formatos variados (no verificado disponibilidad) | https://geopandas.org |

#### Frontend del dashboard

Dashboard que muestra en vivo el grafo de agentes, el efecto dominó, costos y faltantes.

| Opción | Tipo | Licencia | Madurez | Costo | Ajuste | Riesgos | Enlace |
|---|---|---|---|---|---|---|---|
| React + Vite | Open source | MIT | alta: Vite 8.4.4 (2026-12-15), ~84,5k estrellas; React 19.3.1 (2026-10-14). Alternativa: Next.js 16.5.3 (MIT, 2026-12-17) si se requiere SSR. | Gratis. | 5/5 | SPA sin SSR (no necesario para demo); Ninguno relevante | https://vite.dev |
| shadcn/ui + Tailwind CSS | Open source | MIT (ambos) | alta: CLI shadcn 4.24.1 (2026-12-04), ~131k estrellas; Tailwind 4.3.5 (2026-11-06), ~99k estrellas. | Gratis. | 5/5 | Componentes se copian al repo (mantenimiento propio); Tailwind 4 cambió configuración respecto a v3: usar guías actuales | https://ui.shadcn.com |
| React Flow (@xyflow/react) | Open source | MIT | alta: @xyflow/react 13.1.0 (2026-12-10); ~39,4k estrellas. Paquete antiguo 'reactflow' quedó en 11.11.4 (2024). | Gratis (MIT); suscripción Pro opcional (no verificada). | 5/5 | Layout automático de grafos requiere librería extra (p. ej. dagre/elk); Tutoriales viejos usan el paquete 'reactflow' obsoleto | https://reactflow.dev |
| Recharts | Open source | MIT | alta: v3.11.3 (2026-11-29); ~27,9k estrellas. | Gratis. | 4/5 | Menos flexible que D3 para visualizaciones a medida; Ninguno relevante | https://recharts.org |

#### Backend / API

API que expone ingesta, ejecuciones de agentes y stream de eventos (SSE/WebSocket) al dashboard.

| Opción | Tipo | Licencia | Madurez | Costo | Ajuste | Riesgos | Enlace |
|---|---|---|---|---|---|---|---|
| FastAPI | Open source | MIT | alta: v0.168.3 (2026-12-17); ~105,5k estrellas. | Gratis. | 5/5 | Requiere Python >=3.11; Versionado aún 0.x; Ninguno relevante: mismo lenguaje que agentes y parsing | https://fastapi.tiangolo.com |
| Hono (TypeScript) | Open source | MIT | alta: v5.0.3 (2026-12-14); ~33k estrellas. | Gratis. | 2/5 | Divide el stack en dos lenguajes (agentes en Python); v5 recién publicada: ejemplos aún de v4 | https://hono.dev |
| Express (TypeScript/JS) | Open source | MIT | alta: v5.3.0 (2026-10-09); ~70k estrellas. | Gratis. | 2/5 | Divide el stack en dos lenguajes; Ninguno relevante | https://expressjs.com |
| Django | Open source | BSD-3-Clause | alta: v6.1.4 (2026-12-02); ~90k estrellas. | Gratis. | 2/5 | Requiere Python >=3.12; Más estructura de la necesaria para una API de demo; Async/streaming menos directo que FastAPI | https://www.djangoproject.com |

#### Testing

Proteger contratos JSON entre agentes y asegurar que la demo no se rompa en vivo.

| Opción | Tipo | Licencia | Madurez | Costo | Ajuste | Riesgos | Enlace |
|---|---|---|---|---|---|---|---|
| pytest | Open source | MIT | alta: v9.2.0 (2026-10-27); ~14,9k estrellas. | Gratis. | 5/5 | Tests con LLM real son lentos/no deterministas: usar fixtures grabadas; Ninguno relevante | https://docs.pytest.org |
| Vitest | Open source | MIT | alta: v5.1.2 (2026-11-25); ~17,6k estrellas. | Gratis. | 4/5 | Solo frontend; Ninguno relevante | https://vitest.dev |
| Playwright | Open source | Apache-2.0 | alta: @playwright/test 1.66.1 (2026-12-17); ~103k estrellas. | Gratis. | 3/5 | Tests E2E lentos de escribir; Descarga de navegadores con wifi del evento | https://playwright.dev |

#### Despliegue

Correr la demo de forma reproducible y, si conviene, publicar un enlace para el jurado.

| Opción | Tipo | Licencia | Madurez | Costo | Ajuste | Riesgos | Enlace |
|---|---|---|---|---|---|---|---|
| Docker Compose (local) | Open source | Apache-2.0 (Compose); Docker Desktop con licencia comercial propia | alta: Compose v5.8.1 (2026-11-27); ~39k estrellas. | Gratis. Docker Desktop gratis solo para empresas < 250 empleados Y < USD 10M de ingresos, uso personal, educación y OSS no comercial; Docker Engine en Linux sin cambios de licencia. | 5/5 | Demo depende de la laptop del presentador; Imágenes pesadas (modelos OCR/embeddings): construir antes del evento | https://docs.docker.com/compose/ |
| Vercel Hobby | Freemium | Propietario (servicio) | alta: Doc Hobby actualizada 2026-11-12; Fair Use 2026-12-15. | Gratis: 100 GB Fast Data Transfer, 1M invocaciones, 4 h Active CPU, 360 GB-h memoria/mes; si se excede, pausa hasta 30 días. | 3/5 | Términos (§4): Hobby solo para uso personal o NO comercial; Funciones de 300 s máx.: no apto para corridas largas de agentes en Python; Proyecto de equipo/empresa puede violar la cláusula no comercial | https://vercel.com/docs/plans/hobby |
| Render (free) | Freemium | Propietario (servicio) | alta: Documentación de free tier vigente (consultada 2026-12-18). | Web services gratis: se duermen tras 15 min sin tráfico (~1 min en despertar), 750 h/mes por workspace. Postgres gratis 1 GB que EXPIRA a los 30 días (+14 días de gracia). | 3/5 | Sin disco persistente ni shell; Un Postgres gratis por workspace, sin backups; Cold start de ~1 min frente al jurado: precalentar | https://render.com/docs/free |
| Railway | Freemium | Propietario (servicio) | alta: Página de precios vigente (consultada 2026-12-18). | Plan Free $0 con USD 5 de crédito/mes sin tarjeta: 1 proyecto, hasta 3 servicios, contenedores duermen tras 5-10 min sin tráfico saliente. Trial 30 días con USD 5 únicos (2 vCPU/1 GB). Hobby USD 5/mes. | 3/5 | 0,5 GB RAM no alcanza para modelos locales; Créditos pueden agotarse si los agentes corren en bucle | https://railway.com/pricing |


<!-- AUTOGEN:stack:end -->
