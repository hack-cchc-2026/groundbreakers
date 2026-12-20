import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync, writeFileSync} from 'node:fs'
import {consolidate, estadoGeneral, ESTADOS, reportMark, reportable, settleEvaluation, verified} from '../src/informe.js'

// Flujo completo de PR-A21 con evaluaciones reales del backend (03_backend/tests/test_informe.py las genera) y la
// misma conciliación de casos que hace la app. Los informes resultantes quedan en un fixture que la prueba del
// backend envía por /api/notify/informe para comparar el correo y el PDF con lo que muestra la app.
// UPDATE_INFORME=1 vuelve a escribir ese fixture.
const evaluations = JSON.parse(readFileSync(new URL('./fixtures/informe-evaluaciones-pr-a21.json', import.meta.url)))
const reportsFile = new URL('./fixtures/informe-reportes-pr-a21.json', import.meta.url)
const T0 = Date.UTC(2026, 11, 20, 6, 0)  // 20-12-2026 03:00, hora de Chile
const project = version => ({id: 'pr-a21', name: 'Patio El Avellanito', location: 'Providencia', versions: Array.from({length: version}, (_, i) => ({id: i + 1}))})
const at = minutes => T0 + minutes * 60000

function flow() {
  const out = []
  // Prueba 1: crear el proyecto con los ocho PDF originales.
  const creation = {...evaluations.inicial, at: at(0), motivo: {tipo: 'creacion', at: at(0)}}
  let step = settleEvaluation([], creation, {project: 'pr-a21', version: 1, at: creation.at})
  assert.equal(step.report, true)
  out.push({nombre: 'creacion', informe: consolidate({project: project(1), evaluation: creation, cases: step.items, motivo: creation.motivo})})
  // Prueba 2: Drive trae ARQ-01 R02 (mismo archivo, nueva revisión).
  const drive = {...evaluations.plano_r02, at: at(10), motivo: {tipo: 'drive', at: at(10), archivos: ['PR-A21_ARQ-01_Corte_y_planta.pdf']}}
  step = settleEvaluation(step.items, drive, {project: 'pr-a21', version: 2, at: drive.at})
  assert.equal(step.report, true)
  out.push({nombre: 'plano_r02', informe: consolidate({project: project(2), evaluation: drive, cases: step.items, motivo: drive.motivo})})
  // Prueba 4: un archivo cambia de huella sin datos nuevos y el Caso 002 sigue abierto.
  const minor = {...evaluations.cambio_irrelevante, at: at(20), motivo: {tipo: 'drive', at: at(20), archivos: ['PR-A21_SAN-01_Sanitario.pdf']}}
  step = settleEvaluation(step.items, minor, {project: 'pr-a21', version: 3, at: minor.at})
  assert.equal(step.events.length, 0)
  assert.equal(step.report, true)
  out.push({nombre: 'cambio_irrelevante', informe: consolidate({project: project(3), evaluation: minor, cases: step.items, motivo: minor.motivo})})
  const pending = step.items
  // Prueba 3: aprobar la corrección de MEM-01. El informe espera la verificación completa y sale con ella.
  const correction = {...evaluations.correccion, at: at(31), motivo: {tipo: 'correccion', at: at(30), archivos: ['PR-A21_MEM-01_Memoria.pdf'], clave: 'mem-01'}}
  step = settleEvaluation(step.items, correction, {project: 'pr-a21', version: 4, at: correction.at})
  assert.equal(step.verify, true, 'con todos los casos cerrados se verifica antes de informar')
  assert.equal(step.report, false, 'no se anuncia antes de terminar la verificación')
  const check = verified(correction, evaluations.verificacion, at(32))
  step = settleEvaluation(step.items, check, {project: 'pr-a21', version: 4, at: check.at})
  assert.equal(step.verify, false)
  assert.equal(step.report, true)
  out.push({nombre: 'correccion_verificada', informe: consolidate({project: project(4), evaluation: check, cases: step.items, motivo: check.motivo})})
  // Prueba 5: la evaluación de un cambio de Drive falla; los casos pendientes de antes siguen vigentes.
  const motivo = {tipo: 'drive', at: at(40), archivos: ['PR-A21_EST-01_Estructura.pdf']}
  out.push({nombre: 'evaluacion_fallida', informe: consolidate({project: project(3), evaluation: null, cases: pending, motivo,
    failure: {at: at(40), motivo, detalle: 'La API de evaluación no respondió (HTTP 503).'}})})
  return out
}

const reports = flow()
const byName = Object.fromEntries(reports.map(r => [r.nombre, r.informe]))

test('Prueba 1: al crear, 1 incumplimiento normativo y 1 caso abierto con 16,50 m frente a 16 m', () => {
  const r = byName.creacion
  assert.equal(r.estado, ESTADOS.normativo)
  assert.equal(r.evaluacion.estado_expediente, 'NO CUMPLE')
  const [h] = r.hallazgos
  assert.equal(r.hallazgos.length, 1)
  assert.deepEqual([h.tipo, h.caso, h.agente, h.prioridad, h.valor, h.esperado], ['normativa', 1, 'Normativa', 'Alta', '16,50 m', '16,00 m'])
  assert.match(h.explicacion, /excede en 0,50 m/)
  assert.equal(h.documento, 'ARQ-01 R01')
  assert.match(h.ubicacion, /pág\. 1/)
  assert.match(h.fuente, /Ordenanza Local de Providencia/)
  assert.equal(r.casos.abiertos.length, 1)
  assert.equal(r.casos.cerrados.length, 0)
  assert.equal(r.cambios, null)
  assert.equal(r.evaluacion.documentos, 8)
  assert.deepEqual(r.evaluacion.agentes.filter(a => a.ejecutado).map(a => a.agente), ['Normativa', 'Ingeniería', 'Costos', 'Plazos', 'Mercado', 'Match'])
  assert.equal(r.proyecto.comuna, 'Providencia')
})

