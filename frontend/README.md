# GroundZero · Acceso y proyectos

Boceto de interfaz en React con Vite y Three.js. Usa Node.js 22.12 o superior.

## Desarrollo local

```sh
npm ci
npm run dev
```

## Compilación

```sh
npm run build
npm run preview
```

Pulsa «Iniciar sesión» con los campos vacíos o abre directamente `/#/proyectos`. El acceso es simulado y las credenciales no se envían. Los proyectos son ficticios. Busca varias obras separándolas con comas, por ejemplo `clínica, maipo`. La vista, los favoritos y los proyectos creados se guardan en este navegador. Los casos y sus revisiones se guardan por proyecto en el almacenamiento local. La demostración usa reglas sobre el texto ingresado. No lee los archivos ni conecta con servicios de IA. Para probarla, abre una obra, elige «Nuevo caso» y selecciona «Plazo». Ajusta la propuesta y vuelve a evaluarla para comparar resultados.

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

## Preparación de entregas

Entra a **Edificio Providencia → Generación de documentos → Gestión interna → Informe ejecutivo**. Genera el borrador y confirma la revisión para descargar PDF, Word, Excel o ZIP. Para probar los faltantes, elige Licitaciones y abre una oferta de construcción.

Los originales nuevos se conservan en IndexedDB en modo local. Los archivos de ejemplo, las referencias históricas y los adjuntos anteriores por nombre requieren volver a adjuntar el original. La lectura de contenido es manual. El prototipo usa datos de prueba y carece de autenticación real.

Consulta [la guía de integración](docs/INTEGRACION.md) para activar el adaptador HTTP y [las referencias de Chile](docs/GroundZero-expedientes-Chile.md) para ajustar las listas al trámite.
