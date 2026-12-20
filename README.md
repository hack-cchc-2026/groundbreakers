<img src=".github/banner.jpg" alt="GroundZero" width="100%">

<p align="center"><b>Un equipo de asistentes de inteligencia artificial que revisa un proyecto de construcción mientras se diseña, para encontrar los errores antes de que se conviertan en retrasos y sobrecostos.</b></p>

<p align="center">Equipo Groundbreakers · La Hack 2026 CChC · Track 01, <i>Agentes para el desarrollo del proyecto</i></p>

<p align="center">
  <a href="https://groundzero-cchc.vercel.app"><b>Probar la app</b></a> ·
  <a href="#el-problema">El problema</a> ·
  <a href="#la-solución">La solución</a> ·
  <a href="#un-ejemplo-el-edificio-de-providencia">Un ejemplo</a> ·
  <a href="#qué-está-construido">Qué está construido</a> ·
  <a href="DOCUMENTACION_TECNICA.md">Documentación técnica</a>
</p>

> **En pocas palabras.** Un proyecto de construcción vive repartido en decenas de planos, planillas y presupuestos que rara vez coinciden entre sí. GroundZero los lee, los ordena en una sola ficha y pone a revisarla a un equipo de asistentes, cada uno experto en un tema: normativa, ingeniería, costos, plazos, obras parecidas y mercado. Cuando algo no calza, avisa por correo, explica de dónde sacó cada dato y propone qué hacer. La decisión final siempre la toma una persona.

---

## El problema

### 2016 · Hospital Militar de La Reina

El 30 de agosto de 2016, la Corte Suprema condenó al Estado de Chile a pagar **251.824,49 UF**, más de **6.600 millones de pesos**, por los sobrecostos de la construcción del Hospital Militar de La Reina.

¿La razón? Cambios tardíos en el diseño, planos que no coincidían entre sí y falta de coordinación entre especialidades. El proyecto acumuló **781 presupuestos** por modificaciones, y su plazo creció un **69 %**: **586 días más** de construcción.

### Hoy · 65.000 viviendas

Diez años después del fallo, cumplir los plazos sigue siendo difícil. La Cámara Chilena de la Construcción advierte que cerca de **65.000 viviendas** en todo Chile podrían verse afectadas si no se extienden los plazos de los permisos de edificación vigentes.

### Lo que se repite

Gran parte de los retrasos nace en la etapa de diseño. Muchos proyectos piden su permiso con errores normativos y son rechazados, y muchas demoras en obra se podrían evitar con un mejor diseño. Los errores de norma, los choques entre especialidades y las diferencias entre documentos se descubren cuando arreglarlos ya es caro.

### A quién le duele

A la **oficina técnica** de la constructora y al **coordinador del proyecto**. Cuando el mandante (el cliente que encarga la obra) pide un cambio, tienen pocos días para decidir qué ofrecer, a qué precio y en qué plazo. Para responder revisan a mano planos, planillas, presupuestos, cronogramas y aclaraciones repartidos en muchos archivos y versiones.

En esa revisión basta un dato que falte para cambiar la decisión:

- Si falta una medida del alcantarillado, una partida queda sin precio y el costo del cambio sale incompleto.
- Si se cierra una calle cerca de la obra, los camiones pueden no llegar y una alternativa que parecía buena deja de servir.
- Si cambia una norma o la versión de un plano, las cuentas que ya estaban hechas dejan de valer.

Cada error descubierto tarde abre otra ronda de revisiones. Si aparece después de comprometer un precio o una fecha, la constructora lo paga en dinero, en tiempo o en conflictos con su cliente.

**¿Y si pudiéramos detectar estos problemas antes de que se conviertan en retrasos y sobrecostos?**

## La solución

GroundZero es un sistema de asistentes de inteligencia artificial, llamados **agentes**, que revisa el proyecto de forma continua mientras se diseña y se construye.

