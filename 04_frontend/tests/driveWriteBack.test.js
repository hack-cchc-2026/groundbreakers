import {test} from 'node:test'
import assert from 'node:assert/strict'
import {writeBack,approvalRecord,ownRevision} from '../src/drive/writeBack.js'
import {sha256} from '../src/expediente.js'

const pdf=text=>new File([text],'MEM-01.pdf',{type:'application/pdf'})
const original=pdf('MEM-01 R01 16,50'),corrected=pdf('MEM-01 R02 15,50')

// Drive v3 simulado: un archivo con historial de revisiones y huella SHA-256.
async function fakeDrive({tamper=false,badUpload=false,canEdit=true}={}){
  const state={revisions:[{id:'r1',content:original,keepForever:false}],parents:['carpeta'],calls:[]}
  const head=()=>state.revisions.at(-1)
  const meta=async()=>({id:'F1',name:'MEM-01.pdf',mimeType:'application/pdf',parents:state.parents,webViewLink:'https://drive.google.com/file/d/F1/view',
    headRevisionId:head().id,trashed:false,capabilities:{canEdit},sha256Checksum:tamper?'otro':await sha256(head().content),
    lastModifyingUser:{displayName:'Persona aprobadora',emailAddress:'aprobadora@example.com'}})
  const fetchImpl=async(input,init={})=>{
    const url=new URL(input),method=init.method||'GET'
    state.calls.push(method+' '+url.pathname+(url.searchParams.get('uploadType')?' upload':''))
    assert.equal(init.headers.Authorization,'Bearer token')
    const json=body=>new Response(JSON.stringify(body),{status:200,headers:{'Content-Type':'application/json'}})
    if(url.pathname.includes('/revisions/')){
      const body=JSON.parse(init.body)
      const revision=state.revisions.find(r=>url.pathname.endsWith('/'+r.id))
      revision.keepForever=body.keepForever
      return json({id:revision.id,keepForever:revision.keepForever})
    }
    if(url.pathname.startsWith('/upload/')){
      assert.equal(method,'PATCH')
      assert.equal(url.searchParams.get('keepRevisionForever'),'true')
      const content=badUpload&&state.revisions.length===1?pdf('dañado'):init.body
      state.revisions.push({id:'r'+(state.revisions.length+1),content,keepForever:true})
      return json(await meta())
    }
    return json(await meta())
  }
  return {state,fetchImpl}
}

test('Actualiza el mismo archivo de Drive, respalda la revisión anterior y verifica el contenido',async()=>{
  const {state,fetchImpl}=await fakeDrive()
  const result=await writeBack({driveId:'F1',original,corrected,expectedSha:await sha256(original),token:'token',fetchImpl})
  assert.equal(result.after.id,'F1')
  assert.equal(result.backup,'r1')
  assert.equal(result.revision,'r2')
  assert.equal(state.revisions[0].keepForever,true)
  assert.equal(await sha256(state.revisions.at(-1).content),await sha256(corrected))
  assert.deepEqual(result.after.parents,['carpeta'])
  assert.equal(result.link,'https://drive.google.com/file/d/F1/view')
  assert.equal(result.user.displayName,'Persona aprobadora')
  assert.deepEqual(state.calls,['GET /drive/v3/files/F1','PATCH /drive/v3/files/F1/revisions/r1','PATCH /upload/drive/v3/files/F1 upload'])
})

test('Si el original cambió en Drive después de la evaluación, no escribe nada',async()=>{
  const {state,fetchImpl}=await fakeDrive({tamper:true})
  await assert.rejects(writeBack({driveId:'F1',original,corrected,expectedSha:await sha256(original),token:'token',fetchImpl}),
    error=>error.conflict&&/cambió en Drive/.test(error.message))
  assert.equal(state.revisions.length,1)
  assert.ok(!state.calls.some(c=>c.includes('upload')||c.includes('revisions')))
})

test('Sin permiso de edición no escribe nada',async()=>{
  const {state,fetchImpl}=await fakeDrive({canEdit:false})
  await assert.rejects(writeBack({driveId:'F1',original,corrected,expectedSha:await sha256(original),token:'token',fetchImpl}),/no puede editar/)
  assert.equal(state.revisions.length,1)
})

test('Si la verificación falla después de escribir, restituye el original y lo informa',async()=>{
  const {state,fetchImpl}=await fakeDrive({badUpload:true})
  await assert.rejects(writeBack({driveId:'F1',original,corrected,expectedSha:await sha256(original),token:'token',fetchImpl}),
    error=>error.written&&error.restored)
  assert.equal(await sha256(state.revisions.at(-1).content),await sha256(original))
})

test('El registro guarda quién aprobó, cuándo, archivo, revisiones y valores; el monitoreo reconoce la revisión propia',()=>{
  const suggestion={id:'s1',documento:'MEM-01.pdf',codigo:'MEM-01',revision:'R01',revision_propuesta:'R02',agente:'Ingeniería',
    origen:{codigo:'ARQ-01',revision:'R02'},cambios:[{campo:'altura_m',nombre:'Altura total',ubicacion:'pág. 1',valor_actual:'16,50 m',valor_propuesto:'15,50 m'}]}
  const record=approvalRecord(suggestion,{at:7,approver:{nombre:'Persona aprobadora',cuenta:'aprobadora@example.com'},
    drive:{after:{id:'F1'},backup:'r1',revision:'r2',link:'L',sha:{antes:'a',despues:'b'}}})
  assert.deepEqual([record.at,record.archivo,record.revision,record.destino,record.estado],[7,'MEM-01.pdf',{antes:'R01',despues:'R02'},'drive','aplicado'])
  assert.deepEqual(record.cambios[0],{campo:'altura_m',nombre:'Altura total',ubicacion:'pág. 1',antes:'16,50 m',despues:'15,50 m'})
  assert.deepEqual(record.drive,{fileId:'F1',respaldo:'r1',revision:'r2',enlace:'L',sha:{antes:'a',despues:'b'}})
  assert.equal(record.aprobadoPor.nombre,'Persona aprobadora')
  const project={driveWrites:[{driveId:'F1',revision:'r2'}]}
  assert.ok(ownRevision(project,'F1','r2'))
  assert.ok(!ownRevision(project,'F1','r3'))
})
