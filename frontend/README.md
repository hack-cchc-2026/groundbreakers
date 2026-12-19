# Groundbreakers · Acceso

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

El formulario es visual. No envía datos ni autentica cuentas. Los botones de proveedores, registro y recuperación son solo para diseño. Para probar los campos usa valores ficticios.

- `src/main.jsx` contiene los componentes y textos.
- `src/styles.css` controla color, tipografía y composición adaptable.
- `src/Scene.jsx` administra cámara, iluminación, animación y preferencias de movimiento.
- `src/model.js` define la geometría de la obra y la grúa.
- `public/obra.webp` muestra la maqueta cuando falta WebGL 2.
