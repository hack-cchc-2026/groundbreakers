# Ficha de postulación · GroundZero

## Problema

Cuando un mandante modifica un diseño, la oficina técnica de la constructora debe decidir qué ofrecer, a qué precio y en qué plazo. Para ello, el equipo de estudios de propuestas cruza planos, planillas, presupuestos, cronogramas y aclaraciones que viven en archivos y versiones distintos. Una cota sanitaria ausente puede dejar una partida sin precio. Una obra cercana puede bloquear el acceso de camiones y volver inviable una alternativa que ya se estaba evaluando. Esto obliga a coordinar nuevas revisiones entre especialistas y aumenta el riesgo de comprometer un costo o una fecha con antecedentes incompletos.

## Solución

GroundZero reúne los documentos del proyecto y su historial en una ficha versionada. Un agente recupera antecedentes de obras comparables y explica qué conviene verificar. El orquestador coordina arquitectura, ingeniería, normativa, costos y plazos sobre la misma versión. Cada hallazgo enlaza su fuente y distingue los requisitos incumplidos de los datos que faltan. En el caso simulado de Providencia, el sistema compara cuatro formas de sumar 800 m². Cuando un cierre vial cruza el programa de entregas, recalcula el margen de la oferta y muestra qué cambió. La oficina técnica revisa la evidencia, solicita aclaraciones y decide qué alternativa llevar al mandante.

## Avance actual

El prototipo web ya muestra el caso simulado de Providencia, desde la ficha y el progreso de la evaluación hasta las cuatro alternativas y el efecto del cierre vial en el margen. La selección de una alternativa conserva la versión aprobada mientras espera revisión. Un agente lee solicitudes y avisos escritos, propone la alternativa y responde al cierre vial: Mistral atiende las tareas simples, OpenRouter las complejas y cada cifra sale de los agentes de dominio, no del modelo. Tenemos módulos locales de ingesta, Match, agentes de dominio y versionado SQLite con pruebas. Los próximos pasos son conectar la ingesta a la API, completar la revisión en pantalla y validar el flujo con una constructora en cinco cambios ya resueltos. El piloto medirá tiempo de revisión, alertas confirmadas y omitidas, error de costo y trazabilidad.
