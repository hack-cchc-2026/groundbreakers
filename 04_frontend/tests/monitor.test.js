import {test} from 'node:test'
import assert from 'node:assert/strict'
import {groupByCase,inboxFor,markRead,entriesFor,originFor,scan,seedNotices,solutions,relatedCase,interval,removeUnrelatedExampleNotices} from '../src/monitor.js'
import {examples} from '../src/projectData.js'
import {analyze,initialCases} from '../src/caseReview.js'

test('Las revisiones agotan los ejemplos sin duplicar avisos ni incluir obras finalizadas',()=>{
  let state=seedNotices(examples,10000000)
  assert.equal(state.items.length,3)
  assert.equal(state.items.filter(n=>!n.read).length,2)
  const expected=entriesFor(examples,{})
  state=scan(state,examples,{},state.checked+interval)
  assert.equal(state.items.filter(n=>n.project==='p01').length,6)
  assert.deepEqual(new Set(state.items.map(n=>n.id)),new Set(expected.map(n=>n.id)))
  for(let i=0;i<10;i++)state=scan(state,examples,{},state.checked+interval)
  assert.equal(state.items.length,expected.length)
  assert.equal(new Set(state.items.map(n=>n.id)).size,expected.length)
  for(const n of state.items){
    assert.ok(examples.some(p=>p.id===n.project&&p.stage!==3))
    assert.ok(solutions(n).length>=2)
    for(const choice of solutions(n))assert.ok(choice.title&&choice.detail&&choice.draft)
  }
  assert.equal(scan(state,examples,{}).items,state.items)
})

test('El aviso de una nueva obra abre su propio caso aunque coincidan los números',()=>{
  const project={id:'obra',name:'Edificio Alameda',stage:0}
  const projects=[project,...examples]
  assert.ok(!entriesFor(projects,{}).some(n=>n.project===project.id))
  const description='No se puede liberar el colado. Se requieren 12 días y hay 9 días disponibles.'
  const record={id:1,description,started:9000,report:analyze(description)}
  const event=scan(seedNotices(projects),projects,{obra:[record]}).items.find(n=>n.project===project.id)
  assert.equal(event.project,project.id)
  const linked={id:1,noticeId:event.id,closed:true}
  assert.equal(relatedCase(event,project,{p01:[{id:1}],obra:[linked]}),linked)
  const old={id:'obra-dispatch',project:'obra',key:'dispatch'}
  assert.deepEqual(removeUnrelatedExampleNotices({items:[old,event]}).items,[event])
})

test('Detecta una sola vez un caso local abierto con restricciones',()=>{
  const project=examples[0]
  const description='Se necesitan 12 días y hay 9 días disponibles.'
  const item={id:11,description,started:200,report:analyze(description)}
  const state=seedNotices([project])
  const check=(row,base=state)=>scan(base,[project],{[project.id]:[row]})
  for(const patch of [{closed:true},{pending:true,report:undefined},{noticeId:'previo'}]){
    assert.ok(!check({...item,...patch}).items.some(n=>n.caseId))
  }
  const first=check(item)
  assert.equal(first.items[0].caseId,item.id)
  assert.equal(relatedCase(first.items[0],project,{[project.id]:[item]}),item)
  assert.equal(check(item,first).items.filter(n=>n.caseId===item.id).length,1)
})

test('Los avisos nuevos y guardados conservan la procedencia de cada hallazgo',()=>{
  const notices=entriesFor([...examples,{id:'nuevo',stage:0,name:'Obra nueva'}],{})
  const types=new Set()
  for(const n of notices){
    const origin=originFor({key:n.key,source:n.source})
    types.add(origin.type)
    if(origin.type==='web')assert.ok(new URL(origin.url).hostname.endsWith('.example'))
    else assert.ok(origin.sender&&origin.subject)
  }
  assert.deepEqual(types,new Set(['web','email']))
  assert.deepEqual(originFor({caseId:6,source:'Caso 006 · Plazo'}),{type:'case',label:'Caso 006 · Plazo'})
})

test('La lectura por proyecto respeta las demás obras y sincroniza el total',()=>{
  const {items}=seedNotices(examples)
  const [first,second]=items
  const readOne=markRead(items,null,first.id)
  assert.equal(inboxFor(readOne,first.project).unread,0)
  assert.equal(inboxFor(readOne).unread,1)
  assert.equal(inboxFor(readOne,second.project).unread,1)
  const readProject=markRead(items,second.project)
  assert.equal(inboxFor(readProject,first.project).unread,1)
  assert.equal(inboxFor(readProject,second.project).unread,0)
  assert.equal(inboxFor(markRead(items,null)).unread,0)
  assert.deepEqual(markRead(items,second.project,first.id),items)
})

test('Los avisos siguen al caso cuando se cierra y al reabrirlo, sin mezclar obras',()=>{
  const project=examples[0]
  const {items}=seedNotices(examples)
  const [first,second]=items
  const internal={id:'review',project:project.id,caseId:8}
  const general={id:'general',project:project.id}
  for(const closed of [true,false]){
    const cases=[{id:8,noticeId:first.id,closed},{id:3,closed:false}]
    const groups=groupByCase([...items,internal,general],project,cases)
    assert.deepEqual(groups.get(8),[first,internal])
    assert.deepEqual(groups.get(null),[general])
    assert.equal(groups.has(3),false)
    assert.equal([...groups.values()].flat().includes(second),false)
  }
})

test('Hay ejemplos visibles tanto en casos abiertos como en cerrados',()=>{
  const {items}=seedNotices(examples)
  const statuses=examples.flatMap(project=>{
    const cases=initialCases(project)
    const groups=groupByCase(items,project,cases)
    return cases.filter(c=>groups.has(c.id)).map(c=>c.closed)
  })
  assert.deepEqual(new Set(statuses),new Set([true,false]))
})
