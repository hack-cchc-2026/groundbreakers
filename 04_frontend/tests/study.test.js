import {test} from 'node:test'
import assert from 'node:assert/strict'
import {examples} from '../src/projectData.js'
import {seedStudy,version,overlap,blockedDeliveries,evaluate,maxCost,affected,traces,reviewAlert,pct} from '../src/study/study.js'
const p=examples[0]
const [initial,closure]=seedStudy(p)
const d=closure.data
test('La comparación inicial reproduce las cuatro alternativas',()=>{
  const r=evaluate(initial.data)
  assert.deepEqual(r.options.map(o=>[o.id,o.area,o.cost,o.time,o.height]),[['A',800,16000,8,18],['B',800,17500,6,15],['C',0,12000,5,12],['D',800,19000,9,12]])
  assert.equal(r.best.id,'B')
  assert.equal(r.status,'En revisión')
  assert.equal(pct(r.best.margin),'16,67 %')
})
test('El costo de acopio no se confunde con el precio de venta',()=>{
  assert.equal(maxCost(d),17850)
  for(const [extra,room,margin] of [[300,50,'15,24 %'],[350,0,'15,00 %'],[400,-50,'14,76 %']]){
    const r=evaluate({...d,extra})
    assert.equal(r.focus.room,room)
    assert.equal(pct(r.focus.margin),margin)
    assert.equal(!!r.best,room>=0)
  }
  assert.equal(evaluate({...d,strategy:'wait'}).focus.time,9)
  assert.equal(pct(evaluate({...d,strategy:'wait'}).focus.margin),'13,81 %')
})
test('Al retirar el cruce de fechas se restaura la propuesta base',()=>{
  const adjusted={...d,start:7,end:8}
  assert.equal(overlap(adjusted),false)
  assert.equal(evaluate(adjusted).focus.cost,17500)
  assert.equal(evaluate(adjusted).focus.time,6)
  assert.equal(evaluate(adjusted).pending.includes('storage'),false)
  assert.equal(evaluate(d).pending.includes('storage'),true)
})
test('Solo se activan las dependencias afectadas y se conserva el historial',()=>{
  const prior={...closure,actions:[{type:'Aprobada'}]}
  const v=version(prior,{...d,extra:400},'Acopio')
  assert.deepEqual(v.changes,['extra'])
  assert.deepEqual(traces(p,v).filter(row=>row.active).map(row=>row.role),['Costos','Orquestador'])
  assert.equal(prior.data.extra,300)
  assert.equal(v.actions.length,0)
  assert.equal(prior.actions[0].type,'Aprobada')
  assert.equal(reviewAlert(p,v).project,'p01')
  assert.deepEqual(affected(['start']),[false,false,false,false,true,true,true])
  assert.deepEqual(affected(['levels']),Array(7).fill(true))
})
test('No se puede concluir sin evidencia y se acepta comparar diseños propios',()=>{
  assert.ok(evaluate({...d,plan:false}).pending.includes('plan'))
  const r=evaluate({...d,custom:{label:'Diseño propio',levels:5,plate:495,base:15300,duration:6}})
  assert.equal(r.best.id,'E')
  assert.equal(r.best.area,875)
})
test('Cambiar la recomendación no reutiliza la revisión de otro diseño',()=>{
  const reviewed={...d,rules:true,engineering:true,storage:true,custom:{label:'Alternativa',levels:5,plate:490,base:17840,duration:7}}
  const prior={...closure,data:reviewed}
  const v=version(prior,{...reviewed,extra:400},'Acopio')
  assert.equal(evaluate(v.data).focus.id,'E')
  assert.deepEqual(evaluate(v.data).pending,['engineering','rules'])
  assert.ok(traces(p,v).every(row=>row.active))
  assert.match(reviewAlert(p,v).impact,/Opción E/)
  assert.equal(prior.data.rules,true)
})
test('Los cambios de límites y de documentos exigen nuevas verificaciones',()=>{
  const reviewed={...d,rules:true,engineering:true}
  const before={...closure,data:reviewed}
  assert.equal(version(before,{...reviewed,height:17},'Límites').data.rules,false)
  assert.equal(version(before,{...reviewed,docs:['archivo.pdf']},'Expediente').data.engineering,false)
})

test('El calendario identifica las semanas de entrega bloqueadas',()=>{
  assert.deepEqual(blockedDeliveries(d),[3,4])
  assert.deepEqual(blockedDeliveries({...d,start:4,end:5}),[4])
  assert.deepEqual(blockedDeliveries({...d,start:1,end:3}),[3])
  assert.deepEqual(blockedDeliveries({...d,start:7,end:8}),[])
  assert.deepEqual(blockedDeliveries({...d,closure:false}),[])
})
