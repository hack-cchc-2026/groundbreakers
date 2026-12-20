import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {syncCases,findings,caseNotices,manualToggle,caseFor,controlKey,suggestionKey} from '../src/expedienteCases.js'
import {projectReport} from '../src/study/reportData.js'
import {portfolioPriorities} from '../src/live/portfolioPriorities.js'
import {numberOf} from '../src/caseReview.js'

// Evaluaciones reales del backend sobre los PDF del expediente sintético PR-A21 (regla de la demo, KB_SOURCE=off).
const states=JSON.parse(readFileSync(new URL('./fixtures/expediente-pr-a21.json',import.meta.url)))
const clone=x=>JSON.parse(JSON.stringify(x))
const project={id:'pr-a21',name:'Patio El Avellanito'}
const versions=[{id:1,data:{},actions:[]}]
const open=items=>items.filter(c=>!c.closed)
const run=(items,evaluation,at,version=1)=>syncCases(items,evaluation,{project:project.id,version,at})

test('Etapa 1: el incumplimiento de altura abre el Caso 001 de Normativa con su evidencia',()=>{
  const {items,events}=run([],states.inicial,1000)
  assert.equal(items.length,1)
  const [c]=items
  assert.equal(numberOf(c.id),'Caso 001')
  assert.equal(c.description.split('. ')[0],'Incumplimiento de altura máxima')
  assert.equal(c.closed,false)
  assert.equal(c.report.status,'blocked')
  assert.deepEqual([c.auto.agente,c.auto.prioridad,c.auto.tipo],['Normativa','Alta','Incumplimiento normativo'])
  assert.equal(c.auto.valor,'16,50 m')
  assert.equal(c.auto.permitido,'16,00 m')
  assert.equal(c.auto.documento.codigo,'ARQ-01')
  assert.equal(c.auto.documento.revision,'R01')
  assert.match(c.auto.documento.ubicacion,/pág\. 1/)
  assert.ok(c.auto.fuente?.cita)
  assert.match(c.auto.recomendaciones[0],/16,00 m o menos/)
  assert.equal(c.auto.detectado,1000)
  assert.deepEqual(events.map(e=>e.tipo),['abierto'])
})

test('Repetir la misma evaluación no duplica ni modifica casos, también después de recargar',()=>{
  const first=run([],states.inicial,1000).items
  const again=run(first,clone(states.inicial),2000)
  assert.equal(again.events.length,0)
  assert.equal(again.items,first)
  const reloaded=JSON.parse(JSON.stringify(first))
  assert.equal(run(reloaded,states.inicial,3000).events.length,0)
})

test('Etapas 2 y 3: el plano R02 cierra el caso de altura, abre el de la memoria y la corrección lo cierra',()=>{
  let items=run([],states.inicial,1000).items
  const stage2=run(items,states.plano_r02,2000,2)
  items=stage2.items
  const height=items.find(c=>c.auto.key===controlKey({regla:'altura',estado:'NO CUMPLE'}))
  assert.equal(height.id,1)
  assert.equal(height.closed,true)
  assert.equal(height.auto.cerradoPor,'agente')
  assert.match(height.auto.resolucion.detalle,/ARQ-01 R02/)
  assert.equal(height.history.length,1,'conserva la evidencia anterior')
  assert.equal(height.history[0].report.status,'blocked')
  const memo=items.find(c=>c.id===2)
  assert.equal(numberOf(memo.id),'Caso 002')
  assert.equal(memo.description.split('. ')[0],'Memoria descriptiva desactualizada')
  assert.deepEqual([memo.auto.agente,memo.auto.prioridad,memo.closed],['Ingeniería','Alta',false])
  assert.equal(memo.auto.valor,'16,50 m')
  assert.equal(memo.auto.permitido,'15,50 m')
  assert.deepEqual(memo.auto.documentos,['MEM-01','ARQ-01'])
  assert.ok(memo.auto.recomendaciones.some(r=>/ARQ-01 R01 a ARQ-01 R02/.test(r)))
  assert.equal(memo.auto.sugerencia,states.plano_r02.discrepancias[0].id)
  assert.deepEqual(stage2.events.map(e=>e.tipo).sort(),['abierto','cerrado'])

  const stage3=run(items,states.memoria_corregida,3000,3)
  items=stage3.items
  assert.equal(open(items).length,0)
  assert.equal(items.filter(c=>c.closed).length,2)
  assert.deepEqual(items.find(c=>c.id===2).auto.eventos.map(e=>e.tipo),['abierto','cerrado'])
  assert.equal(states.memoria_corregida.resumen.normativas+states.memoria_corregida.resumen.documentales,0)

  const report=projectReport(project,items,[],versions)
  assert.equal(report.status,'Sin bloqueos registrados')
  assert.equal(report.open.length,0)
  assert.equal(report.findings.length,0)
  assert.deepEqual(report.rows.map(r=>r.state),['Resuelto','Resuelto'])
})

