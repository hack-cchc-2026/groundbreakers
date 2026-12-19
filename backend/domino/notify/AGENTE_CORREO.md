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

El servidor MCP se puede ensayar con `MAIL_TRANSPORT=outbox make mail-mcp` después de instalar `backend/requirements-mcp.txt` y copiar `destinatarios.example.json` a `destinatarios.json`. La herramienta permite seleccionar ids o grupos. Para el ensayo, usa `equipo` y conserva la lista real fuera de Git. El MCP muestra la vista previa y requiere confirmación de la persona para enviar.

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
- **Destinatarios cerrados.** Solo se aceptan ids o grupos de `destinatarios.json`, nunca direcciones escritas a mano. El despachador envía únicamente al grupo de `MAIL_AUTO_GROUP`.
- **Una entrega por evento**, con el id del evento como clave, y un tope de 10 correos automáticos por hora.
- **Si el modelo falla, la demo no se bloquea.** Con `DEMO_REPLAY=1` la nota sale de las respuestas grabadas. Si no hay grabación o ningún proveedor responde, el correo lleva la descripción fija del disparador y la traza lo indica.
- **Ensayos sin correos reales:** `MAIL_TRANSPORT=outbox` escribe archivos `.eml` locales.
- **La nota tiene como máximo 2000 caracteres**, sin claves ni datos personales que no estén en el resumen.
- **Fuera de la demo:** grupos por rol (`obra`, `oficina`), y aprobación humana antes de activar cada tipo de entrega. Es una propuesta y no está implementada.

## Implementación

- `backend/domino/notify/agent.py`: tabla de disparadores (`trigger()`), registro por evento y tope por hora (`dispatch()`).
- `backend/domino/agent/`: la tarea `nota_correo` y el cliente común de Mistral y OpenRouter en `backend/domino/runtime/providers.py`. Ambos proveedores usan *function calling* con el formato de chat completions.
- `backend/domino/api/main.py`: `notify()` se llama al cerrar cada evaluación y en `append_event`.
- `backend/tests/test_agent.py`: un correo por evento, sin duplicados, con transporte `outbox` y proveedor simulado.
- El despacho importa el servidor MCP, así que requiere `backend/requirements-mcp.txt` instalado.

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
MISTRAL_API_KEY=                # tareas simples, entre ellas la nota del correo
OPENROUTER_API_KEY=             # respaldo si Mistral no responde
```

Los modelos de cada tarea y sus respaldos están en el [README del agente](../agent/README.md).
