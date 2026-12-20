# Definición de terminado

Una tarea pasa a **Hecho** en el centro de operaciones solo si cumple su lista general y sus criterios de aceptación propios (`tasks.json`).

## Toda tarea de código

- [ ] Cumple todos sus criterios de aceptación.
- [ ] Respeta los contratos de `API_CONTRACTS.md` (sin campos renombrados; nuevos campos opcionales).
- [ ] Pasan las verificaciones del módulo que existen en el repositorio. Para la API, el agente y el correo, `make e2e`; para el agente, además `make agent-eval`. Para datos, `python 03_backend/data/test_modulos.py`. Para la interfaz, `npm run build` en `04_frontend/`. Para el plan, `npm run check` y `npm test` en `02_planificacion/`.
- [ ] Tiene al menos una prueba de su lógica principal (o un fixture verificado si es UI).
- [ ] Sin secretos ni datos personales en el código, los commits o los logs.
- [ ] Errores manejados: falla de un agente no tumba la evaluación.
- [ ] Revisada por el revisor de la tabla de propiedad e integrada en `main`.
- [ ] Commit con id de tarea (`feat(agents): COST-01 …`).

## Cierre de M0

- [ ] Camilo, Lucho y Vicho validan [el contrato](contracts/schema_demo.json) y [los JSON de intercambio](contracts/mock_data.json) y registran el acuerdo.
- [ ] Match sin comparables da salida válida. Los faltantes y consultas se mantienen pendientes.
- [ ] Se rechaza una ficha de otra versión. Lucho genera tipos y consume el mismo mock.

## Todo agente

- [ ] Implementa `Agent.run(AgentInput) -> AgentOutput` y declara `watches`.
- [ ] Cada hallazgo trae `evidence[]`, `data_origin` y `confidence`.
- [ ] Las cifras se calculan en código; el LLM solo extrae, explica o redacta.
- [ ] Nunca devuelve `cumple` sin antecedentes: usa `no_verificable`.
- [ ] Deja `agent_run` con modelo, tokens, latencia y motivo de activación.
- [ ] Funciona con `DEMO_REPLAY=1`.

## Toda vista del frontend

- [ ] Muestra datos reales de la API (o replay), nunca resultados escritos a mano.
- [ ] Etiqueta de origen de datos visible en cada cifra.
- [ ] Estados de carga, vacío y error.
- [ ] Legible en el proyector (1080p, zoom 125%).

## Todo entregable de investigación o pitch

- [ ] Cada cifra con fuente y estado (verificado, estimación, hipótesis).
- [ ] Las entrevistas registradas sin datos personales y con permiso para citar.
- [ ] Revisado por otro integrante.

## Hito

- [ ] Su verificación (`tasks.json → milestones`) se demostró frente al equipo.
- [ ] El estado del centro de operaciones está exportado y commiteado.

## Demo lista

- [ ] T1–T8 de `DEMO_SCRIPT.md` pasan.
- [ ] Dos corridas seguidas sin intervención en la máquina de presentación.
- [ ] Replay offline probado con la red apagada.
- [ ] Video de respaldo en dos dispositivos.
- [ ] Disclaimer de datos sintéticos y de validación humana visible.
