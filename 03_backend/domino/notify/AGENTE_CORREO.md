# Correo de GroundZero · MCP y automatización

**Estado:** integrado y apagado por defecto (`MAIL_AUTO=0`) · **Fecha:** 19-12-2026

## Decisión

Las entregas por correo se automatizan: nadie envía a mano. Un **despachador del backend** (`agent.py`) decide con una tabla fija qué eventos se notifican, y el **agente con Mistral** redacta la nota breve que encabeza cada correo. Es la tarea simple `nota_correo` del [agente](../agent/README.md): va primero a Mistral directo y, si no responde, a un modelo Mistral por OpenRouter. Las cifras, estados y destinatarios no pasan por el modelo.

**En la demo, los destinatarios son solo el equipo:** el grupo `equipo` de `destinatarios.json`, con Vicho y Lucho. No se envía a trabajadores reales. Los datos del caso Providencia son simulados y el correo lo indica siempre.

## Qué existe hoy

| Pieza | Estado |
|---|---|
| Servidor MCP `groundzero-correo` (`server.py`): `list_recipients`, `project_summary`, `preview_project_email`, `send_project_email` | Hecho |
| Resumen del proyecto (`summary.py`): estado, versión aprobada, versiones, alternativas A–D, cierre vial y últimos eventos, leídos desde la API de la demo | Hecho |
| Transportes disponibles en `mailer.py` | Bandeja local (`outbox`), Gmail SMTP, API de Gmail y Resend |
| Lista cerrada de destinatarios, confirmación de envío y registro en `.outbox/envios.jsonl` | Hecho |
| Despachador automático (`agent.py`) con nota redactada por Mistral, enganchado al cierre de cada evaluación y a `append_event` | Hecho, se activa con `MAIL_AUTO=1` |
| Registro de los envíos automáticos como evento en la línea de tiempo del proyecto | Pendiente |

El servidor MCP se puede ensayar con `MAIL_TRANSPORT=outbox make mail-mcp` después de instalar `03_backend/requirements-mcp.txt` y copiar `destinatarios.example.json` a `destinatarios.json`. La herramienta permite seleccionar ids o grupos. Para el ensayo, usa `equipo` y conserva la lista real fuera de Git. El MCP muestra la vista previa y requiere confirmación de la persona para enviar.

## Flujo automático

1. La API de la demo registra un evento o termina una evaluación y llama a `notify()`, que corre en segundo plano y nunca bloquea ni rompe la API.
2. El despachador (`dispatch()`) revisa la tabla de disparadores. Es código, no el modelo. Si el evento no está en la tabla, no hace nada.
3. Antes de llamar al modelo, reserva el id del evento en `.outbox/despachos.json`. Un evento repetido no genera otro correo, y si ya hubo 10 envíos automáticos en la última hora, el evento queda registrado sin enviar.
4. Mistral redacta la nota por *function calling* con la herramienta `entregar_respuesta`. La nota se valida: de 1 a 3 oraciones y sin cifras.
5. El despachador arma el correo con las mismas funciones que el servidor MCP (`compose` y `render` de `summary.py`, `deliver` de `mailer.py`, sin requerir el paquete `mcp`) y lo envía solo al grupo `MAIL_AUTO_GROUP` (por defecto `equipo`). El resultado queda en `.outbox/despachos.json` y cada envío en `.outbox/envios.jsonl`.

### Disparadores de la demo

| Evento de la API | ¿Entrega? | Contenido de la nota |
|---|---|---|
| Fin de la evaluación inicial (`evaluation_finished`) | Sí | Resultado y hallazgos que requieren revisión |
| Fin de la evaluación que abre un aviso vial | No | El aviso ya se notificó |
| `change_requested` (+2 pisos) | No | Se informa al terminar la reevaluación, para no duplicar |
| Fin de la reevaluación | Sí | Alternativas A–D y cuál queda pendiente de revisión |
| `external_event` con `action: alternative_selected` | Sí | La alternativa pasó a revisión humana |
| `external_event` con `action: review` | Sí | Decisión (aprobada, rechazada o requiere cambios) y versión vigente |
| Aviso externo relevante (`relevant: true`) | Sí | Cruce con las entregas, y comparación entre esperar el desvío y acopiar, con su margen |
| Aviso externo no relevante (`relevant: false`) | No | Control negativo: no se notifica |
| Aviso con tramo desconocido (`relevant: null`) | Sí | Pide confirmar el tramo antes de reevaluar |

