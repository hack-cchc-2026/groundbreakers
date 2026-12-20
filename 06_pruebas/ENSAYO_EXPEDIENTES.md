# GroundZero · Ensayo local de expedientes

Seis expedientes sintéticos (54 PDF) en `04_frontend/src/test-fixtures/` para ensayar la lectura de láminas, el historial de Match y el asistente de nuevo proyecto. Son datos simulados, sin credenciales ni datos privados.

## Cómo repetir la prueba

En la raíz del repositorio, con Python 3.14 y Node 22 (versiones usadas en el ensayo), abre una terminal y ejecuta

```sh
python3 -m venv .venv
.venv/bin/python -m pip install -r 03_backend/requirements-test.txt
KB_SOURCE=off DEMO_REPLAY=1 MAIL_AUTO=0 MAIL_TRANSPORT=outbox DOMINO_WEB_ORIGINS=http://127.0.0.1:5187 API_PORT=8017 make api PYTHON=.venv/bin/python
```

En otra terminal ejecuta

```sh
cd 04_frontend
npm ci
VITE_DOMINO_API_URL=http://127.0.0.1:8017 npm run dev -- --host 127.0.0.1 --port 5187 --strictPort
```

Abre [el catálogo de prueba](http://127.0.0.1:5187/?ensayo=1#/proyectos). Si esos puertos ya están activos con esta versión, basta con abrir la página. En Nuevo proyecto selecciona un código. Los botones aparecen solo en desarrollo con ensayo=1. Usan los mismos PDF del selector de archivos. Los JSON sirven para verificar resultados y no se suben.

## Resultados comprobados en Chrome y la API

| Expediente | PDF | Comprobación |
|---|---:|---|
| PR-A01 · Providencia | 10 | Base de 4 pisos y 1.600 m². Terreno desconocido. El cambio cuesta 17.800 UF y toma 49 días. |
| NU-A02 · Ñuñoa | 8 | Se cargaron desde el selector de Chrome. El proyecto conserva el aviso de falta de plano eléctrico al crearlo. Plazo de 48 días. |
| LC-A03 · Las Condes | 9 | 2.100 m² de base, costo del cambio de 8.500 UF y plazo de 47 días. Sin referencias ingresadas. |
| PR-H09 · Los Quillayes | 9 | 5 pisos, 1.900 m² ejecutados, 56 días y ajuste sanitario de 1.050 UF. Similitud del 91,8 % con PR-A01. |
| PR-H10 · Umbral Oriente | 9 | 1.990 m² ejecutados, ajuste sanitario de 0 UF y abono de 155 UF separado. Similitud del 90,7 %. |
| PR-H11 · Oficinas Plaza Interior | 9 | Se excluye por tipología frente al residencial PR-A01. |

En la creación de PR-A01, activa las referencias y agrega los tres grupos históricos por separado. Al volver a abrir el catálogo, el proyecto importado se distingue del ejemplo de Providencia por sus cero casos iniciales. Revisa Coincidencias. Una referencia repetida se bloquea antes de crear la obra.

El asistente guarda el resultado de cada comparación en el navegador y deja el historial general intacto. En el panel de historial general, los nombres con prefijo como PR-H09_ se agrupan en una única obra. Las fichas independientes sin código conservan el flujo de un archivo por obra. El backend valida los grupos y conserva la ficha activa. La prueba de guardado general utiliza un directorio temporal y verifica que invertir el orden y repetir archivos no genere otra obra.

Los abonos de cierre se registran como ajustes firmados en el detalle del cambio. El precio unitario del contrato sigue siendo no negativo. Los PDF deben contener texto digital. La verificación de presencia documental no constituye revisión profesional. Este ensayo no verifica OCR, importación BIM, correo externo, escritura en Neon ni modelos en vivo.

## Pruebas desde la raíz

```sh
.venv/bin/python 06_pruebas/prueba_expedientes.py
make e2e PYTHON=.venv/bin/python
KB_SOURCE=off make agent-eval PYTHON=.venv/bin/python
.venv/bin/python 03_backend/data/test_modulos.py
(cd 04_frontend && node --test tests/*.test.js && npm run build)
```

La muestra de 54 PDF pasó. El backend aprobó 129 pruebas de 135 y omitió tres consultas en vivo a Neon y tres pruebas del servidor MCP opcional. El frontend aprobó 74 pruebas. La evaluación del agente aprobó 56 de 56 en modo de reproducción. La capa de datos pasó. Vite compiló con una advertencia sobre el tamaño de algunos paquetes.
