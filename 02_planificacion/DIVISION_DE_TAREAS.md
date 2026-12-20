# División de tareas del equipo

## Desarrollo del MVP

### Camilo · Datos y agentes de dominio

- Implementar la base de datos, el versionado de proyectos y la ingesta e indexación de documentos.
- Desarrollar la búsqueda de proyectos históricos similares (Match) y los agentes Normativo, de Costos y Plazos y de Ingeniería.
- Probar la lógica de esos módulos y preparar la reproducción de respuestas grabadas para la demo sin conexión.

### Vicente (Vicho) · API e integración técnica

- Implementar la API que conecta la interfaz con el sistema de agentes y transmite el progreso de cada evaluación en vivo.
- Mantener los contratos compartidos y coordinar la integración entre los módulos de datos, agentes, API e interfaz.
- Preparar la carga y el reinicio de los datos de demo, probar el flujo de punta a punta y coordinar el ensayo técnico.
- Implementar el runtime LLM, las trazas de ejecución, la consolidación de resultados, el agente de Arquitectura, la lógica de alternativas y el monitoreo, y el correo del proyecto.

### Lucho · Frontend y orquestación

- Desarrollar el frontend y la interfaz, incluidas las pantallas para evaluar un proyecto, editarlo, comparar versiones, revisar alternativas y ver alertas de monitoreo.
- Generar los tipos TypeScript y los mocks del frontend a partir de los contratos.
- Implementar el orquestador y el grafo de dependencias que determina qué evaluaciones se vuelven a ejecutar tras un cambio.

## Javi · Pitch e investigación de datos

- Verificar la normativa de la zona elegida para la demo en Providencia, documentar sus fuentes y definir rangos realistas para los datos históricos.
- Preparar el caso de demo con antecedentes y fallas predefinidas. Entregar a Camilo el caso, las reglas normativas y los rangos para la ingesta y las evaluaciones.
- Entrevistar a profesionales y verificar la evidencia y los referentes competitivos que se usarán en el pitch.
- Preparar la presentación, los guiones del pitch y la demo, las respuestas a posibles preguntas del jurado y el video de respaldo. Coordinar con Lucho el recorrido por la interfaz y con Vicente el ensayo técnico.

Camilo, Vicente y Lucho revisan el contrato y los datos de ejemplo comunes al inicio para que cada módulo pueda avanzar en paralelo.

Las trazas, la consolidación, el agente de Arquitectura, las alternativas y el monitoreo pasaron de Lucho a Vicente para que el frontend completo quepa en las 28 h del plan ([D-016](DECISIONS.md#d-016--lucho-lleva-el-frontend-vicho-api-contratos-e-integración)).