test('Un problema que vuelve reabre el mismo caso y conserva su historial',()=>{
  let items=run([],states.inicial,1000).items
  items=run(items,states.plano_r02,2000).items
  items=run(items,states.memoria_corregida,3000).items
  const {items:after,events}=run(items,states.inicial,4000)
  const height=after.find(c=>c.id===1)
  assert.equal(height.closed,false)
  assert.deepEqual(height.auto.eventos.map(e=>e.tipo),['abierto','cerrado','reabierto'])
  assert.equal(height.history.length,2)
  assert.equal(after.length,2,'no crea otro caso')
  // Volver al plano R01 con la memoria R02 desalinea ambos documentos: el caso documental se reabre, no se duplica.
  assert.ok(events.some(e=>e.tipo==='reabierto'&&e.item.id===1))
})

test('Si el valor cambia pero el incumplimiento sigue, se actualiza el caso existente',()=>{
  const items=run([],states.inicial,1000).items
  const worse=clone(states.inicial)
  const c=worse.normativa.controles.find(x=>x.regla==='altura')
  Object.assign(c,{valor:17,exceso:1,detalle:'17,00 m frente a un máximo de 16,00 m: excede en 1,00 m.'})
  const {items:next,events}=run(items,worse,2000)
  assert.equal(next.length,1)
  assert.equal(next[0].auto.valor,'17,00 m')
  assert.equal(next[0].history.length,1)
  assert.deepEqual(events.map(e=>e.tipo),['actualizado'])
  assert.equal(next[0].auto.detectado,1000)
})

test('Nunca se cierra un caso por falta de datos, documentos retirados o una evaluación fallida',()=>{
  const items=run([],states.inicial,1000).items
  assert.equal(run(items,null,2000).items,items)
  assert.equal(run(items,{error:'sin conexión'},2000).items,items)
  // Sin el plano, la altura queda sin verificar: el caso sigue abierto y se abre uno de información insuficiente.
  const missing=clone(states.inicial)
  const c=missing.normativa.controles.find(x=>x.regla==='altura')
  Object.assign(c,{estado:'NO VERIFICABLE',valor:null,exceso:null,fuentes:[],detalle:'Falta la altura total en los documentos.'})
  missing.documentos=missing.documentos.filter(d=>d.codigo!=='ARQ-01')
  const {items:next}=run(items,missing,2000)
  assert.equal(next.find(x=>x.id===1).closed,false)
  const info=next.find(x=>x.auto.kind==='informacion')
  assert.equal(info.auto.tipo,'Información insuficiente')
  assert.equal(info.report.status,'missing')
  // Si falta un documento de la discrepancia, el caso documental tampoco se cierra.
  let docs=run([],states.plano_r02,1000).items
  const withoutMemo=clone(states.plano_r02)
  withoutMemo.discrepancias=[]
  withoutMemo.documentos=withoutMemo.documentos.filter(d=>d.codigo!=='MEM-01')
  docs=run(docs,withoutMemo,2000).items
  assert.equal(docs.find(x=>x.auto.kind==='documental').closed,false)
})

test('Rechazar la sugerencia no resuelve la discrepancia',()=>{
  const items=run([],states.plano_r02,1000).items
  const rejected=clone(states.plano_r02)
  rejected.discrepancias[0].decision={estado:'rechazada',at:1500}
  const {items:next,events}=run(items,rejected,2000)
  assert.equal(events.length,0)
  assert.equal(open(next).length,1)
})

