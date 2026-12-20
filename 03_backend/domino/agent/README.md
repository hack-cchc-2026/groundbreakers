# Agente GroundZero

El agente decide qué consultar y redacta la respuesta. Los cálculos los hacen los agentes de dominio de [`03_backend/data/`](../../data/agentes_dominio.py): Match, Normativa, Costos y Plazos, e Ingeniería. El modelo los usa como herramientas y no inventa cifras: el código revisa cada respuesta antes de aceptarla.

## Ruteo por complejidad

| Nivel | Tareas | Modelo preferido | Respaldo |
|---|---|---|---|
| Simple | `resumir_evaluacion`, `interpretar_solicitud`, `interpretar_aviso`, `nota_correo`, `revisar_caso`, `clasificar_aviso` | Mistral `MISTRAL_MODEL` (`mistral-small-latest`) | OpenRouter `OPENROUTER_SIMPLE_MODEL` (`mistralai/mistral-small-2603`). Las tareas de interpretación, el resumen, la revisión de casos y la clasificación de avisos escalan al modelo fuerte si ninguno las resuelve. |
| Complejo | `proponer_solucion`, `responder_cierre_vial` | OpenRouter `OPENROUTER_MODEL` (`anthropic/claude-sonnet-5.5`), con `OPENROUTER_FALLBACKS` en el arreglo `models` | Mistral `MISTRAL_COMPLEX_MODEL` (`mistral-large-latest`) |

- **Respaldo.** Si un modelo no tiene clave, falla o no entrega una respuesta válida, se pasa al siguiente. Si fallan todos, la tarea devuelve su resultado determinista y la traza la marca como `fallback`.
- **OpenRouter.** Se envía `provider.require_parameters: true`, para usar solo proveedores que acepten herramientas.
- **Reintentos.** Las respuestas 429 y 5xx se reintentan con espera exponencial.
- **Configuración.** Las variables están en [`.env.example`](../../../.env.example). `make api` (`python -m domino.api`) y la CLI del agente leen `.env` sin imprimir valores; lo que se pase en la línea de comandos gana sobre el archivo. `GET /api/agent/status` muestra qué modelo atiende cada nivel y si tiene clave.
- **Mistral.** La API de Mistral exige un plan con uso de API o pago por uso activo; sin eso responde HTTP 402. Se activa en el panel de administración de Mistral, en *Billing › Subscription*.

## Cómo trabaja una tarea

1. [`tasks.py`](tasks.py) define cada tarea: nivel, instrucciones, herramientas permitidas, esquema de respuesta y verificaciones.
2. [`loop.py`](loop.py) llama al modelo con las herramientas de [`tools.py`](tools.py) (formato de Chat Completions, compatible con Mistral y OpenRouter) y ejecuta las que pide. Corta en `max_steps`.
3. La respuesta final llega por la herramienta `entregar_respuesta`. En Mistral se fuerza con `tool_choice: "any"`. En OpenRouter va `"auto"`, porque algunos modelos rechazan forzar herramientas. Si el modelo contesta en texto, se le pide de nuevo el resultado estructurado.
4. **Verificaciones antes de aceptar.** El código revisa:
   - el esquema, con pydantic;
   - la coherencia con las herramientas: el veredicto de cada alternativa debe coincidir con `comparar_alternativas`, y la estrategia ante un cierre con el semáforo de `evaluar_alternativa`;
   - las cifras: toda cifra del texto debe aparecer en las entradas o en los resultados de las herramientas ([`grounding.py`](grounding.py)).

   Si algo falla, el error vuelve al modelo para que corrija, con un máximo de dos correcciones.
5. Las métricas que se muestran (margen, costo, plazo, semáforo) se adjuntan desde las herramientas, no desde el texto del modelo.

| Herramienta | Qué hace |
|---|---|
| `consultar_caso` | Línea base, pedido del mandante, condiciones comerciales, límites EA5, alternativas A–D y cierre vial conocido |
| `evaluar_alternativa` | Normativa, costos y plazos, e ingeniería de una alternativa en un escenario (acopio, estrategia, semanas de cierre, plano sanitario) |
| `comparar_alternativas` | Admisibles, pendientes de evidencia y descartadas, con sus motivos |
| `buscar_antecedentes` | Agente Match: comparables, modificaciones sanitarias y sobrecosto medio |
| `verificar_configuracion` | Geometría y referencia EA5 de una configuración nueva. No estima costo: requiere cotización |
| `comparar_cifras` | Compara lo requerido con lo disponible (UF, días, semanas, meses u horas) y devuelve exceso u holgura. La usan `revisar_caso` y `clasificar_aviso` |
| `borrador_consulta_proveedor` | Borradores de consulta pendientes de aprobación y partidas sin cotización vigente |

