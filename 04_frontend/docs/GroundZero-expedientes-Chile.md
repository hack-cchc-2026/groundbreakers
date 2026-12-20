# GroundZero | Expedientes de construcción en Chile

**Guía de producto y plantillas de trabajo · 19 de diciembre de 2026**

## Qué conviene automatizar primero

Empezaría por el control de documentos antes de presentar una oferta y por el registro de cambios de una ampliación ante la Dirección de Obras Municipales (DOM). Ambos aprovechan el historial de versiones. El usuario elige a quién presentará los antecedentes y qué trámite está preparando. La aplicación muestra los requisitos iniciales. El equipo vincula cada respaldo y puede abrir un caso si falta algo o hay una contradicción.

El informe general actual sirve para decisiones internas. En una entrega externa incluiría solo lo solicitado por el destinatario. Mantendría fuera los márgenes internos, las discusiones de alternativas y los datos personales que no hagan falta.

El prototipo conserva los originales nuevos en el navegador. Los adjuntos antiguos y de ejemplo son referencias por nombre. Para revisar su contenido habría que incorporar lectura de archivos y vincular cada dato con su documento, página o celda y versión. Una casilla marcada en GroundZero no acredita una autorización municipal.

## 1. Elegir el expediente

| Destino y ocasión | Documentos que conviene preparar | Qué puede adelantar el sistema | Qué debe aportar o validar el equipo |
|---|---|---|---|
| Licitación de diseño | Metodología, etapas, equipo, experiencia y cronograma, de acuerdo con las bases [1] | Borrador del plan de trabajo y preselección de proyectos comparables | Profesionales disponibles, experiencia admisible y certificados auténticos |
| Licitación de obra | Antecedentes administrativos, oferta técnica y económica según cada llamado [2] | Índice de anexos, detección de faltantes y cruces entre programa, flujo y oferta | Formularios obligatorios, cubicaciones, rendimientos, precios, acreditaciones, garantías y firmas que exijan las bases |
| DOM, permiso inicial para una ampliación mayor de 100 m² | Solicitud 2-3.2, índice de documentos y planos, antecedentes del predio, cuadro de superficies y demás respaldos aplicables [3–5] | Prellenar lo acreditado, cotejar superficies, preparar índice y advertir faltantes | Propietario, arquitecto, datos del predio, planos, certificados, proyectos de especialidades y revisores según proceda |
| DOM, modificación de un permiso de ampliación mayor de 100 m² | Solicitud 2-5.2, modificaciones por plano, inventario de altas, reemplazos y bajas, superficies y respaldos [6] | Comparar el expediente autorizado con la nueva entrega y preparar los listados | Permiso y resoluciones de referencia, cambios comprobados, responsables, firmas y documentos técnicos |
| DOM, observaciones recibidas | Respuesta propuesta por punto del acta [7] | Crear un caso por observación, asignar responsable y enlazar la corrección con la lámina | Acta real, corrección efectiva, plazo aplicable y respuesta profesional. La tabla es una herramienta interna |
| DOM, recepción definitiva de esa ampliación | Solicitud 2-7.2, informe del arquitecto, antecedentes de permisos y modificaciones, declaraciones y certificados aplicables [8] | Inventariar evidencias, armar el historial y detectar versiones incompatibles | Comprobar en terreno lo ejecutado y obtener los informes, declaraciones y certificados de quienes corresponda |
| Mandante o comité interno | Minuta de decisión y solicitud de cambio según contrato | Comparar alternativas, costo incremental, días netos, riesgos y decisiones | Autoridad para aprobar, alcance contractual y evidencia del efecto. Es una propuesta de gestión |

La lista es orientativa. La comuna, el destino, el trámite y las características de la obra determinan los antecedentes aplicables. Comprobar el formulario vigente, la normativa y las instrucciones de la DOM. Para cada oferta revisar las bases administrativas y técnicas, los anexos y las aclaraciones o modificaciones oficiales. Los dos procesos citados son ejemplos, no exigencias generales.

## 2. Demostración con Edificio Providencia

El caso ficticio estudia agregar 800 m². Primero hay que establecer si se está pidiendo un permiso para esa ampliación o si se modifica una ampliación ya autorizada. Tener una versión 3 en la aplicación no demuestra que exista un permiso anterior para ese proyecto.

- **Permiso inicial.** Si corresponde a una ampliación mayor a 100 m², usar la solicitud 2-3.2 como guía. Comprobar el Certificado de Informaciones Previas (CIP), el rol, los profesionales, los planos, las superficies y la factibilidad sanitaria, entre otros antecedentes. Revisar si aplican accesibilidad, cálculo estructural, revisores o mitigación vial [5].
- **Modificación.** Si ya hay un permiso de ampliación que corresponde modificar por la vía 2-5.2, tomar como base el expediente autorizado. Registrar los cambios en cada lámina y en el índice, junto con las firmas que exige el formulario [6].
- **Cambio exclusivamente logístico.** Si se cierra el acceso de camiones y se adelanta el despacho, revisar cronograma y presupuesto. Un cambio de plazo interno por sí solo no demuestra que se haya modificado un plano autorizado.
- **Ejemplo de oferta.** Si una nueva propuesta ofrece siete semanas y el programa aún muestra seis, abrir un caso con las dos referencias. El equipo debe aclarar el desfase antes de exportar. Esta inconsistencia es ilustrativa.

