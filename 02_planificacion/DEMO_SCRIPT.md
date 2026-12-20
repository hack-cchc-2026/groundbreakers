<!-- Archivo generado por scripts/build.mjs desde 02_planificacion/data/demo.json y 02_planificacion/contracts/mock_data.json. No editar a mano: edita la fuente y ejecuta `node scripts/build.mjs`. -->

# Guion de demo

## Escenario: 800 m² adicionales en Providencia EA5

Caso ficticio del PDF (pp. 10–14, 17–19): el mandante sugiere +2 pisos. La oficina técnica debe sumar 800 m² construidos, sin exceder 56 días adicionales ni bajar del 15% de margen sobre una venta de 21.000 UF. En la interfaz disponible, el recorrido empieza con la ficha precargada. La carga del expediente, el ajuste libre del costo de acopio y el formulario de decisión humana siguen pendientes.

| Parámetro de zona | Valor |
|---|---|
| Límites base EA5 | 5 pisos y 16 m (PRC, art. 4.3.11, cuadro 16, p. 49) |
| Aplicación predial | Zona supuesta. Ocupación, constructibilidad y distanciamientos requieren evidencia. |

| Proyecto demo (sintético) | Valor |
|---|---|
| Diseño base | 4 × 400 m² = 1.600 m²; 3 m por piso; altura de 12 m |
| Solicitud | 800 m² construidos adicionales; máximo 56 días; venta incremental de 21.000 UF |
| Revisión | Oficina técnica; evidencia sanitaria, estructural, urbanística y de acopio pendiente |

**Valores de referencia (para verificar, no para mostrar):** A: falla altura y pisos. C: falta superficie. D: excede plazo y costo máximo. B: 2.400 m², 15 m, 17.500 UF y 42 días; sigue en revisión. Cierre relevante: acopio 300 UF → 17.800 UF, 49 días y 15,24%; 50 UF de holgura. Con 350 UF queda justo en 15%; con 400 UF, 14,76% y consulta.

### Alternativas del caso simulado

| Escenario | Pisos | Altura (m) | Superficie adicional (m²) | Costo adicional (UF) | Días adicionales |
|---|---|---|---|---|---|
| A · Dos pisos más | 6 | 18 | 800 | 16000 | 56 |
| B · Un piso más y planta ampliada | 5 | 15 | 800 | 17500 | 42 |
| C · Redistribución interior | 4 | 12 | 0 | 12000 | 35 |
| D · Ampliación horizontal | 4 | 12 | 800 | 19000 | 63 |

### Cierre vial y umbral de margen

| Respuesta | Costo adicional (UF) | Días adicionales | Margen sobre venta | Holgura (UF) |
|---|---|---|---|---|
| B sin cierre | 17500 | 42 | 16,67 % | 350 |
| Esperar desvío | 18100 | 63 | 13,81 % | -250 |
| Anticipar y acopiar (300 UF) | 17800 | 49 | 15,24 % | 50 |
| Anticipar y acopiar (350 UF) | 17850 | 49 | 15 % | 0 |
| Anticipar y acopiar (400 UF) | 17900 | 49 | 14,76 % | -50 |

El equipo compara el margen sin redondear. La revisión estructural, sanitaria, urbanística y de disponibilidad de acopio sigue pendiente.

> La interfaz muestra los datos y cálculos de la API. Las cifras salen siempre del código. En el modo replay, el agente usa respuestas grabadas de Mistral y OpenRouter; si falta una grabación, cae a un cálculo sin modelo y la pantalla lo indica.

## Pasos (90 s)

### 1. Abrir la ficha base — 15 s · Camilo

- **Usuario:** Abre la demo de Providencia, reinicia el caso y evalúa la ficha base.
- **Sistema:** Muestra la ficha precargada rev_A con sus fuentes y localizadores. La carga interactiva de documentos es una tarea de integración.
- **Agentes:** —
- **Tareas que lo habilitan:** DATA-05, DATA-06, API-02, FE-02
- **Plan B:** Mostrar el fixture compartido con los localizadores de la ficha.

### 2. Revisar comparables y hallazgos — 15 s · Camilo

- **Usuario:** Consulta el progreso de la evaluación y abre la evidencia de sus hallazgos.
- **Sistema:** Muestra comparables y hallazgos del fixture. El respaldo del caso contiene los siete ajustes sanitarios y la media simulada de 850 UF.
- **Agentes:** Match, Ingeniería
- **Tareas que lo habilitan:** DATA-04, DATA-07, MATCH-01, MATCH-02, FE-03, INT-02
- **Plan B:** Usar salida de replay de la evaluación inicial.

### 3. Comparar cuatro opciones — 20 s · Lucho

- **Usuario:** Pulsa Interpretar y evaluar con la solicitud escrita del mandante, compara A–D y elige B.
- **Sistema:** El agente lee la solicitud como 6 pisos y se reevalúa esa versión. A excede la altura; C no agrega área; D excede plazo y costo. La propuesta del agente recomienda B, que queda pendiente de evidencia profesional.
- **Agentes:** Orquestador, Arquitectura, Normativa, Ingeniería, Costos y Plazos
- **Tareas que lo habilitan:** AGT-04, AGT-05, AGT-10, AGT-11, INT-03
- **Plan B:** Usar la respuesta grabada del agente (DEMO_REPLAY=1) o Evaluar sin agente con el mismo cambio.

