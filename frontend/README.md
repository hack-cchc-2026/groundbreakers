# Groundbreakers · Acceso y demo de Providencia

Boceto de interfaz en React con Vite y Three.js. Usa Node.js 22.12 o superior.

## Desarrollo local

```sh
npm ci
npm run dev
```

## Demo de Providencia

Con las dependencias de la [API](../README.md#api-de-la-demo) instaladas, inicia el servidor desde la raíz del repositorio con `DEMO_REPLAY=1 make api`. Abre [la demo](http://127.0.0.1:5173/demo) directamente o entra desde el enlace en la pantalla de acceso.

1. Pulsa **Reiniciar demo** al comenzar un ensayo. Esto reinicia el estado de la API local.
2. Evalúa la ficha base y después el aumento de pisos. Comprueba los eventos y la comparación A–D.
3. Elige B y comprueba que figura como **Pendiente de revisión** y que la versión aprobada sigue siendo `rev_A`.
4. Simula el cierre vial. La tabla compara espera y acopio, con el margen y la holgura de cada escenario. Usa **Probar aviso sin cruce** para verificar el control.

El frontend apunta a `http://127.0.0.1:8000`. Si cambias el origen de la API, fija `VITE_DOMINO_API_URL` antes de ejecutar el frontend. Si sirves la web desde otro origen, agrégalo a `DOMINO_WEB_ORIGINS` al iniciar la API.

## Compilación

```sh
npm run build
npm run preview -- --port 5173 --strictPort
```

El formulario es visual. No envía datos ni autentica cuentas. Los botones de proveedores, registro y recuperación son solo para diseño. Para probar los campos usa valores ficticios.

- `src/main.jsx` contiene los componentes y textos.
- `src/styles.css` controla color, tipografía y composición adaptable.
- `src/Scene.jsx` administra cámara, iluminación, animación y preferencias de movimiento.
- `src/model.js` define la geometría de la obra y la grúa.
- `public/obra.webp` muestra la maqueta cuando falta WebGL 2.
