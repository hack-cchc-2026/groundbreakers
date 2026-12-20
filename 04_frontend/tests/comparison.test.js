import {test} from 'node:test'
import assert from 'node:assert/strict'
import {initialCases,analyze} from '../src/caseReview.js'
import {examples} from '../src/projectData.js'
import {entriesFor} from '../src/monitor.js'
import {seedStudy,evaluate} from '../src/study/study.js'
import {designInfo,designCase,caseOptions,subject,noticeSource} from '../src/study/provenance.js'

const project=examples[0]
const [expansion,crossing,order]=initialCases(project)
test('La ampliación se vincula a un solo caso de Providencia',()=>{
  assert.equal(designCase(project,[crossing,expansion]).id,3)
  assert.equal(designCase(examples[1],initialCases(examples[1])),undefined)
  assert.equal(designCase(project,[]),undefined)
  assert.match(subject(expansion),/800 m²/)
})
test('La coordinación no inventa cifras y los casos cerrados conservan sus propuestas',()=>{
  const rows=caseOptions(crossing)
  assert.equal(rows.length,2)
  assert.ok(rows.every(o=>o.time==='Por estimar'&&o.cost==='Por estimar'&&o.author.includes('Ingeniería')))
  assert.ok(caseOptions(order).every(o=>o.author==='Costos'&&o.cost.endsWith('17.850 UF')&&o.status==='Sin evaluar'))
})
test('Las respuestas propias conservan la solicitud original y sus opciones de plazo',()=>{
  const description='Trabajar en dos frentes por 7 semanas con un límite de 8 semanas.'
  const changed={...expansion,description,report:analyze(description),choice:'Propuesta propia',approval:{by:'Oficina técnica'},history:[expansion]}
  const options=caseOptions(changed)
  assert.equal(subject(changed),subject(expansion))
  assert.equal(options[0].author,'Usuario')
  assert.match(options[0].time,/7 semanas · tope de 8 semanas/)
  assert.match(options[0].status,/Aprobada por Oficina técnica/)
  assert.ok(options.some(o=>o.title==='Solicitar una prórroga'))
  assert.ok(options.slice(1).every(o=>!o.approval))
})
test('Se conservan los antecedentes web y de correo de las alertas',()=>{
  const events=entriesFor(examples,{})
  const n=events.find(e=>e.key==='access')
  assert.match(noticeSource(events.find(e=>e.key==='windows')),/Camila Rojas · Cotización/)
  const rows=caseOptions({...expansion,description:n.description},n)
  assert.ok(rows.some(o=>o.title==='Usar el acceso sur'&&o.source.includes('https://obras.example/')))
})
test('La decisión del informe se atribuye solo al diseño recomendado',()=>{
  const v=seedStudy(project).at(-1)
  const r=evaluate(v.data)
  v.actions.push({type:'Aprobada',by:'Equipo'})
  const info=r.options.map(o=>designInfo(o,v.data,r,v))
  assert.equal(info.filter(o=>o.status.startsWith('Aprobada')).length,1)
  assert.equal(info[1].author,'Arquitectura e Ingeniería')
  assert.match(info[1].source,/SAN-02/)
})