test('Los casos manuales conviven con los automáticos y conservan su numeración',()=>{
  const manual={id:1,description:'Compra de ventanas. La cotización es de 950 UF y el presupuesto es de 820 UF.',closed:false,history:[],report:{status:'blocked',topic:'Presupuesto',reason:'x',steps:[]}}
  const {items}=run([manual],states.inicial,1000)
  assert.equal(items.length,2)
  assert.equal(items.find(c=>c.id===1),manual)
  assert.equal(items.find(c=>c.auto).id,2)
  const report=projectReport(project,items,[],versions)
  assert.equal(report.rows.length,2)
  assert.equal(report.blocked.length,2)
  assert.equal(report.findings.length,1)
  assert.equal(report.status,'Con bloqueos')
  assert.deepEqual(manualToggle(manual),{...manual,closed:true})
})

test('Una persona puede cerrar un caso automático; el agente respeta esa decisión',()=>{
  const items=run([],states.inicial,1000).items
  const closed=[manualToggle(items[0],1500)]
  assert.equal(closed[0].auto.cerradoPor,'usuario')
  const {items:next,events}=run(closed,states.inicial,2000)
  assert.equal(next[0].closed,true)
  assert.equal(events.length,0)
})

test('Varias discrepancias simultáneas generan un caso cada una, con identidad estable',()=>{
  const many=clone(states.plano_r02)
  many.normativa.controles.find(c=>c.regla==='pisos').estado='NO CUMPLE'
  many.normativa.controles.find(c=>c.regla==='altura').estado='NO CUMPLE'
  const second=clone(many.discrepancias[0])
  Object.assign(second,{id:'otra',documento:'PR-A21_EETT-01_Especificaciones.pdf',codigo:'EETT-01'})
  many.discrepancias.push(second)
  const {items}=run([],many,1000)
  assert.equal(items.length,4)
  assert.equal(new Set(items.map(c=>c.auto.key)).size,4)
  assert.deepEqual(items.map(c=>c.id).sort(),[1,2,3,4])
  assert.equal(items.find(c=>c.auto.documento?.codigo==='EETT-01').description.split('. ')[0],'Especificaciones técnicas desactualizadas')
  assert.equal(run(items,clone(many),2000).events.length,0)
  // El botón «Ver caso» de cada hallazgo encuentra su caso.
  for(const c of many.normativa.controles.filter(c=>c.estado==='NO CUMPLE'))assert.ok(caseFor(items,controlKey(c)))
  for(const s of many.discrepancias)assert.ok(caseFor(items,suggestionKey(s)))
})

test('Las notificaciones van ligadas a su caso y no se cuentan como riesgos duplicados',()=>{
  let items=run([],states.inicial,1000).items
  const stage2=run(items,states.plano_r02,2000)
  items=stage2.items
  const notices=caseNotices(project,stage2.events,{version:2,at:2000})
  assert.equal(notices.length,2)
  assert.ok(notices.every(n=>n.expediente&&n.caseId&&n.project===project.id))
  assert.ok(notices.some(n=>/^Caso 001 cerrado/.test(n.title)))
  assert.ok(notices.some(n=>/^Caso 002 abierto/.test(n.title)))
  const report=projectReport(project,items,notices,versions)
  assert.equal(report.active.length,0)
  assert.equal(report.findings.length,1)
  assert.equal(report.status,'Con bloqueos')
})

test('La prioridad de la cartera sube con un caso automático abierto',()=>{
  const items=run([],states.inicial,1000).items
  const [row]=portfolioPriorities([project],()=>items,[],null)
  assert.equal(row.rank,4)
  assert.equal(row.reason.label,'Incumplimiento normativo')
  assert.equal(row.reason.caseId,1)
})

test('Los hallazgos dependen de la evaluación y no de un proyecto en particular',()=>{
  const other=clone(states.inicial)
  Object.assign(other.normativa,{comuna:'Ñuñoa',zona:'Z-3'})
  const [f]=findings(other)
  assert.match(f.detail,/Ñuñoa, zona Z-3/)
  const none=clone(states.memoria_corregida)
  assert.deepEqual(findings(none),[])
})