1. **Se crea el proyecto** en la web, con su ubicación y la carpeta de OneDrive o Google Drive donde trabaja el equipo.
2. **GroundZero lee los documentos** (PDF y Excel) y arma una ficha del proyecto: pisos, superficies, zona, plazo, costo. Cada dato recuerda de qué archivo y página salió.
3. **Los agentes revisan la ficha.** Cada uno mira su especialidad y anota lo que no cumple, lo que no coincide entre documentos y lo que falta para decidir.
4. **El equipo recibe el diagnóstico por correo**, archivo por archivo, con lo que hay que corregir y dónde.
5. **Ante un cambio, compara alternativas.** Calcula el costo, el plazo y la ganancia de cada opción, y descarta las que la norma no permite.
6. **La persona decide.** La oficina técnica revisa la evidencia, pide aclaraciones y aprueba la alternativa que llevará al cliente. Las versiones anteriores nunca se pierden.
7. **Sigue atento.** Cada documento nuevo o aviso externo, como el cierre de una calle, hace que se revise de nuevo lo afectado.

**Qué conseguimos:** menos tiempo revisando que cada actualización del proyecto sea coherente, menos permisos rechazados y menos imprevistos en la obra.

### El equipo de agentes

<p align="center"><img src=".github/agentes.gif" alt="El orquestador recibe un cambio de diseño, lo reparte entre seis agentes que trabajan en paralelo, junta sus resultados en un informe y la persona decide si lo aprueba o pide otra propuesta." width="720"></p>

<p align="center"><i>Un cambio de diseño en el caso simulado de Providencia: el orquestador reparte el trabajo, los seis agentes lo revisan en paralelo y el coordinador decide con el informe.</i></p>

Funcionan como una oficina técnica en pequeño, donde cada integrante sabe de un tema:

| Agente | Qué revisa, en simple |
|---|---|
| **Normativa** | Si el edificio respeta la altura, los pisos y la superficie que permite la zona donde está. |
| **Ingeniería** | Si están todas las especialidades (estructura, sanitario, eléctrico…) y qué hay que volver a revisar cuando algo cambia. |
| **Costos** | Cuánto cuesta cada alternativa y cuánta ganancia le queda a la constructora. |
| **Plazos** | Si la obra alcanza a terminarse en el tiempo que pide el cliente. |
| **Match** | Busca obras anteriores parecidas y cuenta qué problemas tuvieron, para no repetirlos. |
| **Mercado** | Mira los edificios y precios de venta del barrio para saber si el proyecto tiene sentido comercial. |

Cuando hay que elegir entre varias alternativas, los agentes se sientan en una **mesa de discusión**: cada uno da su opinión desde su especialidad y el sistema recomienda la opción que cumple todo y deja más ganancia.

### Cuatro reglas de diseño

- **Las cuentas las hace una calculadora, no la inteligencia artificial.** Áreas, costos, plazos y ganancias se calculan siempre con las mismas fórmulas. La inteligencia artificial solo lee, explica y redacta, y el sistema revisa que cada número que escribe venga de un cálculo real.
- **Cada dato con su fuente.** La oficina técnica tiene que poder defender cada número frente al cliente o la municipalidad, así que todo dato muestra de dónde salió.
- **Si no sabe, lo dice.** Cuando falta información, el sistema la marca como pendiente en vez de suponer que todo está bien.
- **La persona decide.** El sistema propone y muestra su evidencia; la responsabilidad técnica sigue siendo del profesional.

## Un ejemplo: el edificio de Providencia

Para la demostración usamos un caso inventado pero realista.

Una constructora tiene aprobado un edificio de **4 pisos** en Providencia. El cliente pide sumar **800 m²** con un plazo máximo de **8 semanas**. El precio de venta está fijo y la constructora necesita ganar al menos un **15 %**.

GroundZero compara cuatro formas de hacerlo:

| Alternativa | Qué propone | Resultado |
|---|---|---|
| A | Dos pisos más | ❌ Se pasa de la altura máxima que permite la zona |
| **B** | **Un piso más y plantas más grandes** | ✅ **Cumple la norma, el plazo y la ganancia mínima** |
| C | Redistribuir el interior | ❌ No suma los 800 m² que pide el cliente |
| D | Ampliar hacia los lados | ❌ Se pasa del plazo y del costo |

Después llega un aviso: **la municipalidad cerrará la calle de acceso** justo en las semanas en que llegan los materiales. GroundZero recalcula todo y propone adelantar la compra y el almacenamiento de materiales. El resultado depende de cuánto cobre el proveedor por guardarlos: con 300 UF la ganancia queda en 15,24 %, justo sobre el mínimo; con 400 UF baja a 14,76 % y ya no conviene. La oficina técnica ve los números y decide.

## Qué está construido

| Parte de la propuesta | Estado | Cómo funciona hoy |
|---|---|---|
| Crear un proyecto desde sus archivos | ✅ Listo | Se suben los PDF y Excel, el sistema propone la ficha y la persona la valida. |
| Importar desde OneDrive y Google Drive | ✅ Listo | Se eligen varios archivos a la vez. En la versión publicada falta activar las cuentas del equipo. |
| Revisión normativa | ✅ Listo | Altura, pisos y superficie contra lo que permite la zona. |
| Diferencias entre documentos | ✅ Listo | Si dos archivos dicen cosas distintas, el sistema lo marca. |
| Coordinación entre especialidades | ✅ Listo | Indica qué especialidades faltan y qué hay que revisar ante un cambio. |
| Diagnóstico por correo | ✅ Listo | Cada archivo subido y cada caso revisado generan un correo al equipo. |
| Seguimiento continuo | ✅ Listo | Cada documento nuevo crea una versión y se revisa de nuevo. Un presupuesto en Google Drive se vigila y, si cambia, se actualizan el costo y la ganancia. |
| Comparar alternativas y mesa de agentes | ✅ Listo | Compara opciones, recomienda una y deja la decisión a la persona. |
| Geotecnia (suelo y excavación) | 🟡 En parte | Informa el estado de la excavación; falta usar un estudio de suelos. |
| Cambios sugeridos con un clic | 🟡 En parte | Los cambios se aplican con un clic sobre la ficha y se pueden deshacer. Falta aplicarlos dentro del Word, PDF o Excel original. |
| Informe con nivel de madurez del proyecto | ⏳ Pendiente | Hoy hay informes por agente, sin una nota general de madurez. |

### Las pruebas

Todo lo construido se comprueba automáticamente. La corrida del 19 de diciembre de 2026 pasó completa:

- **147 pruebas** del servidor y los agentes.
- **56 de 56** casos del asistente de inteligencia artificial, repetidos con respuestas grabadas para que den siempre lo mismo.
- **6 de 6** expedientes de prueba, con 54 documentos PDF leídos de principio a fin.
- **87 pruebas** de la aplicación web.

