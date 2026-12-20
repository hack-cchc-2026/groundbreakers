# GroundZero · Acceso y proyectos

Boceto de interfaz en React con Vite y Three.js. Usa Node.js 22.12 o superior.

## Desarrollo local

```sh
npm ci
npm run dev
```

## Conexión con los agentes

Al abrir `/#/proyectos`, la app busca la API en `VITE_DOMINO_API_URL` (por defecto `http://127.0.0.1:8000`). Si responde, entra en modo vivo; si no responde en 2,5 segundos, usa la simulación local descrita más abajo.

```sh
# Terminal 1, desde la raíz del repositorio (modo replay: sin red ni costo)
DEMO_REPLAY=1 make api
# Terminal 2
npm run dev
```

En modo vivo:

- La cartera, la ficha de cada obra y los casos iniciales vienen de `GET /api/workspace`. Los datos de la cartera son simulados (`05_datos/demo/workspace.json`). El costo y el plazo de Edificio Providencia los calcula el agente de dominio Costos y plazos.
- Cada caso nuevo lo revisa el agente (`revisar_caso`: Mistral para lo simple, OpenRouter si hay que escalar). Las cifras se comparan con la herramienta `comparar_cifras`, no con el modelo. Si el agente no responde o no hay respuesta grabada, el informe usa las reglas locales y lo indica.
- Los avisos llegan a una bandeja del servidor. El agente los lee (`clasificar_aviso`) y los publica por `GET /api/workspace/stream` (SSE). La bandeja suelta un aviso cada `WORKSPACE_FEED_SECONDS` segundos (45 por defecto; 0 lo desactiva). «Revisar ahora» y «Simular alertas» piden el siguiente aviso. «Pegar un aviso» agrega un correo o una publicación escritos por ti.
- El botón «Agentes» de la cabecera muestra qué agente trabaja, con qué proveedor y modelo, si la respuesta es grabada o en vivo, y qué agentes de dominio usó.
- `/demo` conserva el recorrido guiado de Providencia conectado a la API.

Siguen siendo locales en ambos modos: el estudio de alternativas de la ampliación, los informes y la generación de documentos. El modo vivo guarda en el navegador con el prefijo `gb.live.` y la simulación con `gb.demo.`. **Estos datos no se sincronizan entre dispositivos ni navegadores.** Si se reinicia la API, la cartera vuelve al estado inicial del dataset.

El código de esta capa está en `src/live/` (`client.js`, `LiveContext.js`, `Activity.jsx`).

## Importar desde Google Drive

El botón aparece en **Nuevo proyecto → Archivos** y en **Archivos de la obra** cuando se configura Google Cloud. El selector admite varios archivos, incluidos PDF y XLSX, y permite combinar archivos de Drive con archivos locales. Importar guarda una copia con el flujo habitual de originales. La extracción de la ficha se realiza en el flujo de ingesta.

