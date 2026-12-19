# Groundbreakers · Acceso y demo de Providencia

Interfaz de GroundZero con una pantalla de acceso visual y una demo conectada a la API. Usa Node.js 22.12 o superior.

## Desarrollo local

```sh
npm ci
npm run dev
```

## Demo de Providencia

Con las dependencias de la [API](../README.md#correr-la-demo-de-providencia) instaladas, inicia el servidor desde la raíz del repositorio con `DEMO_REPLAY=1 make api`. Abre [la demo](http://127.0.0.1:5173/demo) directamente o entra desde el enlace en la pantalla de acceso.

1. Pulsa **Reiniciar demo** al comenzar un ensayo. Esto reinicia el estado de la API local.
2. Evalúa la ficha base. El **Resumen del agente** explica los hallazgos.
3. En **Solicitud del mandante**, pulsa **Interpretar y evaluar** con el texto de ejemplo. El agente lo lee como 6 pisos y se reevalúa esa versión. **Evaluar sin agente** envía el mismo cambio sin pasar por el modelo. Comprueba los eventos, la comparación A–D, la columna **Agente** y la **Propuesta del agente**, que llega en segundo plano.
4. Elige B y comprueba que figura como **Pendiente de revisión** y que la versión aprobada sigue siendo `rev_A`.
5. En **Cierre vial simulado**, pulsa **Leer aviso con el agente** y luego **Evaluar aviso leído**. **Usar aviso del contrato** envía el aviso estructurado del mock. La tabla compara espera y acopio, con el margen y la holgura de cada escenario, y la **Respuesta del agente** recomienda una de ellas. Usa **Probar aviso sin cruce** para verificar el control.

Cada respuesta del agente indica el proveedor, el modelo y si es grabada o en vivo. La cabecera muestra qué modelo atiende las tareas simples y las complejas. Con `DEMO_REPLAY=1` solo los textos de ejemplo tienen respuesta grabada; otro texto recibe un cálculo sin modelo y la pantalla lo indica. Los textos de ejemplo llegan desde `GET /api/agent/status`.

El frontend apunta a `http://127.0.0.1:8000`. Si cambias el origen de la API, fija `VITE_DOMINO_API_URL` antes de ejecutar el frontend. Si sirves la web desde otro origen, agrégalo a `DOMINO_WEB_ORIGINS` al iniciar la API.

## Compilación

```sh
npm run build
npm run preview -- --port 5173 --strictPort
```

El formulario es visual. No envía datos ni autentica cuentas. Los botones de proveedores, registro y recuperación son solo para diseño. Para probar los campos usa valores ficticios.

- `src/main.jsx` contiene la pantalla de acceso y la entrada a `/demo`.
- `src/Demo.jsx` muestra ficha, evaluación, alternativas, aviso vial y las respuestas del agente. `src/demo-api.js` sigue los eventos SSE, consulta el resultado por HTTP si se interrumpe la conexión y sigue las tareas del agente en `/api/agent/jobs/{id}`.
- La carga de archivos y el formulario de decisión humana figuran en [las ideas de la app](../ORGANIZACION.md#ideas-para-implementar-en-la-app).
- `src/styles.css` controla color, tipografía y composición adaptable.
- `src/Scene.jsx` administra cámara, iluminación, animación y preferencias de movimiento.
- `src/model.js` define la geometría de la obra y la grúa.
- `public/obra.webp` muestra la maqueta cuando falta WebGL 2.