### 4. Inyectar cierre vial simulado — 20 s · Vicho

- **Usuario:** Lee con el agente el aviso municipal escrito para el acceso en semanas 3–4 y evalúalo.
- **Sistema:** El agente convierte el aviso en tramo y días. La API detecta el cruce con las entregas, registra la fuente y compara esperar el desvío con anticipar y acopiar. El agente recomienda anticipar el acopio por 300 UF.
- **Agentes:** Monitor, Costos y Plazos
- **Tareas que lo habilitan:** AGT-13, API-04, FE-09, INT-04
- **Plan B:** Usar el aviso del contrato y el replay del agente; el cálculo de margen es determinista.

### 5. Comparar el margen y probar el aviso sin cruce — 20 s · Vicho

- **Usuario:** Compara las filas de 300, 350 y 400 UF. Prueba el aviso sin cruce y verifica la versión aprobada.
- **Sistema:** Muestra margen y holgura calculados por la API. A 400 UF se incumple el margen mínimo. B sigue pendiente y rev_A permanece aprobada.
- **Agentes:** Orquestador, Costos y Plazos
- **Tareas que lo habilitan:** COST-01, FE-08, FE-09, INT-05
- **Plan B:** Usar video offline del recorrido y mostrar las entradas del cálculo.

## Datos necesarios

- Expediente base sintético: plano PDF, EETT, presupuesto Excel, programa, solicitud y CIP simulado (DATA-05).
- Diez históricos sintéticos comparables y un descarte, con siete ajustes sanitarios trazables (DATA-04).
- Dos límites base EA5 con fuente municipal y aplicabilidad predial pendiente (NORM-01).
- Aviso de cierre simulado para semanas 3–4, control semanas 7–8 y caso con ubicación desconocida (AGT-13).
- Contratos de intercambio y fixture de Providencia en 02_planificacion/contracts/.

## Pruebas

| Id | Prueba | Cómo |
|---|---|---|
| T1 | Reset determinista | Dos POST /demo/reset seguidos dejan el mismo estado. |
| T2 | Evaluación inicial | Termina en < 90 s con red y muestra las 3 fallas plantadas. |
| T3 | +2 pisos | Resultado crítico con cita para seis pisos y 18 m; costo y plazo incrementales trazables. |
| T4 | Activación selectiva | Cambio de terminaciones no activa al Normativo; aviso vial relevante solo activa el alcance logístico. |
| T5 | Alternativas | A falla altura, C superficie y D plazo y margen; B queda pendiente con fuentes. |
| T6 | Replay offline | Demo completa con red apagada y DEMO_REPLAY=1. |
| T7 | SSE | Reconexión sin perder eventos; fallback a polling. |
| T8 | Proyector | Legible a 1080p y con zoom 125%. |
| T9 | Cierre y control negativo | Cruce en tramo y semanas 3–4 dispara reevaluación; semanas 7–8 o tramo distinto restauran B original. Sin tramo conocido, abrir consulta. |
| T10 | Margen y versión aprobada | Acopio 300/350/400 UF da 15,24%/15,00%/14,76%; 350 cumple al límite. Última versión aprobada se conserva. |

## Contingencia

| Si falla | Hacer |
|---|---|
| API del LLM o red | DEMO_REPLAY=1 (respuestas producidas por los agentes en ensayos). |
| Ingesta | INGEST_FALLBACK=1 con ficha de referencia. |
| SSE | Polling cada 1 s. |
| Postgres/Docker | SQLite (sin vectores) o laptop B. |
| Frontend roto | Video de respaldo + capturas por paso. |
| Laptop de demo | Laptop B con repo, seed y replay. |

## Checklist final

- [ ] make seed y reset probados 2 veces
- [ ] Caché de replay regenerada tras el último cambio de prompts
- [ ] Red apagada: demo completa en replay
- [ ] Zoom y fuentes ajustados al proyector
- [ ] Notificaciones del sistema desactivadas
- [ ] Video de respaldo en 2 dispositivos
- [ ] Laptop B probada
- [ ] Hotspot del celular configurado
- [ ] Responsables de cada paso definidos
- [ ] Disclaimer de datos sintéticos visible
- [ ] Recorrido central de 90 s y corte de 60 s ensayados.

## Orden de recorte si falta tiempo

1. **Conectores y mapas de obras reales (EXT-01, FE-10, NORM-03)** — Aviso vial simulado y control negativo en P0.
2. **Embeddings (DATA-08)** — Match con atributos + full-text sigue siendo explicable.
3. **Revisión periódica programada (AGT-16)** — Monitoreo por eventos sigue activo.
4. **RFIs, verificador de correcciones, informe exportable (AGT-17, AGT-19, API-06)** — Hallazgos de información faltante siguen visibles.
5. **Ingesta real de PDF (DATA-06 → fallback)** — Ficha de referencia; el resto del flujo es real.
6. **Agente de Arquitectura fusionado en Ingeniería** — 3 agentes de dominio en lugar de 4.

**Nunca recortar:** Versión, fuentes y evidencia; Caso A–D y consulta sanitaria; Cierre vial simulado, control sin cruce y decisión de margen; Revisión humana y replay offline.
