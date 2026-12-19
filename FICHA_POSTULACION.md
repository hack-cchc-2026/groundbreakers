# Ficha de postulación · GroundZero

## Problema

Cuando un mandante modifica un diseño, la oficina técnica de la constructora debe decidir qué ofrecer, a qué precio y en qué plazo. Para ello, el equipo de estudios de propuestas cruza planos, planillas, presupuestos, cronogramas y aclaraciones que viven en archivos y versiones distintos. Una cota sanitaria ausente puede dejar una partida sin precio. Una obra cercana puede bloquear el acceso de camiones y volver inviable una alternativa que ya se estaba evaluando. Esto obliga a coordinar nuevas revisiones entre especialistas y aumenta el riesgo de comprometer un costo o una fecha con antecedentes incompletos.

## Solución

GroundZero reúne los documentos del proyecto y su historial en una ficha versionada. Un agente recupera antecedentes de obras comparables y explica qué conviene verificar. El orquestador coordina arquitectura, ingeniería, normativa, costos y plazos sobre la misma versión. Cada hallazgo enlaza su fuente y distingue los requisitos incumplidos de los datos que faltan. En el caso simulado de Providencia, el sistema compara cuatro formas de sumar 800 m². Cuando un cierre vial cruza el programa de entregas, recalcula el margen de la oferta y muestra qué cambió. La oficina técnica revisa la evidencia, solicita aclaraciones y decide qué alternativa llevar al mandante.

## Avance actual

Tenemos definida la propuesta, el flujo de agentes y un caso simulado en Providencia con cuatro alternativas, siete antecedentes sanitarios trazables y un cierre vial que afecta el margen. Contamos con un centro de operaciones para coordinar el trabajo, un guion de demo de 90 segundos y un esquema JSON con datos de prueba para que ingesta, orquestación e interfaz usen la misma información. Ya verificamos la consistencia del esquema y los cálculos de referencia. Falta implementar e integrar el flujo del producto, ensayarlo con y sin conexión y validarlo con una constructora en cinco cambios ya resueltos. El piloto medirá tiempo de revisión, alertas confirmadas y omitidas, error de costo y trazabilidad.
