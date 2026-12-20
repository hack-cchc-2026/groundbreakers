import {test} from 'node:test'
import assert from 'node:assert/strict'
import {discoveryPlan, startDiscovery, discover} from '../src/drive/discovery.js'
import {observe, reconcile, linkedRefs} from '../src/drive/googleSync.js'
import {FOLDER, listChildren} from '../src/drive/googleApi.js'

const meta = (id, name, parent = 'root') => ({id, name, parents:[parent], mimeType:'application/pdf', headRevisionId:'1'})
const pdf = meta('9', 'PR-A21_PROG-01_Cronograma.pdf')
const project = {projectFiles:Array.from({length:8}, (_, i) => ({
  id:'ref'+i, name:'PR-A21_' + i + '.pdf', drive:{fileId:String(i), parents:['root'], headRevisionId:'1'}
}))}
const plan = discoveryPlan([], linkedRefs(project))
const api = {fileMeta:async id => meta(id, 'PR-A21_0.pdf'), listChildren:async () => [pdf]}

test('Archivos individuales, sin cambios visibles con drive.file y con lectura opcional por prefijo',async()=>{
  const obs=await observe(project,{feed:[],token:'individual'})
  assert.deepEqual(reconcile(project,obs),[])
  const session=await startDiscovery(plan,'lectura',null,api)
  await discover(session,project,obs,null,{listChildren: async (id,token,signal,prefix)=>{
    assert.deepEqual([id,token,prefix],['root','lectura','PR-A21_'])
    return [pdf,meta('8','PR-A210_privado.pdf'),meta('10','PR-A21_otro.pdf','otro'),
      meta('11','PR-A21_nota.docx'),{...pdf,id:'12',trashed:true},meta('13','PR-A21_Anexo.xlsx')]
  }})
  const changes=reconcile(project,obs)
  assert.deepEqual(changes.map(c=>[c.kind,c.meta.id,c.autoLocation]),[['added','9','root'],['added','13','root']])
  assert.ok(!JSON.stringify(changes).includes('lectura'))
})
test('No se infiere una carpeta completa ni se mezcla una cuenta sin acceso al archivo',async()=>{
  assert.equal(discoveryPlan([],[]), null)
  assert.equal(discoveryPlan([],[...project.projectFiles,{name:'OTRO.pdf',drive:{fileId:'22'}}]),null)
  assert.equal(discoveryPlan([{folderId:'root'}],[]),null)
  await assert.rejects(startDiscovery(plan,'lectura',null,{fileMeta:async()=>({missing:true})}))
})
test('El permiso individual no da por eliminado un archivo automático. La siguiente revisión sí se detecta',async()=>{
  const p={projectFiles:[{id:'ref9',name:pdf.name,drive:{fileId:pdf.id,autoRead:true,autoLocation:'root',headRevisionId:'1',parents:['root']}}]}
  const obs=await observe(p,{token:'individual',api:{fileMeta:async()=>{throw Error('permiso equivocado')}}})
  assert.deepEqual(reconcile(p,obs),[])
  const session=await startDiscovery(plan,'lectura',null,api)
  await discover(session,p,obs,null,api)
  assert.deepEqual(reconcile(p,obs),[])
  const next = await observe(p,{feed:[]})
  await discover(session,p,next,null,{listChildren:async()=>[{...pdf,headRevisionId:'2'}]})
  assert.deepEqual(reconcile(p,next).map(c=>c.kind),['modified'])
})
test('Carpetas elegidas y subcarpetas, incluyendo el primer ciclo. Evita duplicar archivos del feed',async()=>{
  const folder=discoveryPlan([{name:'Proyecto',folderId:'dir'}],[])
  const session=await startDiscovery(folder,'lectura',null,{fileMeta:async id=>({id,mimeType:FOLDER})})
  const obs=await observe(project,{feed:[]})
  obs.items.set(pdf.id,pdf)
  obs.fromFolder.set(pdf.id,'dir')
  await discover(session,project,obs,null,{walkFolder:async()=>({files:[pdf,meta('x','Anexo.xlsx','sub')]})})
  assert.deepEqual(reconcile(project,obs).map(c=>[c.meta.id,c.autoLocation]),[['9',undefined],['x','dir']])
})
test('La consulta a Drive usa la carpeta y el prefijo, y pagina sin mezclar proyectos',async t=>{
  let count=0
  t.mock.method(globalThis,'fetch', async url=>{
    assert.equal(url.searchParams.get('q'),"'root' in parents and trashed=false and name contains 'PR-A21_'")
    return Response.json(++count===1 ? {files:[],nextPageToken:'2'} : {files:[pdf]})
  })
  assert.deepEqual(await listChildren('root','simulado',null,'PR-A21_'),[pdf])
  assert.equal(count,2)
})
