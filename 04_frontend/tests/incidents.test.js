import test from 'node:test'
import assert from 'node:assert/strict'
import {addBatch,filterIncidents,busiestWeeks,toggleIncident} from '../src/incidents.js'

const sample=[
 {id:'a',project:'p01',category:'Clima',weeks:[2,3],priority:'Alta'},
 {id:'b',project:'p01',category:'Costos',weeks:[3,4],priority:'Media'},
 {id:'c',project:'p01',category:'Diseño',weeks:[3,4,5],priority:'Alta'}
]
test('Un lote agrega varios eventos y la misma revisión no los duplica',()=>{
 const first=addBatch({items:[]},sample,100)
 const second=addBatch(first,sample,200)
 assert.equal(first.items.length,3)
 assert.equal(second.items.length,3)
 assert.deepEqual(busiestWeeks(second.items),[[3,3],[4,2]])
 assert.equal(filterIncidents(second.items,'active','Costos',3)[0].id,'b')
 assert.equal(filterIncidents(second.items,'active','Clima',4).length,0)
})
test('Resolver un evento deja los demás activos y permite reabrirlo',()=>{
 const items=toggleIncident(sample,'p01','c',150)
 assert.deepEqual(busiestWeeks(items),[[3,2]])
 assert.equal(filterIncidents(items,'resolved')[0].id,'c')
 assert.equal(filterIncidents(items,'active').length,2)
 const updated=addBatch({items},sample,180)
 assert.equal(filterIncidents(updated.items,'resolved').length,1)
 assert.equal(filterIncidents(toggleIncident(updated.items,'p01','c',190),'active').length,3)
 assert.deepEqual(toggleIncident(sample,'p02','a',220),sample)
})

import {samplesFor,incidentInfo} from '../src/incidents.js'
import {entriesFor,scan,originFor,solutions} from '../src/monitor.js'
import {examples} from '../src/projectData.js'

test('Los eventos opcionales son propios de cada proyecto y permanecen en próximas revisiones',()=>{
 const p=examples.find(p=>p.id==='p01')
 const first=scan({items:[]},[p],{},100)
 const extras=samplesFor(p,true)
 assert.ok(extras.length>=2)
 for(const n of extras){
   const o=originFor(n)
   assert.ok(o.url||(o.sender&&o.subject))
   assert.ok(solutions(n).length>=2)
 }
 const second=addBatch(first,extras.slice(0,2),200)
 assert.equal(second.items.length,8)
 assert.equal(scan(second,[p],{},300).items,second.items)
 assert.equal(samplesFor({...p,stage:3},true).length,0)
})
test('Mover el cierre recalcula las coincidencias sin modificar los demás eventos',()=>{
 const records=entriesFor(examples,{}).filter(n=>n.project==='p01')
 const preview=(start,end)=>records.map(n=>incidentInfo(n,{closure:true,start,end}))
 assert.deepEqual(busiestWeeks(preview(3,4)),[[3,3],[4,5]])
 assert.deepEqual(busiestWeeks(preview(7,8)),[[3,2],[4,4]])
 assert.equal(preview(4,5).find(n=>n.key==='access').impact,'El cierre coincide con la entrega de acero en la semana 4.')
})