1. En un proyecto de Google Cloud del equipo, habilita Google Drive API y Google Picker API. Configura el consentimiento OAuth y agrega las cuentas de prueba si la aplicación está en modo **Pruebas**.
2. Crea un cliente OAuth de tipo **Aplicación web** y una clave de API restringida al origen de GroundZero y a Google Picker API. Agrega el origen exacto de la app a los orígenes de JavaScript autorizados del cliente OAuth, por ejemplo `http://127.0.0.1:5173`. Consulta la [configuración oficial de Google Picker](https://developers.google.com/workspace/drive/picker/guides/web-picker).
3. En `04_frontend/.env.local`, configura estos valores y reinicia Vite. Para un despliegue, deben estar disponibles al compilar.

   ```dotenv
   VITE_GOOGLE_DRIVE_CLIENT_ID=
   VITE_GOOGLE_DRIVE_API_KEY=
   VITE_GOOGLE_DRIVE_PROJECT_NUMBER=
   ```

El número de proyecto es el identificador numérico de Google Cloud. El navegador recibe estas tres variables. El cliente usa un token temporal con el permiso `drive.file` para importar los archivos seleccionados. Usa datos sintéticos para el ensayo y conserva los archivos locales como respaldo sin conexión.

### Sincronizar un presupuesto de Drive

1. Con la API de ingesta en marcha, sube a Drive una copia de `public/ejemplos/ficha-proyecto-ejemplo.xlsx` en formato Excel. Usa datos sintéticos.
2. Importa el XLSX o XLSM al crear la obra o en **Documentos → Archivos de la obra** y guarda. Si una copia anterior carece de identificador remoto, vuelve a importar el archivo desde Drive.
3. En **Documentos → Presupuesto de Google Drive**, pulsa **Vincular** solo si el total del archivo corresponde al costo base de B. Se consulta el archivo de inmediato. Se admite un presupuesto por obra.
4. Cambia `presupuesto_total_uf` en `Ficha!B14` y guarda otra revisión del mismo archivo en Drive. Comprueba la nueva versión, el costo y el margen. Un archivo diferente con el mismo nombre se ignora.

El portafolio consulta las revisiones cada 5 segundos con la sesión de Google activa. El navegador puede demorar los intervalos en segundo plano. La consulta se pausa durante la edición de la ficha o de los adjuntos. Al recargar o vencer el permiso, pulsa **Reconectar Google Drive**. El token solo se mantiene en memoria.

Se usa `/api/ingest/preview` para leer el total en UF de un XLSX o XLSM de hasta 10 MiB. Se leen los valores guardados del libro sin ejecutar macros. Los cambios se guardan en el portafolio de este navegador. El resto de los campos y la aprobación humana se conservan en sus respectivas versiones. Si el total sigue igual, se actualiza el respaldo sin repetir la evaluación. Si falla la lectura se conserva la última versión válida. **Desvincular** detiene la consulta y permite editar el costo manualmente.

### Monitoreo de los documentos del expediente

Los archivos importados desde Drive quedan vinculados. Esto incluye los PDF y los archivos de una carpeta elegida, con sus subcarpetas. Cada uno guarda en `projectFiles[].drive` estos datos: `fileId`, `headRevisionId`, `version`, `modifiedTime`, nombre, carpeta de origen, tipo MIME, SHA-256 y fecha de sincronización. El panel **Google Drive** está en el Resumen y en Documentos. Con **Vincular carpeta o documentos** se asocian archivos a un proyecto existente sin crearlo de nuevo. Si el contenido es idéntico, solo se vincula y no se vuelve a evaluar.

Mientras la app está abierta y hay sesión de Google, GroundZero hace una consulta a la Changes API cada 5 segundos para toda la cartera. El intervalo se cambia con `VITE_GOOGLE_DRIVE_POLL_SECONDS`, con un mínimo de 3. Además, cada minuto revisa completas las carpetas vinculadas. Solo pide metadatos:

- **Sin descarga:** si la revisión cambió pero Drive informa la misma huella SHA-256, no descarga nada ni corre agentes.
- **Contenido nuevo:** descarga solo ese archivo, conserva la versión anterior y actualiza la ficha. Todos los cambios del lote se evalúan una sola vez y se registra una versión del proyecto. Luego se actualizan los casos y las notificaciones.
- **Eliminado:** se conserva la última copia y no se cierra ningún caso.
- **Eliminado y vuelto a subir:** si se sube con el mismo nombre en la misma carpeta, aunque tenga otro `fileId`, se reconoce como su reemplazo.
- **Volver a evaluar:** consulta Drive primero. Si no hay sesión, evalúa la copia guardada y avisa que el resultado no está actualizado.
- **Permiso `drive.file`:** Drive solo muestra los archivos que la persona eligió en el selector. Si una carpeta elegida no deja ver su contenido, el panel lo avisa y basta con elegir los archivos directamente.

Al aprobar una corrección de un documento vinculado, el archivo se actualiza en Drive con el mismo `fileId`. El proceso es el siguiente:

1. Comprueba que nadie lo modificó desde la evaluación.
2. Respalda la revisión anterior.
3. Sube la corrección y la verifica.

El monitoreo reconoce esa revisión propia y no vuelve a evaluarla. Nada se escribe en Drive sin esa aprobación.

Para probar sin cuenta de Google existe un **Google Drive simulado**. Solo funciona en desarrollo, y las pruebas que lo usan son simuladas.

```sh
node scripts/google-drive-simulado.mjs /ruta/a/una/carpeta 8791
VITE_GOOGLE_DRIVE_SIMULADO=http://127.0.0.1:8791 npx vite
```

En el simulado, `cat nuevo > original` crea una revisión nueva del mismo archivo. Borrar el archivo y volver a crearlo equivale a subir otro archivo con el mismo nombre.

## Importar desde OneDrive

OneDrive aparece en los mismos puntos de carga que Google Drive. El selector abre **Mis archivos** de la cuenta Microsoft, permite navegar por carpetas y seleccionar varios originales. El guardado conserva la etiqueta **OneDrive**.

1. Registra una aplicación en Microsoft Entra ID. Para admitir cuentas personales y de trabajo o escuela, selecciona **Cuentas en cualquier directorio organizativo y cuentas personales de Microsoft**.
2. En **Autenticación**, agrega la plataforma **Aplicación de página única (SPA)**. Registra la URL exacta de `onedrive-redirect.html` en el origen de GroundZero, por ejemplo `http://127.0.0.1:5173/onedrive-redirect.html`. Configura el permiso delegado de Microsoft Graph `Files.Read`. En producción, sirve la página de retorno por HTTPS y sin el encabezado `Cross-Origin-Opener-Policy`. Consulta la [configuración de la página de retorno de MSAL](https://learn.microsoft.com/en-us/entra/msal/javascript/browser/redirect-bridge).
3. Configura `VITE_ONEDRIVE_CLIENT_ID` con el identificador de la aplicación en `04_frontend/.env.local` y reinicia Vite. Para un despliegue, proporciona la variable al compilar. El cliente usa MSAL y conserva el token en memoria durante la sesión.

## Compilación

```sh
npm run build
npm run preview
```

Pulsa «Iniciar sesión» con los campos vacíos o abre directamente `/#/proyectos`. El acceso es simulado y las credenciales no se envían. Los proyectos son ficticios. Lo que sigue describe la simulación local, que se usa cuando la API no está disponible. Busca varias obras separándolas con comas, por ejemplo `clínica, maipo`. La vista, los favoritos y los proyectos creados se guardan en este navegador. Los casos y sus revisiones se guardan por proyecto en el almacenamiento local. La demostración usa reglas sobre el texto ingresado. No lee los archivos ni conecta con servicios de IA. Para probarla, abre una obra, elige «Nuevo caso» y selecciona «Plazo». Ajusta la propuesta y vuelve a evaluarla para comparar resultados.

La campana abre las notificaciones. Mientras el catálogo o los casos estén abiertos, cada minuto se revisan incidentes de ejemplo y casos locales con observaciones. «Revisar ahora» adelanta la comprobación. Elige una alternativa para editarla y evaluarla dentro de la obra correspondiente. La demo no consulta fuentes externas ni envía avisos al sistema operativo.

- `src/Projects.jsx` y `src/projects.css` definen el catálogo.
- `src/projectData.js` contiene las obras de ejemplo, la búsqueda.
- `src/Cases.jsx`, `src/cases.css` y `src/caseReview.js` contienen el panel y las reglas de la demostración. Ejecuta `node --test` para comprobarlas.

- `src/main.jsx` contiene los componentes y textos.
- `src/styles.css` controla color, tipografía y composición adaptable.
- `src/Scene.jsx` administra cámara, iluminación, animación y preferencias de movimiento.
- `src/model.js` define la geometría de la obra y la grúa.
- `public/obra.webp` muestra la maqueta cuando falta WebGL 2.

## Monitoreo por proyecto

En Edificio Providencia hay seis eventos de ejemplo. Selecciona una semana para filtrar los que coinciden o usa «Simular eventos» para incorporar varios a la vez. Las fechas se refieren al programa de ejemplo. Cada alerta tiene su fuente, impacto, prioridad y alternativas. Los impactos individuales no se suman automáticamente. El simulador de logística se abre desde el cierre del acceso de camiones.

Leer un aviso no lo resuelve. Al resolverlo se mueve a «Resueltos», donde se puede reabrir. Los casos vinculados conservan su propio estado. Los cambios de versión se consultan en el historial de Monitoreo.

## Entrega del proyecto

Al terminar cada entrega, adjuntar el ZIP actualizado. Con Node.js y Python 3, ejecutar desde la raíz del proyecto los siguientes comandos, usando un nombre distinto para cada entrega.

```sh
npm ci
npm run build
python3 scripts/export-zip.py ../GroundZero-entrega.zip
```

El script incluye el código, los recursos, las pruebas y la carpeta compilada. Comprueba la integridad del ZIP y ejecuta las pruebas en una copia extraída.

## Informes y decisiones

Cada caso tiene un informe que muestra la evaluación de su revisión vigente. Permite solicitar antecedentes, devolver la propuesta para ajustes o aprobarla cuando cumple los controles. El caso de ampliación de Providencia tiene verificaciones técnicas por versión. El estado abierto o cerrado del caso es independiente de su aprobación.

El informe general agrupa todos los casos y las alertas activas de una obra. Los totales incluyen solo los cambios netos registrados en aprobaciones vigentes. El responsable debe descontar importes compartidos y días de trabajo simultáneo al confirmar. Un campo vacío queda sin estimar. Para la ampliación, se sugiere la variación frente a la primera versión, con siete días por semana. Las revisiones anteriores se conservan fuera del total. La viabilidad se basa en los casos y alertas locales de la demo.

## Documentos

Los documentos de cada obra no están en la barra lateral. Se abren con la pestaña azul **Documentos** del borde derecho (abajo a la derecha en pantallas angostas) o con los enlaces «Ver documentos». El panel entra desde la derecha sobre la página actual y se cierra con la X, con Escape o al pulsar fuera. Los archivos agregados sin guardar se conservan al cerrarlo. También se pueden arrastrar archivos a cualquier parte de la obra: al soltarlos se abre el panel con los archivos listos para guardar (no se guardan solos). Código en `src/study/DocsDrawer.jsx` y `src/study/drawer.css`.

## Navegación de la obra

- **Barra lateral en riel.** En escritorio muestra solo íconos; se expande sobre el contenido al pasar el mouse o con el teclado, y el botón superior la deja fija. Solo cambia el ancho del panel, sin reacomodar la página. En pantallas angostas sigue siendo la barra horizontal. Código en `src/study/rail.css`.
- **Versiones en franja inferior.** Versiones salió de la barra lateral: una franja abajo muestra la línea de tiempo (V1…Vn, la vigente en azul). Al pasar sobre un nodo aparece su origen, fecha, cambios y margen; al pulsarlo sube una hoja con la comparación de esa versión. Escape o pulsar fuera la cierran. Código en `src/study/VersionsStrip.jsx` y `src/study/versions.css`.
- **Coincidencias dentro del caso.** El informe de cada caso trae un adelanto desplegable del historial (en Edificio Providencia: 7 de 10 obras parecidas, +850 UF promedio, historial simulado) con enlace a la sección Coincidencias, que sigue en la barra lateral.
- **Informe general dentro del Resumen (prueba).** El Resumen incluye el informe general completo y la sección deja la barra lateral. Para volver atrás basta poner `REPORT_IN_SUMMARY=false` en `src/study/Studio.jsx` (o revertir su commit).
- **Margen por versión.** En obras con estudio de diseño, el Resumen muestra un gráfico del margen sobre venta de cada versión con el mínimo del mandante como línea de referencia. Las cifras del Resumen cuentan hasta su valor al cargar.

## Plataforma viva

- **Pulso en la cartera.** Con la API conectada, la tarjeta de una obra en la que un agente está trabajando late y muestra «Agente trabajando».
- **Pasos reales del agente.** El bucle del agente publica cada paso (consulta al modelo, herramienta usada, verificación, corrección) como evento `activity` con `phase: "step"`. Mientras un caso se revisa se ven esos pasos, y el panel Agentes muestra el paso actual de cada tarea. Sin API, la revisión local mantiene sus fases simuladas.
- **Notificaciones apiladas.** Hasta tres a la vez; cada una se va a los 8,5 s salvo con el mouse encima. Traen «Ver alternativas» y «Evaluar como caso», que abre un caso nuevo con el hallazgo como borrador.
- **Transición tarjeta → obra.** La obra se abre creciendo desde la tarjeta pulsada. Todas las animaciones respetan `prefers-reduced-motion`.

## Preparación de entregas

Entra a **Edificio Providencia → Generación de documentos → Gestión interna → Informe ejecutivo**. Genera el borrador y confirma la revisión para descargar PDF, Word, Excel o ZIP. Para probar los faltantes, elige Licitaciones y abre una oferta de construcción.

Los originales nuevos se conservan en IndexedDB en modo local. Los archivos de ejemplo, las referencias históricas y los adjuntos anteriores por nombre requieren volver a adjuntar el original. La lectura de contenido es manual. El prototipo usa datos de prueba y carece de autenticación real.

Consulta [la guía de integración](docs/INTEGRACION.md) para activar el adaptador HTTP y [las referencias de Chile](docs/GroundZero-expedientes-Chile.md) para ajustar las listas al trámite.