## Reglas

- **El modelo no escribe cifras ni decide el envío.** Solo redacta la nota, y una nota con dígitos se rechaza y se pide de nuevo. Estado, versiones, costos, plazos y márgenes los arma `summary.py` desde la API.
- **Historial fuera.** Leer obras pasadas (`data_origin=historico`, referencias del asistente e historial) no envía correo: el diagnóstico revisa fichas de proyectos en curso. Las láminas PDF que la lectura entiende por su formato no se marcan como error.
- **Destinatarios cerrados.** Solo se aceptan ids o grupos de `destinatarios.json`, nunca direcciones escritas a mano. El despachador envía únicamente al grupo de `MAIL_AUTO_GROUP`.
- **Una entrega por evento**, con el id del evento como clave, y un tope de 10 correos automáticos por hora.
- **Si el modelo falla, la demo no se bloquea.** Con `DEMO_REPLAY=1` la nota sale de las respuestas grabadas. Si no hay grabación o ningún proveedor responde, el correo lleva la descripción fija del disparador y la traza lo indica.
- **Ensayos sin correos reales:** `MAIL_TRANSPORT=outbox` escribe archivos `.eml` locales.
- **La nota tiene como máximo 2000 caracteres**, sin claves ni datos personales que no estén en el resumen.
- **Fuera de la demo:** grupos por rol (`obra`, `oficina`), y aprobación humana antes de activar cada tipo de entrega. Es una propuesta y no está implementada.

## Feedback de archivos y casos

Con `MAIL_FEEDBACK=1`, cada subida de archivos y cada caso revisado generan un correo al grupo `MAIL_FEEDBACK_GROUP` (por defecto el de `MAIL_AUTO_GROUP`, `equipo`). Es independiente de `MAIL_AUTO` y viene apagado.

| Momento | Ruta | Contenido |
|---|---|---|
| Archivos del asistente de proyecto nuevo (paso «Archivos» → «Continuar») | `POST /api/ingest/preview` con `contexto=creacion` | Estado de cada archivo, problemas con su celda o página y la corrección, datos leídos con su fuente y datos clave que faltan |
| Archivos agregados al expediente de una obra («Guardar archivos») | `POST /api/ingest/preview` con `contexto=expediente` y `proyecto` | Igual, sin la lista de datos clave |
| Cada archivo leído en el panel de expediente de la demo | `POST /api/projects/{id}/documents/extract` | Igual, un correo por archivo con el nombre de la obra |
| Fin de la revisión de un caso (agente o reglas locales) | `POST /api/notify/caso` | Caso, resultado (viable, no viable o faltan datos), quién lo revisó, por qué y qué hacer |

- **Sin modelo de lenguaje.** El diagnóstico (`03_backend/domino/api/file_feedback.py`) usa las mismas etiquetas, alias y formatos que la lectura de la ficha. Detecta filas de título sobre los encabezados, etiquetas y columnas que no se reconocen (con la etiqueta correcta), tipologías fuera de la lista, montos con «UF» o plazos en meses, números con punto de miles que se leen como decimales, presupuestos sin precio en UF, filas sin código y PDF escaneados.
- **Un correo por subida o caso.** La clave es el contenido de los archivos (o el caso y su hora de inicio). Repetir la misma subida no repite el correo; si el envío falla, una nueva subida lo reintenta. Tope de 30 correos de feedback por hora.
- **Historial fuera.** Leer obras pasadas (`data_origin=historico`, referencias del asistente e historial) no envía correo: el diagnóstico revisa fichas de proyectos en curso. Las láminas PDF que la lectura entiende por su formato no se marcan como error.
- **Destinatarios cerrados.** Solo el grupo configurado de `destinatarios.json`; nunca direcciones que vengan en los archivos o en la petición.
- **No bloquea.** La API local responde `correo: {estado: "en_cola", grupo}` y envía en segundo plano. Con `MAIL_FEEDBACK_SYNC=1` envía dentro de la petición y responde `enviado` o `error` con su `detalle`. El asistente lo indica bajo la lectura de archivos.