## Uso desde la API

Los cambios son aditivos. Lo que ya consume el frontend sigue igual.

- **Evaluación.** El resumen de cada evaluación lo escribe `resumir_evaluacion`. Queda en `evaluation.summary`, con su traza en `evaluation.summary_agent` y en `/api/agent-runs/{id}-regulatory`. Los agentes se nombran en español (`AGENT_NAMES` en [`service.py`](service.py)). El estado se deriva de los hallazgos y del expediente: sin CIP queda en `info_insuficiente`.
- **Reevaluación.** Cada reevaluación lanza `proponer_solucion` en segundo plano. El id queda en `evaluation.agent_jobs.solution` y se consulta en `GET /api/agent/jobs/{id}`.
- **Solicitud de cambio.** `POST /api/projects/{id}/change-requests` acepta `changes` o `text`. Con `text`, `interpretar_solicitud` lo convierte en cambios y la API busca la versión que corresponde. Si la lectura es ambigua o no hay una versión de la demo con esos cambios, responde `422` con la pregunta o las versiones disponibles.
- **Aviso externo.** `POST /api/events/external` lanza `responder_cierre_vial` si el aviso es relevante o si no identifica el tramo. El id va en `agent_job_id`.
- **Rutas del agente:**
  - `POST /api/agent/solutions` y `POST /api/agent/closure-response` lanzan tareas complejas; se consultan en `GET /api/agent/jobs/{id}`.
  - `POST /api/agent/interpret-change` y `POST /api/agent/interpret-notice` son tareas simples y responden al instante. La lectura del aviso trae `closure`, listo para `POST /api/events/external`.
  - `GET /api/agent/status` incluye `examples`: los textos de solicitud y aviso que tienen respuesta grabada ([`DEMO_TEXTS`](service.py)).
- **Correos.** Con `MAIL_AUTO=1`, [`notify/agent.py`](../notify/agent.py) envía un correo por evento de la tabla de [AGENTE_CORREO.md](../notify/AGENTE_CORREO.md). El código decide cuándo y a quién; `nota_correo` solo redacta la nota, sin cifras. El despachador evita duplicados por id de evento y tiene un tope de 10 correos por hora.

## Espacio de trabajo vivo

[`domino/workspace`](../workspace/__init__.py) convierte la plataforma en la zona de trabajo del agente. Las rutas están en [`api/workspace.py`](../api/workspace.py) y el contrato en [API_CONTRACTS.md](../../../02_planificacion/API_CONTRACTS.md).

- **Cartera.** Las seis obras salen de [`05_datos/demo/workspace.json`](../../../05_datos/demo/workspace.json) (datos simulados). La ficha, el costo y el plazo de Edificio Providencia los calcula Costos y plazos (`project_overview` y `evaluate_alternative`), no un texto fijo.
- **Casos.** Al arrancar, el agente revisa cada caso del dataset con `revisar_caso`. Los casos nuevos llegan por `POST /api/workspace/reviews`. La revisión entrega estado (`viable`, `no_viable`, `faltan_datos`), tema, motivo, pasos y 2–3 alternativas con borrador. Las cifras se comparan con `comparar_cifras`. El código exige que el estado coincida con la comparación, que las cifras comparadas estén en el texto y que una interferencia o un acceso cerrado se declare no viable.
- **Avisos.** La bandeja tiene correos y publicaciones web simuladas. Cada aviso que se libera lo lee `clasificar_aviso` (categoría, prioridad, semanas del programa, hallazgo, impacto y un caso para revisar) y luego `revisar_caso` propone las alternativas. Se libera uno cada `WORKSPACE_FEED_SECONDS` (45 por defecto; 0 lo apaga), o a pedido con «Revisar ahora», «Simular alertas» o un aviso pegado por el usuario.
- **Actividad.** [`loop.py`](loop.py) avisa el inicio y el fin de cada tarea a sus observadores. El espacio de trabajo publica esa actividad por SSE (`GET /api/workspace/stream`) con proveedor, modelo, origen de la respuesta y agentes de dominio usados.
- **Sin modelo.** Si no hay grabación ni clave, la revisión queda marcada `fallback` y la interfaz usa sus reglas locales, indicándolo en pantalla.

## Interfaz

La app de [`04_frontend/`](../../../04_frontend/README.md) (`/#/proyectos`) usa el espacio de trabajo vivo. La demo guiada (`/demo`) usa las tareas de Providencia:

- muestra el resumen de cada evaluación;
- interpreta la solicitud escrita del mandante (**Interpretar y evaluar**);
- marca el veredicto del agente en la tabla A–D y muestra su propuesta, que llega en segundo plano;
- lee el aviso municipal escrito (**Leer aviso con el agente**) y muestra la respuesta al cierre.

Cada bloque indica el proveedor, el modelo y si la respuesta es grabada o en vivo, o que salió de un cálculo sin modelo.

## Entrenamiento y demo sin red

No hay ajuste fino de pesos: con datos sintéticos de un solo caso no aportaría y quitaría trazabilidad. El agente se entrena con:

- instrucciones por tarea;
- herramientas deterministas;
- verificaciones que devuelven el error al modelo;
- una batería de evaluación con casos del ejercicio de Providencia ([`evals.py`](evals.py)).

```sh
make agent-status   # modelos por nivel y claves configuradas
make agent-eval     # reproduce la batería con las respuestas grabadas, sin red
make agent-record   # llama a los modelos, puntúa y regraba (usa crédito)
```

`make agent-record` guarda cada respuesta en [`05_datos/demo/replay/agent/`](../../../05_datos/demo/replay/agent/) y el informe en [`eval-report.json`](../../../05_datos/demo/replay/eval-report.json). La clave de cada grabación combina la tarea, el modelo, los mensajes y las herramientas. Si cambian un prompt, una herramienta o los datos, hay que volver a grabar. Mientras tanto, la tarea usa su resultado determinista.

Con `DEMO_REPLAY=1` (valor por defecto) la API reproduce esas respuestas sin claves ni red, y el recorrido de la demo queda cubierto:

- evaluaciones 1, 2 y 3;
- la solicitud y el aviso de ejemplo escritos en la interfaz;
- soluciones de la reevaluación;
- avisos relevante, leído desde texto, fuera de fecha, de otro tramo y sin tramo;
- notas de correo;
- los 15 casos y los 17 avisos del espacio de trabajo, incluido el caso que propone cada aviso.

Resultado de la batería (19-12-2026): 56/56 casos aprobados (25 del recorrido de Providencia y 31 del espacio de trabajo). Las tareas simples están grabadas con Mistral directo (`mistral-small-latest`) y las complejas con OpenRouter (`anthropic/claude-sonnet-5.5`). `revisar_caso` y `clasificar_aviso` se grabaron con Mistral directo; un caso (`caso-p06-1`) escaló a OpenRouter (`anthropic/claude-sonnet-5.5`) porque Mistral no pasó las verificaciones. En vivo también se comprobó el respaldo: sin clave de OpenRouter, `mistral-large-latest` resolvió la propuesta de solución y la respuesta al cierre.

## Base de conocimiento (Neon)

Los datos reales que usa el agente viven en Neon, proyecto `groundbreakers`, y no en el repositorio:
el repo es público y la carpeta local `05_datos/kb_groundbreakers/` está en `.gitignore`. La conexión
sale de `DATABASE_URL` en `.env`. El proyecto Vercel `groundzero-cchc` tiene la misma variable como
secreto en Production y Preview.

| Herramienta | Qué devuelve |
|---|---|
| `consultar_norma_zona` | Normas de una zona del PRC (hoy EA5 de Providencia): pisos, altura, constructibilidad, ocupación y subdivisión, con artículo, cuadro y página. También trae incentivos y modificaciones en trámite. |
| `buscar_ordenanza` | Los artículos de la ordenanza más relevantes para una consulta, con página y extracto. Usa la búsqueda de texto de Postgres en español. |
| `comparables_entorno` | Edificios residenciales a 600 m o menos, con precios publicados en UF y m². Aplica la regla de suficiencia: con menos de 3 edificios con precio por unidad, no estima valor de venta. |
| `parametros_demo` | UF del 19-12-2026 según el SII. También los supuestos de margen y de costo sobre venta, marcados como pendientes de validar con un mentor. |

Estas herramientas solo las usa la tarea `consultar_conocimiento` (`POST /api/agent/knowledge` con
`{"question": "..."}`). Las tareas grabadas no cambian: sumarles herramientas cambiaría el hash de sus
respuestas y la demo dejaría de reproducirlas. Para dárselas también a ellas, primero hay que volver
a grabar.

La tarea rechaza citas que no salgan de las herramientas y exige revisión humana cuando la base no
responde. Sin modelo (por ejemplo con `DEMO_REPLAY=1` y sin grabación), responde con los artículos más
relevantes y su página.

Para actualizar los datos:

```bash
make kb-check PYTHON=.venv/bin/python   # valida los JSON locales sin escribir
make kb-load  PYTHON=.venv/bin/python   # reemplaza las tablas kb_* en Neon en una transacción
```

