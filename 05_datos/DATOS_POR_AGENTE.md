# Datos que necesita cada agente (3 comunas)

Lista para salir a buscar. Las comunas supuestas son **Providencia, Ñuñoa y Las Condes**; si cambian, la lista es la misma.

Reglas al cargar cualquier dato:
- Guardar archivo, página o celda (localizador) y fecha de consulta. Sin eso, el dato no entra.
- `null` = no se encontró, `0` = se encontró y vale cero, y una lista vacía = se buscó y no hay resultados.
- Lo público va a `01_contexto/`. Lo privado (datos de constructoras, cotizaciones reales) va a `01_contexto/privado/` o `data/privado/`, nunca a Git.
- Si no se encuentra, se deja sintético y marcado como tal.

Prioridad: **P0** la usa la demo; **P1** mejora el resultado.

## Estado al 19-12-2026

Ya cargado en la base de conocimiento (Neon), solo para Providencia:
- norma EA5;
- 200 artículos de la ordenanza;
- 8 edificios, 3 de ellos con precios por unidad;
- UF del día;
- margen y rango de costo sobre venta, como supuestos.

Lo que más falta, en orden:
1. **Superficie del terreno del predio de Providencia** (m²): sin ella, Normativa no puede verificar constructibilidad ni ocupación de suelo. Hoy solo informa que B exige al menos 2.000 m².
2. **Pisos de los 7 edificios cercanos que no los tienen**: con menos de 3, Mercado no compara la altura con el entorno.
3. **Cota y pendiente del predio.**
4. **Costo de ampliación en UF/m²** (está en la base, pero sin valor).
5. **Validación con un mentor** del margen de 15 % y del rango de 35–50 %.
6. **Ñuñoa y Las Condes**: norma de la zona y edificios. Hoy son sintéticas.

## Normativa

Por comuna, para la zona del predio:

| Dato | Unidad | Prioridad | Dónde buscar |
|---|---|---|---|
| Zona del PRC del predio | código de zona | P0 | Plano regulador comunal (sitio de la municipalidad o IDE MINVU) |
| Altura máxima y pisos máximos | m, pisos | P0 | Ordenanza local del PRC, cuadro de la zona (anotar artículo y página) |
| Coeficiente de constructibilidad | m² construidos / m² de terreno | P0 | Ordenanza local |
| Coeficiente de ocupación de suelo | fracción | P0 | Ordenanza local |
| Distanciamientos y rasantes | m, grados | P1 | Ordenanza local; OGUC art. 2.6.3 si la ordenanza no lo fija |
| Superficie del terreno del predio | m² | P0 | CIP o rol SII (para el caso demo puede ser supuesto) |
| CIP de un predio de ejemplo | PDF | P1 | DOM de cada comuna (muestra pública o supuesto declarado) |

## Mercado (agente nuevo)

Por comuna, alrededor de un predio de referencia (radio de 600 m):

| Dato | Unidad | Prioridad | Dónde buscar |
|---|---|---|---|
| Edificios cercanos: nombre, distancia, pisos, altura, destino, estado | m, pisos, m | P0 | Permisos de edificación georreferenciados del INE (Geodatos Abiertos); OpenStreetMap para la altura; recorrido en Google Street View |
| Precio de venta de departamentos nuevos por edificio | UF/m² | P0 | Fichas públicas de proyectos en venta; revisar a mano y anotar la fecha (no hacer scraping de portales) |
| Precio promedio de vivienda nueva por comuna | UF/m² | P0 | Informes de mercado inmobiliario de la CChC; prensa que los cita |
| Permisos recientes en la comuna (últimos 3 años) | n.º, m² | P1 | INE, permisos de edificación |
| Cota y pendiente del predio | m, % | P0 | Modelo de elevación público (ALOS PALSAR 12,5 m o SRTM 30 m); IDE Chile |
| Relación precio de construcción / valor de venta | % | P1 | Literatura de la CChC o criterio de un mentor; hoy es un supuesto de 35–50 % |
| Factor vendible (superficie útil / construida) | fracción | P1 | Fichas de proyectos o criterio de un mentor; hoy es un supuesto de 0,8 |

## Costos

| Dato | Unidad | Prioridad | Dónde buscar |
|---|---|---|---|
| Costo de construcción por m² de ampliación (vertical y horizontal) | UF/m² | P0 | Tabla de valores unitarios de construcción del MINVU (referencia oficial); índices de costo de la CChC; mentor |
| Valor de la UF a la fecha de la demo | CLP | P0 | Banco Central o CMF |
| Precio de partidas críticas (tubería sanitaria, hormigón, acero) | UF por unidad | P1 | Listas de precios públicas de proveedores; cotización simulada si no hay |
| Margen mínimo habitual de la constructora | % | P0 | Mentor (hoy 15 %) |

## Plazos y monitoreo del entorno

| Dato | Unidad | Prioridad | Dónde buscar |
|---|---|---|---|
| Avisos de cierres viales u obras en la vía, por comuna | fecha, tramo, semanas | P0 | Sitio de la municipalidad, UOCT y SEREMI de Transportes (desvíos de tránsito) |
| Rendimiento de obra gruesa por m² | m²/semana | P1 | Mentor o literatura técnica |
| Costo y plazo de acopio anticipado | UF, semanas | P1 | Mentor; hoy son supuestos (300–400 UF, 1 semana) |

## Ingeniería

| Dato | Unidad | Prioridad | Dónde buscar |
|---|---|---|---|
| Empresa sanitaria y condiciones de factibilidad por comuna | texto | P1 | Sitio de la sanitaria que atiende el sector (verificar cuál: en Las Condes puede ser Aguas Cordillera) |
| Plano sanitario del edificio de ejemplo | PDF | P0 | Privado: se mantiene sintético |
| Exigencia de revisión estructural independiente | texto | P1 | Ley 20.703 y OGUC |

## Match, Plazos e Ingeniería: salen del proyecto subido

Estos tres agentes no necesitan base de datos pública: leen el expediente que sube el equipo.
- **Match** necesita proyectos antiguos. Se suben como expediente con origen `historico` y quedan en Neon. Mientras más campos traigan (tipología, comuna, pisos, superficie total, materialidad, plazo), mejor el puntaje. Sin proyectos antiguos, Match no se activa.
- **Plazos** necesita el `plazo_dias` en el expediente. Sin él, avisa que falta.
- **Ingeniería** necesita que el expediente declare `especialidades` y `documentos_presentes` (memoria de cálculo, plano sanitario, plano eléctrico, EETT, presupuesto).

## Match (historial de obras)

| Dato | Unidad | Prioridad | Dónde buscar |
|---|---|---|---|
| Obras anteriores con ajustes sanitarios: uso, comuna, superficie, sobrecosto, partida | m², UF | P0 | Privado de la constructora: se mantiene sintético. Si un mentor comparte casos reales, van a `data/privado/` |

## Arquitectura

| Dato | Unidad | Prioridad | Dónde buscar |
|---|---|---|---|
| Línea base del edificio de ejemplo por comuna: pisos, planta, altura | pisos, m², m | P0 | Supuesto coherente con la zona del PRC de cada comuna |
| Superficie adicional que pide el mandante | m² | P0 | Caso demo (hoy 800 m²) |
