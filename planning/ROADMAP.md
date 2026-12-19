# Roadmap de la hackathon

No hay horario oficial cargado: todo está en **horas de trabajo relativas desde el inicio (H0)**. Cuando se confirme el horario, ingresar la hora real de inicio y la duración en el centro de operaciones (*Ajustes*); el panel general calcula el tiempo restante y el avance esperado.

Supuesto de capacidad: 28 h de trabajo por persona dentro de ~38 h de reloj (descansos escalonados). El alcance comprometido es **P0**; P1 es stretch.

```mermaid
timeline
  title Hitos (horas de trabajo desde H0)
  H0–H4 : M0 Contratos congelados : kickoff, repo, contratos v1, comuna demo
  H4–H10,5 : M1 Esqueleto E2E con stubs : web → API → orquestador stub → DB con SSE
  H10,5–H20,5 : M2 Evaluación inicial real : ingesta, Match, 4 agentes reales
  H20,5–H22,5 : M3 Ciclo +2 pisos : propagación, reevaluación selectiva, alternativas
  H22,5–H24,5 : M4 Feature freeze : monitoreo, E2E, replay offline
  H24,5–H26 : M5 Demo ensayada : ensayo técnico, video, kit de contingencia
  H26–H27,5 : M6 Pitch final : 3 ensayos, deck, entrega
```

## Fases

| Fase | Horas | Objetivo | Lo que se puede demostrar al cerrar |
|---|---|---|---|
| 0. Arranque | H0–H4 | Alcance P0, repo, contratos, decisiones aceptadas, comuna confirmada | Los 3 devs aprueban y validan el fixture compartido |
| 1. Esqueleto | H4–H10,5 | Camino completo con agentes stub y datos fixture | Click en *Evaluar* → nodos cambian de estado → consolidado guardado |
| 2. Inteligencia real | H10,5–H20,5 | Ingesta, Match explicable y 4 agentes reales sobre la demo | Estado preliminar con las 3 fallas plantadas y evidencias |
| 3. Efecto dominó | H20,5–H22,5 | +2 pisos de punta a punta | Cadena causal, cuatro alternativas y B pendiente de evidencia |
| 4. Endurecer | H22,5–H24,5 | Cierre vial simulado, margen, E2E y replay; **feature freeze** | `make e2e` pasa con y sin red |
| 5. Ensayo | H24,5–H26 | Demo en la máquina de presentación, video, laptop B | 2 corridas seguidas sin intervención |
| 6. Pitch | H26–H27,5 | Ensayos cronometrados y entrega | 3 ensayos dentro del tiempo |

## Rituales

- **Stand-up cada 4 h (10 min):** estado de la cadena crítica, bloqueos, hitos en riesgo. Una persona (rotativa) actualiza estados en el centro de operaciones, exporta `tasks.json` y hace commit `chore(plan): …`.
- **Integración:** merge a `main` al menos cada 3 h; los puntos INT-xx se hacen en pareja.
- **Regla de las 2 horas:** si un hito va 2 h atrasado, se aplica el orden de recorte de `DEMO_SCRIPT.md`.
- **Feature freeze en M4:** después solo se corrigen errores y se ensaya.
- **Descansos escalonados:** nunca duermen a la vez los dueños de dos tareas consecutivas de la cadena crítica; Javi y Camilo pueden descansar mientras Lucho y Vicho integran M1, y al revés en M2.

## Plan detallado (generado desde `tasks.json`)

<!-- AUTOGEN:roadmap:start -->
<!-- Sección generada por scripts/build.mjs. No editar a mano. -->

| Hito | Nombre | Meta | Fin según plan | Tareas | Verificación |
|---|---|---|---|---|---|
| M0 | Contratos congelados | H4 | H3 | 10 | Camilo, Lucho y Vicho aprueban ProjectVersion, AgentInput y MatchOutput; fixture común exportable a tipos. |
| M1 | Esqueleto E2E con stubs | H10,5 | H10,25 | 11 | Click en 'Evaluar' muestra los nodos de agentes cambiando de estado y un consolidado persistido. |
| M2 | Evaluación inicial real | H20,5 | H20,25 | 24 | Proyecto demo recibe estado preliminar con hallazgos reales, evidencias y origen de datos. |
| M3 | Ciclo de modificación +2 pisos | H22,5 | H22,25 | 16 | A–D calculadas con objetivos y límites; B queda en revisión con evidencia pendiente. |
| M4 | Feature freeze | H24,5 | H24,25 | 17 | E2E con red y replay offline: cierre relevante, control sin cruce y frontera 300/350/400 UF. |
| M5 | Demo ensayada y respaldada | H26 | H25,75 | 3 | Demo corre 2 veces seguidas sin intervención; video grabado. |
| M6 | Pitch final | H27,5 | H27,25 | 2 | 3 ensayos cronometrados dentro del tiempo; entregables subidos. |
| VIS | Visión de producto | — | — | 4 | Aparece en la diapositiva de visión. |

