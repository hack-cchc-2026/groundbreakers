import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {caseContext, contextOptions, interpret, quantities, recordProposal} from '../src/caseProposal.js'
import {syncCases} from '../src/expedienteCases.js'

const states = JSON.parse(readFileSync(new URL('./fixtures/expediente-pr-a21.json', import.meta.url)))
const r02 = states.plano_r02
const casesOf = evaluation => syncCases([], evaluation, {project: 'p', version: 2, at: 1}).items
const memCase = () => casesOf(r02).find(c => c.auto.kind === 'documental')
const ctxOf = (item = memCase(), evaluation = r02) => caseContext(item, evaluation, {expediente: {decisiones: {}}})

// Discrepancia documental sintética sobre otro dato (plazo o costo): mismos campos que entrega el agente.
function synthetic(campo, nombre, actual, propuesto) {
  const ev = structuredClone(r02)
  ev.discrepancias = [{...ev.discrepancias[0], id: 'x-' + campo, agente: campo === 'plazo_dias' ? 'Plazos' : 'Costos',
    cambios: [{campo, nombre, pagina: 1, ubicacion: 'pág. 2', valor_actual: actual, valor_propuesto: propuesto,
      texto_actual: nombre + ': ' + actual, texto_propuesto: nombre + ': ' + propuesto, motivo: 'ARQ-01 R02 rige este dato y declara ' + propuesto + '.'}]}]
  return ev
}

test('lee cifras en formato chileno, con unidades y errores de tipeo', () => {
  assert.deepEqual(quantities('15,50 m').map(q => [q.value, q.unit]), [[15.5, 'm']])
  assert.deepEqual(quantities('32.000 UF').map(q => [q.value, q.unit]), [[32000, 'UF']])
  assert.deepEqual(quantities('15.5 metors').map(q => [q.value, q.unit]), [[15.5, 'm']])
  assert.deepEqual(quantities('8 semanas').map(q => [q.base, q.unit]), [[56, 'semana']])
  assert.deepEqual(quantities('MEM-01 R02 a 15,5').map(q => q.value), [15.5], 'los códigos y revisiones no son cifras')
})

test('una discrepancia documental ofrece corregir, revisar el origen, otra corrección o rechazar; nunca plazo ni costo', () => {
  const options = contextOptions(ctxOf())
  assert.deepEqual(options.map(o => o.action), ['apply', 'source', 'custom', 'reject'])
  assert.match(options[0].detail, /MEM-01 R01: altura total 16,50 m → 15,50 m, según ARQ-01 R02/)
  assert.ok(options.every(o => !/plazo|costo|UF/i.test(o.title)))
})

test('un incumplimiento normativo ofrece modificar dentro del límite, revisar la norma u otro diseño', () => {
  const item = casesOf(states.inicial).find(c => c.auto.kind === 'normativa')
  assert.deepEqual(contextOptions(caseContext(item, states.inicial, {})).map(o => o.action), ['custom', 'norm', 'design'])
})

test('«Cambia la memoria a 15,50 m» coincide con el plano vigente: vista previa y aprobación', () => {
  const r = interpret(ctxOf(), 'Cambia la memoria a 15,50 m')
  assert.equal(r.intent, 'apply')
  assert.equal(r.message, 'La modificación coincide con el valor de altura total indicado en el plano de arquitectura ARQ-01 R02. Se actualizará la memoria descriptiva de 16,50 m a 15,50 m.')
  assert.deepEqual(r.preview, {documento: 'PR-A21_MEM-01_Memoria.pdf', ubicacion: 'pág. 1', actual: '16,50 m', propuesto: '15,50 m', fuente: 'ARQ-01 R02', motivo: 'ARQ-01 R02 rige este dato y declara 15,50 m.'})
})

test('con errores ortográficos también se entiende', () => {
  assert.equal(interpret(ctxOf(), 'canbiar la memora a 15.5 metors').intent, 'apply')
  assert.equal(interpret(ctxOf(), 'altrua total 15,5').intent, 'apply')
})

test('17 m contradice el plano vigente y supera el límite normativo', () => {
  const r = interpret(ctxOf(), 'Que la memoria diga 17 m')
  assert.equal(r.intent, 'contradicts')
  assert.equal(r.status, 'blocked')
  assert.match(r.message, /17,00 m contradice ARQ-01 R02.*15,50 m, y supera el máximo de 16,00 m de la zona EA5/)
})

