import {test} from 'node:test'
import assert from 'node:assert/strict'
import {initialCases} from '../src/caseReview.js'
import {examples} from '../src/projectData.js'
import {entriesFor} from '../src/monitor.js'
import {seedStudy,version} from '../src/study/study.js'
import {caseSummary,projectReport,designDelta,delta} from '../src/study/reportData.js'

const p=examples[0], versions=seedStudy(p)
const [design,blocked,viable]=initialCases(p)
const events=entriesFor(examples,{})
const approved={type:'Aprobada',by:'Oficina técnica',at:20,cost:300,days:7}
const checked=version(versions[1],{...versions[1].data,storage:true,rules:true,engineering:true},'Controles')
const signed=[...versions,{...checked,actions:[approved]}]

test('El informe general separa el estado del caso y la decisión de aprobación',()=>{
 const r=projectReport(p,initialCases(p),events,versions)
 assert.equal(r.rows.length,3)
 assert.equal(r.open.length,2)
 assert.equal(r.status,'Con bloqueos')
 assert.equal(r.blocked[0].item.id,2)
 assert.equal(r.rows[0].status,'missing')
 assert.equal(r.rows[2].state,'Por aprobar')
 assert.equal(r.cost.value,null)
 assert.equal(r.days.value,null)
 assert.equal(r.active.length,6)
})
test('Las alertas se filtran por proyecto, estado y tipo, con independencia de la lectura',()=>{
 const event=events.find(n=>n.project===p.id)
 const r=projectReport(p,[],[{...event,read:true},{...event,id:'b',resolvedAt:1},{...event,id:'c',version:2},{...event,project:'ajeno'}],versions)
 assert.equal(r.active.length,1)
 assert.equal(r.status,'En revisión')
 assert.equal(r.cost.value,null)
})
test('Se suman ajustes aprobados, sin duplicar avisos, versiones ni aprobaciones previas',()=>{
 const revision={...viable,actions:[approved,{...approved,cost:-50,days:0}],history:[viable]}
 assert.deepEqual(designDelta(signed),{cost:300,days:7})
 const r=projectReport(p,[design,revision],events,signed)
 assert.deepEqual(r.cost,{value:250,count:2})
 assert.deepEqual(r.days,{value:7,count:2})
 assert.equal(r.approved.length,2)
 assert.equal(r.status,'En revisión')
})
test('Una versión nueva o una revisión del caso invalida la aprobación anterior del diseño',()=>{
 const next=version(checked,{...checked.data,extra:400},'Actualización')
 assert.equal(caseSummary(design,design,signed).approved,true)
 assert.equal(caseSummary(design,design,[...signed,next]).approved,false)
 assert.equal(caseSummary({...design,history:[design]},design,signed).approved,false)
 assert.equal(caseSummary({...design,pending:true,report:undefined},design,signed).state,'En revisión')
})
test('Una obra nueva no usa el ejercicio de ampliación como resultado de proyecto',()=>{
 const project={id:'nueva',stage:1,name:'Nueva'}
 const r=projectReport(project,[],events,seedStudy(project))
 assert.equal(r.status,'Sin evaluación')
 assert.equal(r.rows.length,0)
 assert.equal(r.active.length,0)
})
test('Los campos desconocidos no son cero ni presupuestos completos',()=>{
 const old={...viable,approval:{by:'Equipo'}}
 const row={...viable,id:4,actions:[{...approved,cost:0,days:null}]}
 const r=projectReport(p,[old,row],[],versions)
 assert.equal(r.approved.length,2)
 assert.deepEqual(r.cost,{value:0,count:1})
 assert.deepEqual(r.days,{value:null,count:0})
 assert.equal(delta(-1,'days'),'-1 día')
 assert.equal(delta(null,'UF'),'Sin estimar')
})
test('Una solicitud de datos no quita un bloqueo técnico ni confirma el impacto',()=>{
 const r=projectReport(p,[{...blocked,actions:[{type:'Consulta pendiente',by:'Revisión'}]}],[],versions)
 assert.equal(r.rows[0].state,'Datos solicitados')
 assert.equal(r.status,'Con bloqueos')
 assert.equal(r.approved.length,0)
})
