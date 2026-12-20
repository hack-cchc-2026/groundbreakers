import {test} from 'node:test'
import assert from 'node:assert/strict'
import {examples} from '../src/projectData.js'
import {initialCases} from '../src/caseReview.js'
import {projectOverview} from '../src/study/overview.js'
test('El resumen de Providencia describe el edificio base aunque la ficha guardada mencione la solicitud',()=>{
  const p=examples[0]
  const data=projectOverview(p,initialCases(p),[])
  assert.match(data.description,/1.600 m²/)
  assert.doesNotMatch(data.description,/800 m²|ampliar|opción B/i)
  assert.equal(data.open.length,2)
  assert.equal(data.closed,1)
  assert.ok(data.open.some(c=>c.id===3))
})
test('Los indicadores siguen los estados de casos y avisos de la obra',()=>{
  const p=examples[1],rows=initialCases(p)
  const feed=[{time:20,read:true},{time:45,read:false}]
  const data=projectOverview(p,rows.map(c=>({...c,closed:true})),feed)
  assert.equal(data.open.length,0)
  assert.equal(data.closed,rows.length)
  assert.equal(data.unread,1)
  assert.equal(data.latest[0].time,45)
  assert.equal(feed[0].time,20)
  assert.match(data.description,/ambulatorio/)
})
test('Una obra nueva sin casos no hereda la ampliación del ejemplo',()=>{
  const result=projectOverview({id:'new',request:'Ampliar en 800 m²'},[],[])
  assert.equal(result.description,'')
  assert.equal(result.open.length+result.closed+result.unread,0)
})
