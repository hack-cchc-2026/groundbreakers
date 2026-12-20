import {test} from 'node:test'
import assert from 'node:assert/strict'
import {agents,origins,counts,filterBy,confirmedBy} from '../src/sources.js'

test('Cada agente de dominio tiene sus fuentes y cada fuente un origen conocido',()=>{
  assert.deepEqual(agents.map(a=>a.name),['Normativa','Costos','Plazos','Ingeniería','Match','Mercado'])
  for(const agent of agents){
    assert.ok(agent.sources.length>0,agent.name)
    for(const source of agent.sources){
      assert.ok(origins[source.origin],source.title)
      assert.ok(source.title&&source.publisher&&source.provides,source.title)
      if(source.url)assert.match(source.url,/^https:\/\//,source.title)
    }
  }
})

test('Una fuente pública dice dónde encontrar el dato',()=>{
  for(const agent of agents)for(const source of agent.sources.filter(s=>s.origin==='real'))
    assert.ok(source.url||source.locator||source.date,source.title)
})

test('El conteo y el filtro por origen cuadran',()=>{
  const total=counts()
  const all=agents.reduce((n,a)=>n+a.sources.length,0)
  assert.equal(Object.values(total).reduce((a,b)=>a+b,0),all)
  const simulated=filterBy('simulado')
  assert.ok(simulated.every(a=>a.sources.every(s=>s.origin==='simulado')))
  assert.equal(simulated.reduce((n,a)=>n+a.sources.length,0),total.simulado)
  assert.equal(filterBy(''),agents)
})

test('Marca en uso solo lo que la API informa para ese agente',()=>{
  const server={agentes:[
    {agente:'Normativa',datos_reales:[{dato:'norma de la zona EA5',cita:'Ordenanza Local Refundida PRCP 2007, art. 4.3.11'}]},
    {agente:'Costos',datos_reales:[]},
  ]}
  const [ordenanza]=agents.find(a=>a.name==='Normativa').sources
  const uf=agents.find(a=>a.name==='Costos').sources.find(s=>s.api==='Valores UF')
  assert.equal(confirmedBy(server,'Normativa',ordenanza),true)
  assert.equal(confirmedBy(server,'Costos',uf),false)
  assert.equal(confirmedBy(null,'Normativa',ordenanza),false)
})
