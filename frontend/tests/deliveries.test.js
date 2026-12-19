import {test} from 'node:test'
import assert from 'node:assert/strict'
import {initialCases} from '../src/caseReview.js'
import {examples} from '../src/projectData.js'
import {entriesFor} from '../src/monitor.js'
import {seedStudy,version} from '../src/study/study.js'
import {catalog,template,isChange} from '../src/deliveries/catalog.js'
import {controls,newDelivery,approve,compose,issues,status,refreshDelivery,edit,taskFor,stale} from '../src/deliveries/engine.js'
import {generate} from '../src/deliveries/client.js'
import {lines} from '../src/deliveries/files.js'

const p=examples[0],versions=seedStudy(p),current=versions.at(-1),d=current.data
const ctx={p,versions,current,d,items:initialCases(p),notices:entriesFor([p],{})}
const v=version(current,{...d,goal:945,profile:'Obra actualizada',location:'Paine, RM'},'Editar')
const changed={...ctx,current:v,d:v.data,versions:[...versions,v]}
function complete(type){
  const a=newDelivery(ctx,type,'abc')
  a.to||='Destinatario'
  for(const f of template(type).fields)a.values[f.key]=f.type==='number'?'500':'Dato'
  if(isChange(type))a.changes=[{action:'R',code:'A1',before:'R1',after:'R2',detail:'Fachada'}]
  if(type==='control')a.extra=[{label:'Bases 1.2',key:'x'}]
  for(const c of controls(a))a.evidence[c.key]={file:{id:c.key,name:'respaldo.'+(c.ext==='xlsx?'?'xlsx':'pdf')},checked:true}
  return a
}
for(const t of catalog)test('Borrador y revisión · '+t.title,()=>{
  const a=complete(t.id)
  assert.deepEqual(issues(a),[])
  const snapshot=compose(a,ctx)
  assert.ok(lines(snapshot).every(pair=>pair.every(x=>typeof x==='string'&&!x.includes('undefined'))))
  const ready={...a,snapshot,revision:1}
  assert.equal(status(ready,ctx),'Por revisar')
  assert.throws(()=>approve(ready,ctx,' '))
  const signed=approve(ready,ctx,'Oficina técnica')
  assert.equal(status(signed,ctx),'Revisado')
  assert.equal(status(signed,changed),'Desactualizado')
  assert.throws(()=>approve(ready,changed,'Nombre'))
  const reset=refreshDelivery(signed,changed)
  assert.equal(reset.history[0].approval.by,'Oficina técnica')
  assert.equal(reset.snapshot,null)
  assert.equal(reset.scope,v.data.profile)
  if(t.group==='dom')assert.equal(reset.to,'DOM de Paine')
  if(t.group!=='team')assert.ok(issues(reset).length)
})
test('Las diferencias de monto y plazo impiden generar y reabren el caso vinculado',()=>{
  const a=complete('work')
  assert.ok(taskFor(a,6).closed)
  a.values.price='300';a.values.duration='30'
  assert.equal(issues(a).length,2)
  assert.throws(()=>compose(a,ctx))
  const task=taskFor(a,6)
  assert.equal(task.deliveryId,a.id)
  assert.equal(task.closed,false)
  assert.equal(task.report.steps.length,2)
})
test('Evita respaldos incompatibles, sin verificar u omitidos sin motivo',()=>{
  const a=complete('work')
  const key=controls(a).find(c=>c.ext==='pdf').key
  a.evidence[key].checked=false
  assert.equal(issues(a).length,1)
  a.evidence[key]={skip:true,reason:'No aplica'}
  assert.equal(issues(a).length,1)
  a.evidence[key]={file:{id:'1',name:'A.xlsx'},checked:true}
  assert.equal(issues(a).length,1)
  a.evidence[key].file.name='A.PDF'
  const optional=controls(a).find(c=>!c.required).key
  a.evidence[optional]={skip:true}
  assert.equal(issues(a).length,1)
  a.evidence[optional].reason='Ver cláusula 5'
  assert.equal(issues(a).length,0)
})
test('Permiso inicial, ampliación y modificación no son intercambiables',()=>{
  const a=complete('extension')
  a.values.area='100'
  assert.ok(issues(a).length)
  assert.ok(issues(edit(complete('modifyExt'),{changes:[]})).length)
  assert.ok(issues(edit(complete('control'),{extra:[]})).length)
})
test('Aislamiento de obras, casos de respaldo y entregas externas',async()=>{
  const a=complete('executive')
  const snapshot=await generate(a,ctx)
  const other={...ctx,p:examples[1]}
  await assert.rejects(generate(a,other))
  assert.throws(()=>approve({...a,snapshot},other,'Equipo'))
  const task=taskFor(newDelivery(ctx,'work','id2'),44)
  assert.equal(stale({...a,snapshot},{...ctx,items:[task,...ctx.items]}),false)
  assert.equal(stale({...a,snapshot},{...ctx,items:[]}),true)
  assert.deepEqual(compose(complete('cost'),ctx).source.rows,[])
  assert.throws(()=>compose(a,changed))
})