## 3. Plantilla para preparar una oferta

**Proceso** [ID] · **Mandante** [nombre] · **Cierre** [fecha y hora] · **Última aclaración revisada** [número y fecha]

Ejemplo basado en la licitación de Catemu 4280-20-LR24 [2]. Reemplazar estas filas por los requisitos del llamado elegido. Los estados de abajo son ilustrativos.

| Referencia | Control | Evidencia | Responsable sugerido | Estado de ejemplo |
|---|---|---|---|---|
| Administrativos | Revisar los formatos y la vigencia de las acreditaciones del oferente | [anexo, archivo, página y firma] | Administración | Por revisar |
| Técnicos | Detallar equipo, organización y recursos de obra | [organigrama y respaldo] | Jefe de proyecto | Por revisar |
| Programa | Cotejar partidas, plazos, ruta crítica y avance con F5 y F6 | [programa y flujo] | Planificación | Por revisar |
| Análisis de precios unitarios | Revisar cantidades, rendimientos y costos por partida | [ítem y hoja de cálculo] | Presupuestos | Por revisar |
| F5 | Presupuesto en PDF y Excel. Comparar partidas, fórmulas y total en pesos | [PDF adjunto, Excel pendiente] | Presupuestos | Falta respaldo |
| F6 | Contrastar estados de pago mensuales y avance con la carta Gantt | [planilla y mes] | Finanzas | Por revisar |

**Prueba de aceptación para el prototipo.** Adjuntar solamente el PDF de F5. La aplicación debería citar el requisito de Catemu, pedir el Excel y crear un caso. Al adjuntar la planilla, debería contrastar el contenido antes de marcar el control como revisado. No inferir la admisibilidad final de una oferta a partir de este control.

## 4. Plantilla para modificaciones ante la DOM

**Comuna** [comuna] · **Permiso** [número y fecha] · **Expediente autorizado** [referencia] · **Propuesta** [versión y fecha]

Usar A para agregar, R para reemplazar y E para eliminar. El ejemplo es ficticio. Verificar la lista del formulario 2-5.2, secciones 8 y 9 [6].

| Tipo y código | Acción | Versión autorizada | Nueva versión | Cambio y respaldo | Firma o revisión pendiente |
|---|---|---|---|---|---|
| Plano ARQ-01 | R | Rev. 1 | Rev. 2 | Cambio de acceso en planta. Verificar circulación y cuadro de superficies | Arquitecto y propietario |
| Documento [código] | [A/R/E] | [referencia] | [referencia] | [describir cambio y caso asociado] | [responsable] |

**Cuadro de superficies para revisión.** Registrar por nivel y destino los m² autorizados, agregados, eliminados y propuestos. Contrastar cada cifra con la lámina que la sustenta. La suma de superficies modeladas no reemplaza la revisión del arquitecto.

## 5. Plantilla para responder observaciones

**Acta** [número y fecha] · **Expediente** [ID] · **Plazo verificado** [fecha y fuente]

| Punto del acta | Observación | Respuesta propuesta | Documento corregido | Responsable | Estado |
|---|---|---|---|---|---|
| [N.º] | [transcribir o citar con página] | [explicar cómo se aclaró o corrigió] | [lámina, revisión y ubicación] | [nombre o rol] | [pendiente, revisada, presentada] |

Preparar un caso por punto. Si una nueva versión reemplaza un documento citado, reabrir los controles vinculados. Distinguir entre revisión interna, presentación y pronunciamiento de la autoridad.

## Fuentes para verificar cada entrega

1. [Mercado Público · Ejemplo de consultoría de arquitectura y especialidades](https://www.mercadopublico.cl/Procurement/Modules/RFB/DetailsAcquisition.aspx?qs=8qQZCHS3toliWVSfT3lh2A%3D%3D). Anexos técnicos de diseño, metodología, profesionales y experiencia.
2. [Mercado Público · Municipalidad de Catemu, 4280-20-LR24](https://www.mercadopublico.cl/Procurement/Modules/RFB/DetailsAcquisition.aspx?qs=DxAfn5vfrsRyEhdpy8aniw%3D%3D). Antecedentes de oferta y criterios de evaluación.
3. [Municipalidad de Providencia · Permiso de edificación](https://www.providencia.cl/provi/municipalidad/servicios/obras-municipales/permiso-de-edificacion). Documentos necesarios.
4. [MINVU · Formularios de obras de edificación](https://www.minvu.gob.cl/elementos-tecnicos/formularios/formularios-de-permisos-de-edificacion/). Selección por tipo de actuación y obra.
5. [MINVU · Solicitud 2-3.2](https://www.minvu.gob.cl/wp-content/uploads/2019/07/FORMULARIO-2-3.2.f.pdf). En especial, datos del predio y sección 9.
6. [MINVU · Solicitud 2-5.2](https://www.minvu.gob.cl/wp-content/uploads/2019/07/FORMULARIO-2-5.2.pdf). Antecedentes y listas de cambios, secciones 8 y 9.
7. [MINVU · Circular DDU 513](https://www.minvu.gob.cl/wp-content/uploads/2019/06/Circular-DDU-513-para-publicar.pdf). Apartado sobre el acta de observaciones.
8. [MINVU · Solicitud 2-7.2](https://www.minvu.gob.cl/wp-content/uploads/2019/07/FORMULARIO-2-7.2..pdf). Antecedentes para recepción, sección 8.