### En Vercel

El proyecto de Vercel sirve el frontend y una función Python (`api/index.py`) con solo dos rutas: `POST /api/ingest/preview` y `POST /api/notify/caso`. El resto de la API guarda estado en memoria y sigue corriendo en local. La función envía dentro de la petición, porque Vercel la congela al responder, y lleva el registro de envíos en `/tmp`, que se borra cuando la instancia se recicla.

Variables del proyecto (Production y Preview). Las dos secretas las agrega quien tenga los datos, nunca en git:

| Variable | Valor |
|---|---|
| `VITE_FILES_API_URL` | `/` (el frontend llama a la función del mismo dominio) |
| `MAIL_FEEDBACK` | `1` |
| `MAIL_FEEDBACK_GROUP` | `equipo` |
| `MAIL_TRANSPORT` | `smtp` |
| `GMAIL_SENDER` | Cuenta que envía |
| `GMAIL_APP_PASSWORD` | Contraseña de aplicación de esa cuenta (secreta) |
| `MAIL_RECIPIENTS_JSON` | Contenido de `destinatarios.json` en una línea (secreta) |

Cambiar una variable exige un nuevo deploy. Las rutas son públicas: el tope de 30 correos por hora y los destinatarios cerrados limitan el abuso, pero no hay autenticación.

## Implementación

- `03_backend/domino/notify/agent.py`: tabla de disparadores (`trigger()`), registro por evento y tope por hora (`dispatch()`).
- `03_backend/domino/agent/`: la tarea `nota_correo` y el cliente común de Mistral y OpenRouter en `03_backend/domino/runtime/providers.py`. Ambos proveedores usan *function calling* con el formato de chat completions.
- `03_backend/domino/api/main.py`: `notify()` se llama al cerrar cada evaluación y en `append_event`.
- `03_backend/tests/test_agent.py`: un correo por evento, sin duplicados, con transporte `outbox` y proveedor simulado.
- `03_backend/domino/notify/feedback.py` y `03_backend/domino/api/file_feedback.py`: correo de feedback de archivos y casos; pruebas en `03_backend/tests/test_feedback.py`.
- El despacho importa el servidor MCP, así que requiere `03_backend/requirements-mcp.txt` instalado.

## Criterios de aceptación

- [x] Repetir el mismo evento no duplica el correo (prueba automática).
- [x] Ningún correo sale fuera del grupo configurado (prueba automática).
- [x] Las notas de los seis disparadores pasan la batería del agente sin cifras (`make agent-eval`).
- [ ] Recorrido completo de la demo con `DEMO_REPLAY=1`, `MAIL_AUTO=1` y `MAIL_TRANSPORT=outbox`: un correo por disparador y ninguno para el control negativo.
- [ ] Envío real por Gmail al grupo `equipo` con `MAIL_AUTO=1`. Requiere el visto bueno del equipo, porque manda correos de verdad.

## Configuración (`.env`, no versionado)

```
MAIL_TRANSPORT=smtp
GMAIL_SENDER=<cuenta emisora del proyecto>
GMAIL_APP_PASSWORD=<contraseña de aplicación>
MAIL_API_URL=http://127.0.0.1:8000
MAIL_AUTO=0                     # 1 activa las entregas automáticas
MAIL_AUTO_GROUP=equipo
MAIL_FEEDBACK=0                 # 1 envía el feedback de cada subida de archivos y cada caso revisado
MAIL_FEEDBACK_GROUP=equipo
MISTRAL_API_KEY=                # tareas simples, entre ellas la nota del correo
OPENROUTER_API_KEY=             # respaldo si Mistral no responde
```

Los modelos de cada tarea y sus respaldos están en el [README del agente](../agent/README.md).
