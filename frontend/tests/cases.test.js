import {test} from 'node:test'
import assert from 'node:assert/strict'
import {analyze,initialCases,optionsFor,ownOption,proposalText} from '../src/caseReview.js'
import {examples} from '../src/projectData.js'

test('Reconoce restricciones, costos y duraciones en ambas direcciones',()=>{
  for(const [s,expected] of [
    ['Obra de 10 semanas con límite de 8 semanas','blocked'],
    ['Obra de 7 semanas con límite de 8 semanas','ok'],
    ['Plazo máximo de 7 días, se requieren 9 días','blocked'],
    ['Presupuesto de 10.000 UF y costo de 12.000 UF','blocked'],
    ['Se requiere un presupuesto de 1500 UF, hay 1300 UF disponibles','blocked'],
    ['Costo de UF 8.000 y presupuesto de UF 8.000','ok'],
    ['Tenemos 9 semanas disponibles y necesitamos 10 semanas','blocked'],
    ['Demora 3 meses y el límite es 4 meses. Costo de 600 UF con tope de 550 UF.','blocked'],
    ['Costo de 300 UF con 400 UF disponibles. Interferencia de planos.','blocked'],
    ['Ajuste de presupuesto','missing'],
    ['Plazo máximo de un mes','missing'],
    ['300 UF, sin otros datos','missing'],
    ['Cotización pendiente de la grúa','missing'],
    ['1 mes frente a 30 días','missing'],
    ['Agregar otro piso','missing']
  ])assert.equal(analyze(s).status,expected,s)
})
test('Las recomendaciones reflejan la diferencia de plazos',()=>{
  assert.match(analyze('10 semanas con límite de 8 semanas').steps[0],/2 semanas/)
  assert.match(analyze('7 semanas con límite de 8 semanas').reason,/1 semana de margen/)
})
test('Ejemplos separados por obra y cierre según el resultado',()=>{
  const rows=examples.flatMap(initialCases)
  assert.equal(rows.filter(r=>r.closed).length,7)
  for(const c of rows)assert.equal(c.closed,c.report.status==='ok')
  assert.equal(initialCases({id:'nuevo'}).length,0)
})

test('Cada alternativa cambia solo una cifra y conserva el otro límite',()=>{
  const d='Ampliación de 800 m². Requiere 10 semanas y el límite es de 8 semanas.'
  const [a,b]=optionsFor(d)
  assert.equal(a.draft,d.replace('10 semanas','8 semanas'))
  assert.equal(b.draft,d.replace('8 semanas','10 semanas'))
  const [cost,cap]=optionsFor('Presupuesto de 900 UF y costo de 1.200 UF.')
  assert.equal(cost.draft,'Presupuesto de 900 UF y costo de 900 UF.')
  assert.equal(cap.draft,'Presupuesto de 1.200 UF y costo de 1.200 UF.')
})
test('Al revisar un desfase, conserva los demás riesgos',()=>{
  const text='Se requieren 9 semanas y quedan 8 semanas. Costo de 700 UF con tope de 500 UF.'
  const opts=optionsFor(text)
  assert.equal(opts.length,4)
  for(const o of opts)assert.equal(analyze(o.draft).status,'blocked')
})
test('Se pueden completar los antecedentes y comparar los montos',()=>{
  const [o]=optionsFor('Cotización pendiente de ventanas.')
  assert.equal(analyze(o.draft.replace('___','900').replace('___','850')).status,'blocked')
  assert.equal(analyze(o.draft.replace('___','790').replace('___','850')).status,'ok')
})
test('Cada caso de ejemplo ofrece opciones diferentes',()=>{
  for(const row of examples.flatMap(initialCases)){
    const [a,b]=optionsFor(row.description)
    assert.notEqual(a.draft,b.draft)
  }
})

test('Una propuesta propia empieza en blanco y se compara con el plazo de referencia',()=>{
  const option=ownOption('La obra requiere 10 semanas y el límite es de 8 semanas.')
  assert.equal(option.draft,'')
  assert.equal(proposalText('   ',option),'')
  const check=text=>analyze(proposalText(text,option))
  assert.match(check('Prefabricar para terminar en 7 semanas.').reason,/1 semana de margen/)
  assert.equal(check('Otra cuadrilla termina en 9 semanas.').status,'blocked')
  assert.equal(check('Trabajar en paralelo.').status,'missing')
  assert.equal(check('Reducir la duración en 3 semanas.').status,'missing')
  assert.equal(check('Usar dos turnos. Hay un permiso pendiente y demoraría 5 semanas.').status,'missing')
  assert.equal(check('Se requieren 4 días.').status,'missing')
  const explicit='Dos etapas de montaje. Se requieren 7 semanas y el plazo es de 6 semanas.'
  assert.equal(proposalText(explicit,option),explicit)
  assert.equal(check(explicit).status,'blocked')
})

test('Se conservan presupuesto y plazo aunque solo se proponga cambiar uno',()=>{
  const option=ownOption('Costo de 1.500 UF con presupuesto de 1.300 UF. Demora 4 días y el límite es de 3 días.')
  const check=text=>analyze(proposalText(text,option))
  assert.equal(check('Otro proveedor cobra 1.200 UF.').status,'missing')
  assert.equal(check('Otra empresa cobra 1.200 UF y demora 3 días.').status,'ok')
  assert.equal(check('Otra empresa cobra 1.450 UF y demora 2 días.').status,'blocked')
  assert.equal(check('Otra empresa cobra 1.100 UF y demora 6 días.').status,'blocked')
})

test('Una propuesta de un aviso de costo usa la cotización nueva y el presupuesto vigente',()=>{
  const option=ownOption('Ventanas. La cotización es de 1.450 UF y el presupuesto es de 1.300 UF.')
  const result=analyze(proposalText('Comprar directamente por 1.100 UF.',option))
  assert.equal(result.status,'ok')
  assert.match(result.reason,/200 UF de margen/)
})