Alcance comprometido (P0) termina en H27,25; con todo P1 (stretch) H27,75. Capacidad: 28 h de trabajo por persona en 38 h de reloj.

### Secuencia por integrante

**Lucho** (22 h, termina H24,25): CORE-01 (H0–0,75) → CORE-03 (H0,75–2,25) → CORE-07 (H2,25–2,5) → AGT-01 (H2,5–4,5) → AGT-06 (H4,5–6,5) → AGT-03 (H6,5–7,5) → AGT-04 (H7,5–9) → INT-01 (H9,25–10,25) → AGT-05 (H10,25–11,75) → AGT-07 (H11,75–13,75) → AGT-08 (H13,75–15,25) → AGT-10 (H15,25–16,25) → AGT-11 (H16,25–18,75) → AGT-13 (H18,75–20,25) → INT-03 (H20,75–21,75) → INT-05 (H23,25–24,25)

**Camilo** (22 h, termina H25,75): CORE-02 (H0,75–1,75) → CORE-05 (H1,75–2,25) → DATA-01 (H2,25–3,75) → DATA-02 (H3,75–4,75) → DATA-04 (H4,75–6,75) → DATA-07 (H6,75–7,75) → MATCH-01 (H7,75–9,75) → NORM-02 (H9,75–11,75) → COST-01 (H11,75–14,25) → DATA-06 (H14,25–16,75) → AGT-09 (H16,75–18,25) → MATCH-02 (H18,25–19,25) → INT-02 (H19,25–20,25) → AGT-02 (H20,25–21,25) → AGT-15 (H21,25–22,25) → DEMO-04 (H25,25–25,75)

**Vicho** (23 h, termina H25,25): FE-01 (H0,75–1,75) → CORE-04 (H2,25–2,75) → API-01 (H2,75–3,75) → FE-04 (H3,75–6,25) → API-02 (H6,25–7,75) → API-03 (H7,75–9,25) → FE-05 (H9,25–11,25) → FE-03 (H11,25–12,75) → API-05 (H12,75–13,25) → FE-02 (H13,25–14,75) → FE-12 (H14,75–15,25) → API-04 (H15,25–16,75) → FE-07 (H16,75–18,25) → FE-06 (H18,25–19,25) → FE-08 (H19,25–20,75) → FE-09 (H20,75–21,75) → INT-04 (H21,75–23,25) → DEMO-03 (H24,25–25,25)

**Javi** (21,25 h, termina H27,25): RES-04 (H0–0,75) → RES-03 (H0,75–2,25) → RES-01 (H2,25–3) → DATA-05 (H3–5) → NORM-01 (H5–6) → RES-11 (H6–7) → RES-07 (H7–7,75) → RES-05 (H7,75–10,75) → RES-08 (H10,75–11,5) → PITCH-01 (H11,5–12,5) → RES-06 (H12,5–13,5) → PITCH-03 (H13,5–14,5) → PITCH-04 (H14,5–15,5) → PITCH-02 (H20,25–22,25) → DEMO-01 (H22,25–23,25) → DEMO-02 (H24,25–25) → PITCH-05 (H25,25–26,75) → PITCH-06 (H26,75–27,25)

### Cadena crítica

CORE-01 → CORE-03 → CORE-04 → API-01 → FE-04 → API-02 → API-03 → FE-05 → FE-03 → API-05 → FE-02 → FE-12 → API-04 → FE-07 → FE-06 → FE-08 → INT-03 → INT-04 → INT-05 → DEMO-03 → PITCH-05 → PITCH-06


<!-- AUTOGEN:roadmap:end -->
