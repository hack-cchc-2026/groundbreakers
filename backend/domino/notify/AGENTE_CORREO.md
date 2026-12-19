# Entregas automáticas por correo · agente Mistral

**Estado:** decisión tomada, integración pendiente · **Fecha:** 19-12-2026

## Decisión

Las entregas por correo del proyecto las maneja el **agente Orquestador con modelo Mistral**. Usa el proveedor que fija `LLM_PROVIDER`: Mistral directo u OpenRouter. El objetivo es automatizar las entregas: nadie envía a mano. El agente decide cuándo hay algo que informar, redacta una nota breve y dispara el envío con las herramientas de `domino.notify`.

**En la demo, los destinatarios son solo el equipo:** el grupo `equipo` de `destinatarios.json`, con Vicho y Lucho. No se envía a trabajadores reales. Los datos del caso Providencia son simulados y el correo lo indica siempre.

## Qué existe hoy

| Pieza | Estado |
|---|---|
| Servidor MCP `groundzero-correo` (`server.py`): `list_recipients`, `project_summary`, `preview_project_email`, `send_project_email` | Hecho |
| Resumen del proyecto (`summary.py`): estado, versión aprobada, versiones, alternativas A–D, cierre vial y últimos eventos, leídos desde la API de la demo | Hecho |
| Envío por Gmail SMTP desde la cuenta emisora del proyecto (`GMAIL_SENDER` y `GMAIL_APP_PASSWORD` en `.env`) | Hecho |
| Lista cerrada de destinatarios, confirmación de envío y registro en `.outbox/envios.jsonl` | Hecho |
| Envío de prueba manual al grupo `equipo` (19-12-2026) | Aceptado por Gmail |
| **Agente Mistral que decide y dispara las entregas** | **Pendiente** |

## Cómo lo maneja el agente

1. La API de la demo registra un evento o termina una evaluación.
2. Un **despachador del backend** revisa si el evento está en la tabla de disparadores. El despachador es código, no el modelo. Si el evento corresponde, llama al agente Mistral con el evento, el resumen del proyecto y la herramienta `send_project_email`.
3. Mistral responde por *function calling*. Decide si enviar y escribe la `note`, que explica qué cambió y qué se espera de quien recibe.
4. El despachador valida la llamada. En la demo fuerza `recipients=["equipo"]` y ejecuta el envío con las mismas funciones que usa el servidor MCP: `resolve`, `render` y `deliver`.
5. El envío queda registrado en `.outbox/envios.jsonl`. Queda pendiente registrarlo también como evento en la línea de tiempo del proyecto.

### Disparadores de la demo

| Evento de la API | ¿Entrega? | Contenido de la nota |
|---|---|---|
| Fin de la evaluación inicial (`evaluation_finished`) | Sí | Resultado y hallazgos que requieren revisión |
| `change_requested` (+2 pisos) | No | Se informa al terminar la reevaluación, para no duplicar |
| Fin de la reevaluación | Sí | Alternativas A–D y cuál queda pendiente de revisión |
| `external_event` con `action: alternative_selected` | Sí | La alternativa pasó a revisión humana |
| `external_event` con `action: review` | Sí | Decisión (aprobada, rechazada o requiere cambios) y versión vigente |
| Aviso externo relevante (`relevant: true`) | Sí | Cruce con las entregas, y comparación entre esperar el desvío y acopiar, con su margen |
| Aviso externo no relevante (`relevant: false`) | No | Control negativo: no se notifica |
| Aviso con tramo desconocido (`relevant: null`) | Sí | Pide confirmar el tramo antes de reevaluar |

## Reglas

- **El modelo no escribe cifras.** Solo elige si se envía y redacta la nota. Estado, versiones, costos, plazos y márgenes los arma `summary.py` desde la API.
- **Destinatarios cerrados.** Solo se aceptan ids o grupos de `destinatarios.json`, nunca direcciones escritas a mano. En la demo, el despachador acepta únicamente `equipo` aunque el modelo pida otro grupo.
- **`confirm=true` lo pone el despachador, no el modelo.** Solo lo hace cuando el evento está en la tabla y el destino es `equipo`.
- **Una entrega por evento**, usando el id del evento como clave, para que los reintentos no dupliquen correos. Propuesta: tope de 10 correos por hora.
- **Si el modelo falla, la demo no se bloquea.** Si Mistral no responde o `DEMO_REPLAY=1`, el correo sale con la nota grabada o sin nota, y el fallo queda registrado.
- **Ensayos sin correos reales:** `MAIL_TRANSPORT=outbox` escribe archivos `.eml` locales.
- **La nota tiene como máximo 2000 caracteres**, sin claves ni datos personales que no estén en el resumen.
- **Fuera de la demo:** grupos por rol (`obra`, `oficina`), y aprobación humana antes de activar cada tipo de entrega. Es una propuesta y no está implementada.

## Implementación propuesta

- **Function calling** en la API de chat, el mismo camino de `domino/llm.py`, que sirve tanto para Mistral como para OpenRouter. `send_project_email` se declara como herramienta con el mismo esquema del servidor MCP. Hay que verificar que el modelo configurado en `MISTRAL_MODEL` u `OPENROUTER_MODEL` acepte herramientas.
- Mistral también permite registrar conectores MCP remotos, accesibles por URL. El servidor actual funciona por stdio local, por eso en la demo se usa function calling.
- **Archivos previstos:**
  - `backend/domino/notify/agent.py`: el despachador y la llamada al modelo.
  - Un gancho en `append_event` y al cierre de la evaluación, en `backend/domino/api/main.py`.
  - Pruebas con un proveedor simulado.
- **Variables nuevas propuestas:**
  - `MAIL_AUTO=1` activa las entregas automáticas. Por defecto quedan apagadas.
  - `MAIL_AUTO_GROUP=equipo` es el grupo permitido en la demo.

## Criterios de aceptación

- Recorrido completo de la demo con `DEMO_REPLAY=1` y `MAIL_TRANSPORT=outbox`. Se genera un correo por disparador: evaluación inicial, reevaluación, selección de B, aviso relevante y revisión aprobada.
- El control negativo (semanas 7–8 o un tramo distinto) no genera correo.
- Ningún correo sale a destinatarios fuera de `equipo`.
- Repetir el mismo evento no duplica el correo.
- Si falla el proveedor LLM, el correo sale sin nota y el fallo queda registrado.

## Configuración (`.env`, no versionado)

```
MAIL_TRANSPORT=smtp
GMAIL_SENDER=<cuenta emisora del proyecto>
GMAIL_APP_PASSWORD=<contraseña de aplicación>
MAIL_API_URL=http://127.0.0.1:8000
LLM_PROVIDER=mistral            # u openrouter
MISTRAL_API_KEY=                # u OPENROUTER_API_KEY
```