Cada registro trae `origen_dato` (`real`, `sintetico` o `pendiente_validacion_mentor`) y su fuente.
`KB_LIVE_TESTS=1` agrega pruebas contra Neon a `make e2e`.

### Datos reales en los agentes de dominio

Los agentes de `03_backend/data/` también usan la base, a través de una foto que se lee una vez por proceso
(`03_backend/domino/kb/snapshot.py`). La foto se guarda en `data/privado/kb_snapshot.json`, que está fuera
de Git, para que la demo funcione sin red. `KB_SOURCE` decide de dónde sale:

| `KB_SOURCE` | Fuente |
|---|---|
| `auto` (por defecto) | Neon; si no responde, la copia local |
| `cache` | Solo la copia local |
| `neon` | Solo Neon; falla si no responde |
| `off` | Sin datos reales; es lo que usa `make e2e` |

`03_backend/data/datos_reales.py` aplica la foto al caso:

| Agente | Dato real | Efecto |
|---|---|---|
| Normativa | Pisos, altura, constructibilidad, ocupación de suelo y subdivisión de la zona | Además de pisos y altura, informa el terreno mínimo que exige la norma (`verificacion_suelo`). Sin la superficie del predio, queda `NO_VERIFICABLE` |
| Costos | Margen mínimo (supuesto) y UF del día | El costo máximo permitido se recalcula desde el margen |
| Mercado | Edificios con precios por unidad | Reemplaza la comuna sintética del mismo nombre |
| Match, Ingeniería, Plazos | — | Trabajan sobre el proyecto subido (ver abajo) |

Lo que ve el modelo no cambia mientras los valores reales coincidan con el caso (hoy coinciden: 5 pisos,
16 m y 15 %). Los datos nuevos no se le muestran, así que las respuestas grabadas siguen sirviendo.
Si un valor real cambia, las tareas que lo leen dejan de reproducirse y hay que regrabar.

### Match, Plazos e Ingeniería sobre el proyecto subido

Los tres corren en cada evaluación (`POST /api/projects/{id}/evaluations`, cambios y reevaluaciones)
con la ficha de la versión evaluada, sin modelo. Son reglas de `03_backend/data/` y emiten los mismos eventos y
trazas que un agente con modelo (`agent_started`, `agent_finished` y `/api/agent-runs/{evaluacion}-{agente}`).

| Agente | Lee | Entrega |
|---|---|---|
| Match (`03_backend/data/match_proyecto.py`) | La ficha y los proyectos antiguos | Comparables con puntaje por atributo (tipología, superficie, pisos, comuna y materialidad), cuántos tuvieron ajuste sanitario y sus plazos. **Sin proyectos antiguos no se activa** (`agent_skipped`) |
| Plazos (`03_backend/data/agente_plazos.py`) | `plazo_dias` de la ficha, el plazo de cada alternativa y el máximo del mandante | Plazo total por alternativa (holgura, en el límite o excede), aviso si la ficha no trae plazo y comparación con obras antiguas similares (desde 3) |
| Ingeniería (`03_backend/data/agente_ingenieria.py`) | Especialidades y documentos del expediente | Estado de cada etapa (arquitectura, estructura, sanitario, eléctrico, EETT, presupuesto) y qué reabre el cambio de diseño. No usa base de datos |

Los proyectos antiguos son las 10 obras sintéticas de la demo más los expedientes subidos con
`data_origin=historico` (`POST /api/projects/{id}/documents/upload`). Un expediente histórico no
reemplaza la ficha: se guarda en Neon, en la tabla `proyecto_historico` (que `make kb-load` no toca), y
se copia en `data/privado/proyectos_historicos.json`. `GET /api/projects/{id}/history` los lista y
`POST /api/projects/{id}/history/{id}/remove` borra uno.

El resumen de la evaluación recibe estos hallazgos. Si cambian las reglas o los proyectos antiguos,
cambian sus entradas y hay que grabar de nuevo los resúmenes.

`GET /api/agents/data-sources` muestra qué usa cada agente y de dónde sale. `POST
/api/agents/data-sources/reload` vuelve a leer la base después de `make kb-load`.

## Pruebas

```sh
.venv/bin/python -m unittest discover -s 03_backend/tests
```

[`test_agent.py`](../../tests/test_agent.py) cubre, sin red:

- el ruteo por nivel;
- el control de cifras;
- las herramientas;
- el bucle con un modelo falso: correcciones, texto sin herramienta y herramientas desconocidas;
- la grabación y reproducción;
- las rutas nuevas;
- el despachador de correos;
- el recorrido de la interfaz con las respuestas grabadas: ninguna pieza cae al cálculo sin modelo.
