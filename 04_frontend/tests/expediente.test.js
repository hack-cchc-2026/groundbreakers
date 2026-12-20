import {test} from 'node:test'
import assert from 'node:assert/strict'
import {classify,replaceFiles,reevaluate,slim,sha256,fingerprint,tone} from '../src/expediente.js'
import {seedStudy,evaluate} from '../src/study/study.js'

const file=(name,text)=>new File([text],name,{type:'application/pdf'})

test('Un archivo con el mismo nombre y otro contenido es una revisión nueva; con la misma huella no cambia nada',async()=>{
  const saved=[{id:'a',name:'ARQ-01.pdf'},{id:'b',name:'MEM-01.pdf'}]
  const stored={a:file('ARQ-01.pdf','R01 16,50'),b:file('MEM-01.pdf','R01 16,50')}
  const hashOf=ref=>sha256(stored[ref.id])
  const result=await classify([file('ARQ-01.pdf','R02 15,50'),file('MEM-01.pdf','R01 16,50'),file('EST-01.pdf','x')],saved,{hashOf})
  assert.deepEqual(result.replaced.map(f=>f.name),['ARQ-01.pdf'])
  assert.deepEqual(result.unchanged,['MEM-01.pdf'])
  assert.deepEqual(result.added.map(f=>f.name),['EST-01.pdf'])
})

test('El reemplazo conserva la versión anterior en el historial',()=>{
  const project={projectFiles:[{id:'a',name:'ARQ-01.pdf'},{id:'b',name:'MEM-01.pdf'}],fileVersions:[]}
  const swap=replaceFiles(project,[{id:'c',name:'ARQ-01.pdf'}],'Revisión nueva',5)
  assert.deepEqual(swap.projectFiles.map(f=>f.id),['b','c'])
  assert.deepEqual(swap.fileVersions,[{id:'a',name:'ARQ-01.pdf',replacedAt:5,reason:'Revisión nueva'}])
})

test('La reevaluación envía todos los originales vigentes y la evaluación anterior, una sola vez',async()=>{
  const previous={estado:'NO CUMPLE',resumen:{},madurez:{},at:1,documentos:[{archivo:'ARQ-01.pdf',codigo:'ARQ-01',revision:'R01',sha256:'f'.repeat(64),campos:{}}],vigentes:{altura_m:{valor:16.5}},normativa:{estado:'NO CUMPLE'}}
  const project={id:'p',projectFiles:[{id:'a',name:'ARQ-01.pdf'},{id:'z',name:'modelo.ifc'}],expediente:{actual:previous,historial:[],decisiones:{x:{estado:'rechazada'}}}}
  const calls=[]
  const next=await reevaluate(project,{at:9,getFile:async(_,ref)=>file(ref.name,'R02'),evaluate:async(files,options)=>{
    calls.push({names:files.map(f=>f.name),options});return {estado:'REQUIERE CORRECCIÓN',documentos:[{archivo:'ARQ-01.pdf',sha256:'a'.repeat(64)}]}}})
  assert.equal(calls.length,1)
  assert.deepEqual(calls[0].names,['ARQ-01.pdf'])
  assert.deepEqual(calls[0].options.anterior,slim(previous))
  assert.deepEqual(calls[0].options.decisiones,{x:{estado:'rechazada'}})
  assert.equal(next.expediente.actual.estado,'REQUIERE CORRECCIÓN')
  assert.equal(next.expediente.actual.at,9)
  assert.equal(next.expediente.historial[0].estado,'NO CUMPLE')
  assert.deepEqual(fingerprint(next.expediente.actual),['ARQ-01.pdf@aaaaaaaaaaaa'])
  assert.equal(tone('NO CUMPLE'),'red')
})

test('Un proyecto importado usa la altura declarada y los límites de la norma, no pisos por 3',()=>{
  const campos={pisos:{valor:5},altura_m:{valor:16.5},superficie_planta_m2:{valor:320},superficie_total_m2:{valor:1600}}
  const expediente={actual:{normativa:{controles:[{regla:'altura',limite:16},{regla:'pisos',limite:5}]}}}
  const [v]=seedStudy({id:'importado',name:'Patio El Avellanito',location:'Providencia',stage:0,ficha:{campos},expediente})
  assert.equal(v.data.levels,5)
  assert.equal(v.data.plate,320)
  assert.equal(v.data.goal,0)
  assert.equal(v.data.height,16)
  const b=evaluate(v.data).options.find(o=>o.id==='B')
  assert.equal(b.height,16.5)
  assert.equal(b.area,0)
  assert.ok(b.reasons.includes('Excede la altura o los pisos permitidos'))
  const a=evaluate(v.data).options.find(o=>o.id==='A')
  assert.equal(a.height,19.8)  // 6 pisos con la altura media declarada de 3,30 m
})