El detalle está en la [documentación técnica](DOCUMENTACION_TECNICA.md#pruebas-y-evidencia) y en [06_pruebas](06_pruebas/README.md).

## Las cinco preguntas del desafío

Las bases piden que cada solución responda estas preguntas (Anexo 1).

| Pregunta | Respuesta |
|---|---|
| **¿Quién es su dueño?** | La oficina técnica de la constructora, en particular el coordinador del proyecto o el equipo que prepara las propuestas. |
| **¿Cuándo actúa?** | Cuando se sube o cambia un documento, cuando se registra un caso, cuando llega un aviso externo y cuando el cliente pide un cambio. |
| **¿Hasta dónde llega sola?** | Lee, cruza información, calcula, detecta problemas, propone alternativas y redacta borradores. Solo cambia la ficha por su cuenta cuando la opción no tiene ninguna objeción. No aprueba alternativas, no modifica planos y no contacta proveedores sin permiso. |
| **¿Cómo se corrige?** | Cada hallazgo muestra su fuente y la persona puede corregir cualquier dato, que queda guardado como una versión nueva. Si alguien reporta un error del sistema, este explica en qué se equivocó, deshace el cambio y aprende: la próxima vez pide confirmación antes de hacerlo. |
| **¿Qué necesita para funcionar en una empresa real?** | Acceso a la carpeta del proyecto, la normativa de sus comunas, un historial de obras anteriores, la lista de destinatarios de correo y las cuentas de los servicios de inteligencia artificial. También un piloto que compare sus alertas y tiempos con una revisión hecha a mano. |

## Cómo leer este repositorio frente a la rúbrica

Rúbrica de selección de finalistas, según las [bases del concurso](https://cdn.prod.website-files.com/66e838bf0c96df9e55a46891/6b2448a067a3d05424be0bc5_v4%20Bases%20Generales%20Hack%20CChC%202026.pdf). Cada criterio se califica de 1 a 7.

| Criterio | Peso | Dónde verlo |
|---|---:|---|
| Pertinencia frente al desafío | 25 % | [El problema](#el-problema), [las cinco preguntas](#las-cinco-preguntas-del-desafío) y el [contexto del Track 01](01_contexto/). |
| Avance construido durante la hackathon | 30 % | La declaración de trabajo previo fue «No hay trabajo previo» y el primer commit del equipo es del 18 de diciembre. La evidencia está en la [app publicada](https://groundzero-cchc.vercel.app), en [qué está construido](#qué-está-construido) y en [las pruebas](#las-pruebas). |
| Calidad de las decisiones técnicas | 25 % | [Cuatro reglas de diseño](#cuatro-reglas-de-diseño), la [documentación técnica](DOCUMENTACION_TECNICA.md) y el [registro de decisiones](02_planificacion/DECISIONS.md). |
| Valor de uso y experiencia | 20 % | [La solución](#la-solución), [el ejemplo de Providencia](#un-ejemplo-el-edificio-de-providencia) y [las cinco preguntas](#las-cinco-preguntas-del-desafío). |

En la final, los pesos son: demostración funcional 30 %, pertinencia e impacto 25 %, decisiones técnicas 25 % y claridad de la presentación 20 %.

## Cómo probarlo

- **En línea:** abre [groundzero-cchc.vercel.app](https://groundzero-cchc.vercel.app). Funciona en modo demostración y guarda los proyectos en tu navegador.
- **En tu computador:** las instrucciones están en la [documentación técnica](DOCUMENTACION_TECNICA.md#cómo-ejecutarlo). La demostración funciona sin internet ni claves, con respuestas grabadas.

## Qué viene

- Un informe con el **nivel de madurez** del proyecto, enviado al coordinador por Gmail.
- Aplicar o rechazar con un clic los cambios sugeridos **dentro del Word, PDF o Excel** original.
- Activar la importación desde OneDrive y Google Drive en la versión publicada.
- Datos de más comunas. Hoy cubre Providencia, Ñuñoa y Las Condes, y marca como inventados los datos que no se encontraron.
- Unir la demostración guiada con el espacio de proyectos.
- Usar estudios de suelos para la revisión geotécnica y leer documentos escaneados.
- Un piloto con una constructora para medir si las alertas aciertan y cuánto tiempo ahorran frente a una revisión a mano.

La zona del terreno de Providencia es un supuesto de la simulación. En un proyecto real se confirma con el plano, la normativa y el certificado de informaciones previas de la municipalidad.

## Glosario

| Término | Qué significa |
|---|---|
| **Agente** | Un asistente de inteligencia artificial que se encarga de una tarea o especialidad. |
| **Oficina técnica** | El equipo de la constructora que estudia el proyecto, sus costos y sus plazos. |
| **Mandante** | El cliente que encarga la obra. |
| **Ficha del proyecto** | El resumen ordenado de los datos del proyecto que arma GroundZero, con la fuente de cada dato. |
| **Versión** | Cada vez que cambia la ficha se guarda una copia nueva; las anteriores no se borran. |
| **Margen** | La ganancia de la constructora: lo que queda del precio después de pagar los costos. |
| **Acopio** | Comprar y guardar materiales antes de que se necesiten en la obra. |
| **Discrepancia** | Una diferencia entre documentos o un incumplimiento de la norma. |
| **Especialidades** | Las disciplinas de un proyecto: arquitectura, estructura, sanitario, eléctrico y otras. |

## Estructura del repositorio

Las carpetas están numeradas en el orden en que conviene leerlas, del problema al código:

| Carpeta | Qué hay |
|---|---|
| [`01_contexto/`](01_contexto/) | El problema: bases del desafío, contexto del caso y ficha de postulación. |
| [`02_planificacion/`](02_planificacion/) | Cómo se organizó el equipo: tareas, plan, decisiones y arquitectura. |
| [`03_backend/`](03_backend/README.md) | El servidor y los agentes. |
| [`04_frontend/`](04_frontend/README.md) | La aplicación web. |
| [`05_datos/`](05_datos/README.md) | Los datos de la demostración, todos inventados o simulados. |
| [`06_pruebas/`](06_pruebas/README.md) | Cómo comprobar que todo funciona. |
| [`DOCUMENTACION_TECNICA.md`](DOCUMENTACION_TECNICA.md) | Arquitectura, agentes, API, instalación y pruebas en detalle. |

## Componentes y servicios externos

Declarados según las bases del concurso:

- **Servidor:** Python, FastAPI, pypdf, openpyxl, psycopg y el protocolo AG-UI.
- **Aplicación web:** React, Vite, Three.js, lucide-react, jsPDF, docx, write-excel-file y MSAL.
- **Modelos de lenguaje:** Mistral y OpenRouter.
- **Infraestructura:** Vercel (aplicación y función de Python), Neon Postgres (base de conocimiento) y Gmail (correo).
- **Selección de archivos:** Google Picker para Drive y Microsoft Graph para OneDrive.
- **Desarrollo:** el equipo usó asistentes de programación con IA y responde por las decisiones técnicas de lo que presenta.

## Equipo

| Persona | Rol |
|---|---|
| Luis | Aplicación web, experiencia de uso y orquestación |
| Vicente | Servidor, integración, agente con modelos de lenguaje, correo y publicación |
| Camilo | Datos, lectura de documentos y agentes de cada especialidad |
| Javier | Investigación, evidencia y presentación |

El reparto completo de tareas está en [ORGANIZACION.md](02_planificacion/ORGANIZACION.md).

## Fuentes

- Poder Judicial. [Corte Suprema condena al Estado a pagar 251.824,49 UF por sobrecostos del Hospital Militar](https://www.pjud.cl/prensa-y-comunicaciones/noticias-del-poder-judicial/145402), agosto de 2016.
- Mediabanco. [Reseña del fallo sobre el Hospital Militar de La Reina](https://www.mediabanco.com/?p=39765).
- Documento sobre las modificaciones del Hospital Militar de La Reina, publicado en es.scribd.com.
- Cámara Chilena de la Construcción. *Acceso a la Vivienda*.
- Radio Agricultura. [CChC entrega sus propuestas para enfrentar el déficit habitacional](https://www.radioagricultura.cl/noticias/nacional/deficit-habitacional-cchc-entrega-sus-propuestas-para-enfrentar-la-crisis_20260128/), 28 de enero de 2026.
- Minvu. [Gobierno firma nueva prórroga en la vigencia de permisos de construcción por doce meses](https://www.minvu.gob.cl/noticia/gobierno-firma-nueva-prorroga-en-la-vigencia-de-permisos-de-construccion-por-doce-meses-adicionales/), 18 de febrero de 2026.