test('Prueba 2: el plano R02 resuelve el Caso 001 y abre el Caso 002 por la memoria desactualizada', () => {
  const r = byName.plano_r02
  assert.equal(r.estado, ESTADOS.correcciones)
  assert.deepEqual([r.cambios.resueltos, r.cambios.nuevos], [[1], [2]])
  const [file] = r.cambios.archivos
  assert.deepEqual([file.archivo, file.estado, file.revision_anterior, file.revision], ['PR-A21_ARQ-01_Corte_y_planta.pdf', 'modificado', 'R01', 'R02'])
  assert.deepEqual(file.valores, [{nombre: 'Altura total', antes: '16,50 m', despues: '15,50 m'}])
  const [h] = r.hallazgos
  assert.deepEqual([h.tipo, h.caso, h.valor, h.esperado, h.documento], ['documental', 2, '16,50 m', '15,50 m', 'MEM-01 R01'])
  assert.match(h.titulo, /Memoria descriptiva desactualizada/)
  assert.ok(h.correccion.some(step => /MEM-01|altura total de 16,50 m a 15,50 m/.test(step)))
  assert.deepEqual(r.casos.abiertos.map(c => c.numero), [2])
  assert.deepEqual(r.casos.cerrados.map(c => c.numero), [1])
  assert.deepEqual(r.evaluacion.agentes.filter(a => a.ejecutado).map(a => a.agente), ['Normativa', 'Ingeniería'])
})

test('Prueba 3: tras aprobar y verificar, 2 casos cerrados, 0 abiertos y válido para los controles verificados', () => {
  const r = byName.correccion_verificada
  assert.equal(r.estado, ESTADOS.valido)
  assert.equal(r.evaluacion.verificacion_completa, true)
  assert.equal(r.evento.tipo, 'correccion')
  assert.deepEqual([r.casos.abiertos.length, r.casos.cerrados.length, r.hallazgos.length], [0, 2, 0])
  assert.deepEqual(r.cambios.resueltos, [2])
  assert.deepEqual(r.cambios.archivos.map(f => [f.archivo, f.revision_anterior, f.revision]), [['PR-A21_MEM-01_Memoria.pdf', 'R01', 'R02']])
})

test('Prueba 4: un cambio sin datos nuevos informa que no hay problemas nuevos y conserva el Caso 002 pendiente', () => {
  const r = byName.cambio_irrelevante
  assert.equal(r.estado, ESTADOS.correcciones)
  assert.deepEqual([r.cambios.nuevos, r.cambios.resueltos], [[], []])
  assert.deepEqual(r.casos.abiertos.map(c => c.numero), [2])
  assert.deepEqual(r.cambios.archivos.map(f => [f.archivo, f.valores.length]), [['PR-A21_SAN-01_Sanitario.pdf', 0]])
})

test('Prueba 5: si la evaluación falla, el informe queda incompleto y nunca concluye que todo está bien', () => {
  const r = byName.evaluacion_fallida
  assert.equal(r.estado, ESTADOS.incompleta)
  assert.equal(r.evaluacion.completa, false)
  assert.match(r.evaluacion.error, /HTTP 503/)
  assert.deepEqual(r.casos.abiertos.map(c => c.numero), [2])
  assert.deepEqual(r.hallazgos, [])
})

test('el estado nunca es válido con casos abiertos, información pendiente o archivos sin lectura', () => {
  const base = {evaluacion: {completa: true, sin_lectura: []}, hallazgos: [], casos: {abiertos: [], cerrados: []}}
  assert.equal(estadoGeneral(base), ESTADOS.valido)
  assert.equal(estadoGeneral({...base, casos: {abiertos: [{estado: 'ok'}], cerrados: []}}), ESTADOS.humana)
  assert.equal(estadoGeneral({...base, casos: {abiertos: [{estado: 'missing'}], cerrados: []}}), ESTADOS.insuficiente)
  assert.equal(estadoGeneral({...base, evaluacion: {completa: true, sin_lectura: ['Plano.dwg']}}), ESTADOS.insuficiente)
  assert.equal(estadoGeneral({...base, casos: {abiertos: [{prioridad: 'Crítica'}], cerrados: []}}), ESTADOS.critico)
  assert.equal(estadoGeneral({...base, evaluacion: {completa: false, sin_lectura: []}}), ESTADOS.incompleta)
})

test('sin correo para reevaluaciones sin cambios ni para evaluaciones sin origen conocido', () => {
  const same = {...evaluations.plano_r02, motivo: {tipo: 'reevaluacion', at: 1},
    cambios: {...evaluations.plano_r02.cambios, documentos: evaluations.plano_r02.cambios.documentos.map(d => ({...d, estado: 'sin_cambios'}))}}
  assert.equal(reportable(same), false)
  assert.equal(reportable({...evaluations.plano_r02, motivo: undefined}), false)
  assert.equal(reportable(same, {events: [{tipo: 'cerrado'}]}), true)
})

test('la marca del informe cambia con la versión, la evaluación y el evento, no con un nuevo render', () => {
  const again = flow()
  assert.deepEqual(again.map(r => reportMark(r.informe)), reports.map(r => reportMark(r.informe)))
  assert.equal(new Set(reports.map(r => reportMark(r.informe))).size, reports.length)
})

test('el fixture de informes que usa la prueba del correo es el que arma la app', () => {
  if (process.env.UPDATE_INFORME === '1') writeFileSync(reportsFile, JSON.stringify(reports, null, 1) + '\n')
  assert.deepEqual(JSON.parse(readFileSync(reportsFile)), JSON.parse(JSON.stringify(reports)))
})
