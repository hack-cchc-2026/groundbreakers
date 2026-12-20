# 02_planificacion/ — Centro de operaciones del equipo GroundZero

Planificación, arquitectura y centro de operaciones para la hackathon CChC (Track 1). Permite que Lucho, Camilo y Vicho programen en paralelo mientras Javi valida el problema y arma el pitch. El recorrido web de Providencia ya funciona con la API de demo. `03_backend/data/` reúne la ingesta y los agentes de dominio como módulos locales, y el agente de `03_backend/domino/agent` los usa como herramientas con Mistral y OpenRouter. Consulta el [README del producto](../README.md) para levantar la demo y [Organización](ORGANIZACION.md#estado-del-producto-en-main) para ver las integraciones pendientes.

Toda la carpeta está versionada: centro de operaciones, `tasks.json`, `data/`, `scripts/`, `tests/` y `contracts/`. Los documentos marcados como generados se regeneran con `npm run build`.

## Abrir el centro de operaciones

No necesita instalar nada.

**Opción A — doble click:** abrir `02_planificacion/ops-center/index.html` en Chrome, Edge, Firefox o Safari.

**Opción B — servidor local** (recomendado si el navegador bloquea `localStorage` en `file://`):

```bash
cd 02_planificacion
python3 -m http.server 8765 --directory ops-center
# abrir http://localhost:8765
```

o `npm run serve` dentro de `02_planificacion/` (usa el mismo comando).

Vistas: Guía rápida · Panel general · Kanban · Cronograma (Gantt) · Equipo (una por integrante) · Arquitectura · Stack · Demo · Investigación · Pitch · Decisiones · Ajustes y exportar. Atajo: `/` enfoca la búsqueda.

> **Los cambios hechos en el centro de operaciones se guardan solo en ese navegador** (`localStorage`). No se sincronizan entre dispositivos ni con el equipo.

## Cómo colaborar

La fuente de verdad son los archivos JSON de esta carpeta; todo lo demás se genera desde ellos.

| Fuente | Contiene | Genera |
|---|---|---|
| `tasks.json` | backlog (87 tareas), integrantes, hitos, ajustes | `TASKS.md`, secciones de `ROADMAP.md`, `ops-center/data.js` |
| `data/architecture.json` | componentes, flujos, estados, eventos, ciclo de monitoreo | sección de `ARCHITECTURE.md` |
| `data/stack.json`, `data/stack_decisions.json` | alternativas investigadas y decisiones | sección de `TECH_STACK.md` |
| `data/research.json`, `data/evidence.json`, `data/sources.json` | hipótesis, guion, evidencia, fuentes chilenas, comuna demo | sección de `RESEARCH_PLAN.md` |
| `data/competitors.json` | Competidores, mercado y herramientas | sección de `COMPETITIVE_ANALYSIS.md` |
| `data/pitch.json`, `data/demo.json`, `data/decisions.json`, `data/risks.json` | pitch, demo, decisiones, riesgos | `PITCH.md`, `DEMO_SCRIPT.md`, `DECISIONS.md`, `RISKS.md` |
| `contracts/schema_demo.json`, `contracts/mock_data.json` | contrato y caso compartido | guion y datos empaquetados del centro de operaciones |
| `data/guide.json` | respuestas rápidas y diferenciadores | vista *Guía rápida* |

Flujo para compartir cambios de estado:

1. En el centro de operaciones: **Exportar** → descarga `tasks.json` con tus cambios.
2. Reemplazar `02_planificacion/tasks.json` por el descargado.
3. Regenerar y probar:
   ```bash
   cd 02_planificacion
   node scripts/build.mjs   # o: npm run build
   node --test tests/*.test.mjs       # o: npm test
   ```
4. Commit: `chore(plan): estados del stand-up H8`.
5. El resto hace `git pull` y recarga la página (si importaron un `tasks.json` antes, *Ajustes → Descartar cambios locales*).

Las decisiones y entrevistas registradas en la página también quedan solo en el navegador: *Ajustes → Respaldo completo* o *Descargar resumen .md* para pasarlas a `data/decisions.json` o a `research/`.

Partes `<!-- AUTOGEN:… -->` de los `.md` y los archivos marcados "Archivo generado" no se editan a mano: se edita el JSON y se ejecuta el build. El resto del texto de los `.md` sí se edita a mano.

Alternativa con sincronización real (requiere autorización del equipo antes de publicar): publicar el centro como artifact privado de claude.ai con base de datos compartida, o pasar el backlog a GitHub Issues/Projects con `gh`.

## Requisitos

- Navegador moderno para el centro de operaciones.
- Node.js ≥ 20 para `build` y `test` (probado con Node 24). Sin dependencias npm.
- Opcional: Chrome/Chromium para la prueba de humo de las vistas (`tests/browser.test.mjs`; se omite si no lo encuentra, o define `CHROME_BIN`).

## Documentos

| Archivo | Para qué |
|---|---|
| `PROJECT_CONTEXT.md` | Qué construimos, problema, cliente, MVP, diferenciadores, críticas a las hipótesis |
| `ARCHITECTURE.md` | Arquitectura general y multiagente, diagramas, estados, eventos, errores, seguridad, testing, repo, git |
| `API_CONTRACTS.md` | Modelos Pydantic, endpoints REST, eventos SSE, contratos entre personas |
| `DATA_MODEL.md` | 12 tablas, diagrama ER, índices, versionamiento, origen de datos |
| `TASKS.md` | Lista única de tareas por integrante, con plan, cadena crítica y criterios de aceptación |
| `ROADMAP.md` | Fases, hitos, rituales, secuencia por integrante |
| `TEAM_RESPONSIBILITIES.md` | División del trabajo y por qué; entregables de Javi que desbloquean |
| `TECH_STACK.md` | Tres stacks, recomendación, contingencia, alternativas por categoría |
| `RESEARCH_PLAN.md` | Plan de Javi, hipótesis, guion de entrevistas, evidencia, fuentes chilenas |
| `COMPETITIVE_ANALYSIS.md` | Matriz competitiva y mercado |
| `PITCH.md` | Estructura, guiones de 60 s / 3 min / 5 min, preguntas del jurado |
| `DEMO_SCRIPT.md` | Escenario, guion de 90 s, pruebas, contingencia, orden de recorte |
| `RISKS.md` · `DECISIONS.md` · `DEFINITION_OF_DONE.md` | Riesgos, decisiones (ADR) y criterios de terminado |

## Estructura

```text
02_planificacion/
├── tasks.json              # backlog canónico
├── contracts/              # esquema y mock compartidos de la demo
├── data/*.json             # arquitectura, stack, investigación, pitch, demo, decisiones, riesgos
├── ops-center/             # index.html, styles.css, app.js, schedule.js, data.js (generado)
├── scripts/build.mjs       # genera data.js y los .md
├── tests/                  # node --test
└── *.md                    # documentación
```
