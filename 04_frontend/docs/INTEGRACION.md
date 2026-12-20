# GroundZero · Integración de entregas

El frontend funciona sin servidor de datos. Los adjuntos, la generación y la revisión tienen un adaptador HTTP opcional en `src/deliveries/client.js`. Si la API de GroundZero responde (`VITE_DOMINO_API_URL`), la cartera, los casos y los avisos vienen del espacio de trabajo del agente; ver [Conexión con los agentes](../README.md#conexión-con-los-agentes). Las versiones, los borradores, las entregas y el historial siguen en el navegador. El inicio de sesión es simulado.

## Prueba rápida

Usa Node 22.12 o posterior. Ejecuta `npm ci`, `node --test` y `npm run dev`. Para comprobar los paquetes finales, ejecuta `npm run build` y `npm run preview`. Usa archivos ficticios.

1. En Edificio Providencia abre **Generación de documentos → Gestión interna → Informe ejecutivo**. Quita el destinatario, crea el caso de faltantes, vuelve desde el caso y completa el destinatario. Debe cerrarse ese mismo caso.
2. Genera el borrador. Comprueba la vista previa y confirma la revisión con un nombre. Descarga el ZIP con PDF, DOCX y XLSX. Cambia la descripción de la obra desde Resumen y guarda una nueva versión. La entrega anterior debe quedar desactualizada y pedir una nueva revisión.
3. En **Licitaciones → Oferta de construcción** usa 12000000 y 12100000 CLP, y 90 y 95 días. Revisa las dos discrepancias. Corrige solo las que correspondan tras revisar las fuentes. Los archivos PDF y Excel se comparan a partir de cifras transcritas y su extensión. El prototipo no extrae los valores.
4. En **Municipalidades** elige permiso inicial o modificación según el estado real del proyecto. En una modificación agrega un cambio respecto del permiso, con su lámina y revisión. Las sugerencias por diferencia de nombres solo ayudan a buscar cambios.
5. En **Mandantes → Solicitud de cambio** completa los campos y agrega un respaldo. Revisa el archivo, marca la casilla y genera el documento. Prueba el ZIP con y sin originales. Los anexos solo se incluyen al seleccionar esa opción.

## Contrato HTTP propuesto · versión 1

En desarrollo, agrega `VITE_ENTREGAS_API=/api` a `.env.local` y reinicia Vite con un proxy que atienda esa ruta, o configura la URL de un backend de prueba con CORS adecuado. En la compilación Vite fija esta variable. Si se omite, se usa IndexedDB sin transmitir archivos. No incluyas secretos en variables VITE. Cambiar de entorno requiere adjuntar otra vez los originales.

Todas las rutas de la tabla parten de `{VITE_ENTREGAS_API}/projects/{projectId}`. Los identificadores son cadenas. El asistente asigna un UUID antes de subir los originales de una obra nueva. El servidor debe contemplar la reserva de ese ID o integrarse con la creación de proyecto antes de habilitar la carga. Para la obra de ejemplo el ID es `p01`.

| Método y ruta | Entrada | Respuesta de éxito |
| --- | --- | --- |
| POST /files | multipart/form-data, campo file con un original | JSON con id de archivo único y estable |
| GET /files/{id} | ID del archivo de esta obra | Binario original con igual número de bytes |
| POST /deliveries/generate | JSON con schema, draft, template y source | JSON con token de revisión y sections |
| POST /deliveries/review | JSON con token y approval | 200 o 204 tras registrar la revisión |

El cliente no simula éxito local ante errores HTTP. Valida la forma de la respuesta de generación antes de pasar a revisión. La sección de anexos y la carátula se construyen en el cliente. El servidor devuelve el cuerpo completo como pares de texto. Ejemplo de respuesta de generación y petición de revisión, respectivamente.

```json
{"token":"rev-prueba-7","sections":[["Alcance","Revisión de los planos de la obra."],["Conclusión","Pendiente de decisión del mandante."]]}
```

```json
{"token":"rev-prueba-7","approval":{"by":"Oficina técnica","at":1797609600000}}
```

- `schema` vale 1. Las fechas son milisegundos Unix. `draft` se origina en `newDelivery` y contiene id, project, type, version de obra, revision previa, to, scope, values, note, changes, extra, evidence y metadatos del flujo. El número de la nueva revisión es revision + 1.
- `template` proviene de `src/deliveries/catalog.js`. Incluye id, group, title, detail, form, fields y checks. Los identificadores de grupo son dom, bid, owner y team. El servidor debe mantener su propia versión de las reglas.
- `evidence` está indexado por la clave del requisito. Cada entrada contiene file con id, name, size y remote, checked y ref opcional, o skip y reason para excepciones justificadas. Los controles de respaldo obligatorios de la demo se definen en el catálogo. No equivalen a un dictamen sobre requisitos legales.
- `source` contiene version, name, location, base, files y rows. Incluye filas de evaluación únicamente para informes internos. Para entregas externas revisar también el texto libre y los originales antes de compartir. Los nombres de archivos de source.files son referencias internas y no se exportan automáticamente.
- `src/deliveries/engine.js` concentra controles, comparación de fuentes, generación local y cambios de estado. `files.js` genera las descargas en el navegador. `tests/deliveries.test.js` contiene ejemplos de preparación para las 18 plantillas.

## Estado y límites de la demo

El estado se guarda con claves gb.demo.portfolio, gb.demo.cases, gb.demo.notifications y gb.demo.deliveries. La base IndexedDB groundzero-files conserva los originales por proyecto e ID. Al quitar un adjunto se desvincula su referencia. El almacenamiento local no implementa purga de originales ni sincronización entre equipos. Usa el borrado de datos del sitio únicamente si deseas eliminar toda la información local de esa instalación.

Cada caso documental se enlaza mediante deliveryId. Completar los controles lo resuelve. Si reaparece una inconsistencia al editar, se reabre. Estos casos se muestran aparte en el informe y quedan fuera de las sumas de costo y plazo. El cambio de versión o de filas de origen relevantes bloquea la descarga y la confirmación. Al actualizar, se conserva el historial de fechas y responsables y se exige volver a revisar los respaldos. El historial no almacena los binarios de informes anteriores.

Antes de operar con datos reales, integrar autenticación y permisos por proyecto, persistencia de expedientes y casos, comprobación de archivos, lectura con referencias a página o celda, control de versiones concurrentes y auditoría. Validar de nuevo las reglas y el acceso a cada original en el servidor. Vincular el token al usuario, obra, versión, requisitos y contenido exactos. Rechazar revisiones obsoletas y tratar reintentos de forma idempotente. La revisión interna no firma ni ingresa documentos ante la DOM, Mercado Público u otro destinatario.

Las listas son guías iniciales. Confirmar el formulario vigente, las firmas, las bases y sus aclaraciones para cada trámite. Consulta [las referencias chilenas](GroundZero-expedientes-Chile.md).