test('sin cifra se pide solo el valor que falta, sin costos ni plazos', () => {
  const r = interpret(ctxOf(), 'corrige la memoria por favor')
  assert.equal(r.intent, 'missing')
  assert.match(r.message, /altura total en metros\. ARQ-01 R02 indica 15,50 m/)
  assert.doesNotMatch(r.message, /UF|presupuesto|plazo/i)
})

test('cambiar el plano rector es un cambio de diseño y se verifica la norma', () => {
  const r = interpret(ctxOf(), 'mejor cambiemos el plano ARQ-01 a 17 m')
  assert.equal(r.intent, 'design')
  assert.equal(r.status, 'blocked')
  assert.match(r.message, /supera el máximo de 16,00 m.*Es un cambio de diseño/)
})

test('corregir solo un plazo en un documento', () => {
  const ev = synthetic('plazo_dias', 'Plazo', '49 días', '60 días')
  const item = casesOf(ev).find(c => c.auto.kind === 'documental')
  const ctx = caseContext(item, ev, {})
  assert.equal(interpret(ctx, 'el plazo de la memoria debe ser 60 dias').intent, 'apply')
  assert.equal(interpret(ctx, 'dejarlo en 8 semanas').intent, 'contradicts')
  const missing = interpret(ctx, 'actualiza el plazo')
  assert.match(missing.message, /plazo en días\. ARQ-01 R02 indica 60 días/)
  assert.doesNotMatch(missing.message, /UF|costo/i)
})

test('corregir solo un costo en un documento', () => {
  const ev = synthetic('presupuesto_total_uf', 'Presupuesto total', '32.000 UF', '33.500 UF')
  const item = casesOf(ev).find(c => c.auto.kind === 'documental')
  const ctx = caseContext(item, ev, {})
  assert.equal(interpret(ctx, 'poner 33.500 UF en el presupuesto').intent, 'apply')
  assert.equal(interpret(ctx, 'poner 30.000 uf').intent, 'contradicts')
  assert.doesNotMatch(interpret(ctx, 'arreglar el monto').message, /plazo|días/i)
})

test('la propuesta queda como revisión del mismo caso, sin perder su identidad', () => {
  const item = memCase()
  const next = recordProposal(item, interpret(ctxOf(item), 'Cambia la memoria a 15,50 m'), 5)
  assert.equal(next.id, item.id)
  assert.equal(next.auto.key, item.auto.key)
  assert.equal(next.auto.sugerencia, item.auto.sugerencia)
  assert.deepEqual(next.evidence, item.evidence)
  assert.equal(next.proposals.length, 1)
  assert.equal(next.auto.eventos.at(-1).tipo, 'propuesta')
  // La siguiente evaluación no duplica el caso.
  const again = syncCases([next], r02, {project: 'p', version: 3, at: 6})
  assert.equal(again.items.length, 1)
  assert.equal(again.events.length, 0)
})

test('un caso que perdió su vínculo al reescribirse con una propuesta se recupera sin duplicarse', () => {
  const item = memCase()
  // Lo que dejaba la versión anterior de Casos al enviar «Proponer otra alternativa».
  const broken = {id: item.id, description: 'Cambia la memoria a 15,50 m', evidence: item.evidence, choice: 'Propuesta propia', author: 'Usuario',
    started: 3, pending: false, closed: false, report: {status: 'missing', topic: 'Alcance', reason: 'Faltan datos.', steps: []},
    history: [{description: item.description, report: item.report}]}
  const other = {id: 9, description: 'Caso manual sin relación', report: {status: 'ok'}, history: [], closed: true}
  const {items, events} = syncCases([broken, other], r02, {project: 'p', version: 3, at: 7})
  assert.equal(items.length, 2, 'no se crea un caso duplicado')
  const restored = items.find(c => c.id === item.id)
  assert.equal(restored.auto.key, item.auto.key)
  assert.equal(restored.auto.sugerencia, item.auto.sugerencia)
  assert.equal(restored.description, item.description)
  assert.equal(restored.proposals[0].texto, 'Cambia la memoria a 15,50 m')
  assert.equal(restored.auto.eventos.at(-1).tipo, 'vinculado')
  assert.deepEqual(events.map(e => e.tipo), ['vinculado'])
  assert.equal(items.find(c => c.id === 9), other)
  // Al aprobar la corrección y reevaluar, se cierra con evidencia.
  const fixed = syncCases(items, states.memoria_corregida, {project: 'p', version: 4, at: 8})
  assert.equal(fixed.items.find(c => c.id === item.id).closed, true)
  assert.match(fixed.items.find(c => c.id === item.id).auto.resolucion.detalle, /coinciden/)
})
