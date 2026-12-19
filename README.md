# Dominó · Groundbreakers

Dominó ayuda a una oficina técnica a decidir qué alternativa ofrecer cuando cambia el diseño, falta un antecedente o un imprevisto afecta el margen. La propuesta de Groundbreakers corresponde al Track 01 de Hack CChC 2026.

La base del repositorio incluye el centro de operaciones, la planificación, el contrato de datos de la demo y los materiales de referencia. La implementación del producto arranca en CORE-02 y el contrato se acuerda en CORE-01/03.

## Arranque

1. Abrir [el centro de operaciones](planning/ops-center/index.html) en un navegador moderno. Funciona con los datos incluidos en el repositorio.
2. Leer [la organización del proyecto](ORGANIZACION.md) y elegir una tarea de la [lista única del equipo](planning/TASKS.md#tareas-por-integrante).
3. Para trabajar en agentes, API o interfaz, usar el mismo [esquema JSON](planning/contracts/schema_demo.json) y [mock compartido](planning/contracts/mock_data.json).

Para servir el centro localmente desde la raíz del repositorio:

```bash
cd planning
npm run serve
```

Abrir `http://localhost:8765`. El servidor usa Python 3. Para regenerar y comprobar la planificación, usar Node.js 20 o superior desde `planning/`.

```bash
npm run build
npm run check
npm test
```

El centro guarda los cambios en el navegador. Para compartirlos, exportar `tasks.json`, incorporarlo a la rama de trabajo y regenerar los archivos.

## Documentos

| Documento | Qué contiene |
|---|---|
| [Ficha de postulación](FICHA_POSTULACION.md) | Problema, solución y avance listos para pegar en el formulario |
| [Organización](ORGANIZACION.md) | Equipo, responsabilidades, alcance P0, hitos e integración |
| [AGENTS.md](AGENTS.md) | Instrucciones para asistentes de código |
| [Tareas del equipo](planning/TASKS.md) | Las 87 tareas agrupadas por responsable |
| [Planificación](planning/README.md) | Centro de operaciones, fuentes de verdad y trabajo con Git |
| [Arquitectura](planning/ARCHITECTURE.md) | Componentes, datos, estados e integración |
| [Contratos](planning/API_CONTRACTS.md) | Interfaces compartidas, evidencia y responsables |
| [Guion de la demo](planning/DEMO_SCRIPT.md) | Caso Providencia EA5, 90 segundos, pruebas y respaldo |
| [Contexto original](contexto/README.md) | PDF completo, diagramas, brief, mentoría y JSON de referencia |

## Caso de prueba

En una simulación de Providencia EA5, el mandante pide sumar 800 m². El equipo compara cuatro alternativas y reevalúa la oferta cuando un cierre vial afecta las entregas. La demo usa una venta incremental de 21.000 UF y prueba los tres escenarios de acopio frente a un margen mínimo del 15%. La última versión aprobada se conserva mientras la oficina técnica revisa la nueva propuesta.
