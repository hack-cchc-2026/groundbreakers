import test from 'node:test'
import assert from 'node:assert/strict'
import {mergeProjects,agentLine} from '../src/live/LiveContext.js'
import {originFor,caseEvents,solutions} from '../src/monitor.js'

const server=[
  {id:'p01',name:'Edificio Providencia',location:'Providencia',stage:1,source:'api',favorite:false,cost:'17.800 UF'},
  {id:'p02',name:'Clínica Los Andes',location:'Las Condes',stage:2,source:'api',favorite:false}
]

test('la cartera del servidor conserva favoritos y obras propias del navegador', ()=>{
  const local=[{id:'p01',name:'Otro nombre',favorite:true,versions:[{}]},{id:'x1',name:'Obra creada aquí',source:'local'}]
  const merged=mergeProjects(local,server)
  assert.deepEqual(merged.map(p=>p.id),['x1','p01','p02'])
  const p01=merged.find(p=>p.id==='p01')
  assert.equal(p01.favorite,true)
  assert.equal(p01.name,'Edificio Providencia')
  assert.equal(p01.cost,'17.800 UF')
})

test('una obra editada en este navegador mantiene su nombre', ()=>{
  const local=[{id:'p01',name:'Providencia editada',favorite:false,versions:[{},{}]}]
  assert.equal(mergeProjects(local,server).find(p=>p.id==='p01').name,'Providencia editada')
})

test('la procedencia del agente se describe en español', ()=>{
  assert.equal(agentLine({status:'ok',provider:'mistral',model:'mistral-small-latest',source:'replay'}),'Mistral · mistral-small-latest · respuesta grabada')
  assert.match(agentLine({status:'fallback'}),/reglas locales/)
})

test('un aviso leído por el agente usa su propio origen y sus alternativas', ()=>{
  const notice={id:'p03-ventanas',project:'p03',key:'p03-ventanas',origin:{type:'email',sender:'Ventanas',subject:'Cotización'},
    description:'Cotización de ventanas.',options:[['Negociar','Pedir rebaja.','Solicitar una rebaja al proveedor.'],['Cambiar','Otro proveedor.','Cotizar con otro proveedor.']]}
  assert.equal(originFor(notice).sender,'Ventanas')
  assert.equal(solutions(notice).length,2)
})

test('las alertas de casos se arman sin datos de ejemplo', ()=>{
  const projects=[{id:'p02',stage:2}]
  const records={p02:[{id:1,description:'Choque de ductos.',closed:false,pending:false,report:{status:'blocked',topic:'Coordinación',reason:'Hay interferencia.'},history:[]}]}
  const events=caseEvents(projects,records)
  assert.ok(events.every(e=>e.project==='p02'))
})
