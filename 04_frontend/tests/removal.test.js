import test from 'node:test'
import assert from 'node:assert/strict'
import {withoutProject,remember,omit} from '../src/projectRemoval.js'
import {mergeProjects} from '../src/live/LiveContext.js'

test('eliminar un proyecto quita la obra, sus casos, entregas y avisos', ()=>{
  const state={
    projects:[{id:'a',name:'Obra A'},{id:'b',name:'Obra B'}],
    records:{a:[{id:1}],b:[{id:2}]},
    deliveries:{a:[{id:'d1'}]},
    feed:{checked:1,items:[{id:'n1',project:'a'},{id:'n2',project:'b'}]},
  }
  const next=withoutProject(state,'a')
  assert.deepEqual(next.projects.map(p=>p.id),['b'])
  assert.deepEqual(next.records,{b:[{id:2}]})
  assert.deepEqual(next.deliveries,{})
  assert.deepEqual(next.feed,{checked:1,items:[{id:'n2',project:'b'}]})
  assert.equal(omit(state.records,'zzz'),state.records)  // sin cambios si no existe
})

test('una obra eliminada no vuelve con la sincronización de la API', ()=>{
  const server=[{id:'p01',name:'Edificio Providencia'},{id:'p02',name:'Clínica Los Andes'}]
  const removed=remember(remember([],'p01'),'p01')
  assert.deepEqual(removed,['p01'])
  assert.deepEqual(mergeProjects([{id:'x1',name:'Local'}],server,removed).map(p=>p.id),['x1','p02'])
  assert.deepEqual(mergeProjects([],server).map(p=>p.id),['p01','p02'])
})
