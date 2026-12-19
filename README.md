# GroundZero · Groundbreakers

GroundZero ayuda a la oficina técnica de una constructora a comparar alternativas cuando cambia un diseño o un imprevisto afecta el plazo, el costo o el margen. El equipo Groundbreakers desarrolla el prototipo para el Track 01 de Hack CChC 2026.

## Correr la demo de Providencia

Usa Python 3.11 o superior y Node.js 22.12 o superior. Desde la raíz del repositorio, inicia la API:

```sh
python3 -m venv .venv
source .venv/bin/activate
python -m pip install -r backend/requirements.txt
DEMO_REPLAY=1 make api
```

En otra terminal, inicia la interfaz:

```sh
cd frontend
npm ci
npm run dev -- --host 127.0.0.1 --strictPort
```

Abre [la demo local](http://127.0.0.1:5173/demo) y pulsa **Reiniciar demo**. Evalúa la ficha base. Escribe la solicitud del mandante (viene precargada) y pulsa **Interpretar y evaluar**: el agente la lee como 6 pisos, resume la reevaluación y propone una alternativa con sus motivos. Compara A–D y elige B. La alternativa queda pendiente de revisión y la versión aprobada sigue en `rev_A`. En **Cierre vial simulado**, el agente lee el aviso municipal escrito y lo convierte en tramo y días. El cierre muestra el margen para 300, 350 y 400 UF de acopio — **15,24 %, 15,00 % y 14,76 %** — y el agente recomienda anticipar el acopio por 300 UF. **Probar aviso sin cruce** comprueba el control. El caso usa datos sintéticos y la zona EA5 es un supuesto pendiente de confirmar con el CIP.

### Plataforma viva

Con la API encendida, abre [los proyectos](http://127.0.0.1:5173/#/proyectos). La cartera, los casos y los avisos salen del espacio de trabajo del agente (`/api/workspace`): el agente revisa cada caso, lee los avisos que llegan a la bandeja (correos y páginas simuladas) y los publica en vivo; el botón **Agentes** muestra qué modelo y qué agentes de dominio trabajaron. Sin API, la interfaz usa su simulación local. Los datos de la cartera son simulados ([`datasets/demo/workspace.json`](datasets/demo/workspace.json)). [Detalles](frontend/README.md#conexión-con-los-agentes).

La API escucha en [127.0.0.1:8000](http://127.0.0.1:8000/api/health), con OpenAPI en [`/docs`](http://127.0.0.1:8000/docs). `make seed` restaura el fixture en el servidor. El estado de la API demo vive en memoria. [Configuración de la interfaz](frontend/README.md).

Con `DEMO_REPLAY=1` las respuestas del agente salen de las grabaciones de `datasets/demo/replay/agent/`, sin red ni claves. Cada respuesta indica en pantalla el proveedor, el modelo y si es grabada o en vivo. Un texto distinto del de ejemplo no tiene grabación; en ese caso la API usa un cálculo sin modelo y la pantalla lo indica.

## Qué hay en el repositorio

| Ruta | Contenido |
|---|---|
| [`frontend/`](frontend/README.md) | App GroundZero (cartera, casos, avisos y estudio) conectada al espacio de trabajo del agente, con simulación local si no hay API, y demo guiada en `/demo`. |
| [`backend/domino/api/`](backend/domino/api/main.py) | API de Providencia con fixture, evaluaciones, eventos, revisión humana, rutas del agente y espacio de trabajo vivo ([`workspace.py`](backend/domino/api/workspace.py)). |
| [`backend/domino/agent/`](backend/domino/agent/README.md) | Agente con herramientas: tareas simples con Mistral y complejas con OpenRouter, verificación de cada respuesta y batería de 56 casos. |
| [`data/`](data/) | Ingesta local trazable, Match, agentes de dominio, SQLite y respaldo grabado. El agente usa sus cálculos como herramientas. La ingesta todavía no está conectada a la API. |
| [`datasets/demo/`](datasets/demo/) y [`planning/contracts/`](planning/contracts/) | Caso, esquema y fixture de la API. `mock_data.json` en la raíz alimenta los módulos de `data/`. |
| [`backend/domino/notify/`](backend/domino/notify/AGENTE_CORREO.md) | Servidor MCP de resumen y correo con lista cerrada de destinatarios, y despachador automático por evento (`MAIL_AUTO=1`, apagado por defecto). |
| [`planning/`](planning/README.md) y [`contexto/`](contexto/README.md) | Centro de operaciones, plan, contratos y referencias del caso. |

Lee [Organización e ideas para la app](ORGANIZACION.md), [Arquitectura](planning/ARCHITECTURE.md), [Contratos](planning/API_CONTRACTS.md) y [Guion de demo](planning/DEMO_SCRIPT.md) para retomar el trabajo. El centro de operaciones se sirve con `cd planning && npm run serve` y abre en [localhost:8765](http://localhost:8765). Para compartir cambios del centro, exporta `tasks.json` y regenera los documentos desde `planning/`.

## Proveedores y correo

`DEMO_REPLAY=1` ejecuta el caso sin claves. Para usar los modelos en vivo, copia `.env.example` a `.env`, completa `MISTRAL_API_KEY` y `OPENROUTER_API_KEY` y fija `DEMO_REPLAY=0`. `make api` lee `.env` sin mostrar las claves, y lo que pases en la línea de comandos gana sobre el archivo. Las tareas simples (resumen, lectura de solicitudes y avisos, revisión de casos, clasificación de avisos, nota de correo) van a Mistral y las complejas (propuesta de solución y respuesta al cierre) a OpenRouter. Si un proveedor falla, la tarea pasa al otro; si fallan ambos, la API conserva los cálculos locales y la traza lo indica. `make agent-status` muestra qué modelo atiende cada tarea. Detalles en el [README del agente](backend/domino/agent/README.md).

El correo admite bandeja local, Gmail SMTP, API de Gmail y Resend. Para ensayar, inicia el servidor con `MAIL_TRANSPORT=outbox make mail-mcp` una vez instalados los requisitos y preparada la lista local de destinatarios. [Configuración y estado del correo](backend/domino/notify/AGENTE_CORREO.md).

## Protección y verificaciones

El repositorio de GitHub es público. Guarda credenciales en `.env` con permisos `0600` y conserva solo valores inocuos en `.env.example`. Los expedientes privados pueden quedar en `data/privado/` y los insumos privados de investigación en `contexto/privado/`. Git ignora esas rutas, la lista real de destinatarios, la bandeja local y los archivos SQLite de trabajo. La API y la pantalla de acceso son para ensayos locales con datos sintéticos.

Desde la raíz, en el entorno virtual:

```sh
python -m pip install -r backend/requirements-test.txt
DEMO_REPLAY=1 make e2e
make agent-eval
python data/test_modulos.py
```

Ejecuta también `npm run build` en `frontend/`. Desde `planning/`, usa `npm run build` para regenerar y `npm run check` y `npm test` para comprobar las fuentes y sus salidas.
