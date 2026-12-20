import assert from 'node:assert/strict'
import test from 'node:test'
import {downloadDriveFile, isExcelFile} from '../src/drive/download.js'
import {connected, pollBudgets, readBudget, rememberToken} from '../src/drive/sync.js'
import {seedStudy, scenarios} from '../src/study/study.js'

test('descarga el original seleccionado con el token temporal y admite unidades compartidas', async t => {
  const controller = new AbortController()
  t.mock.method(globalThis, 'fetch', async (url, options) => {
    assert.equal(url.origin, 'https://www.googleapis.com')
    assert.equal(url.pathname, '/drive/v3/files/plano%2F1')
    assert.equal(url.searchParams.get('alt'), 'media')
    assert.equal(url.searchParams.get('supportsAllDrives'), 'true')
    assert.equal(options.headers.Authorization, 'Bearer token-de-prueba')
    assert.equal(options.signal, controller.signal)
    return new Response('plano sintético', {headers: {'Content-Type': 'application/pdf'}})
  })
  const file = await downloadDriveFile({id: 'plano/1', name: 'Plano.pdf'}, 'token-de-prueba', controller.signal)
  assert.equal(file.name, 'Plano.pdf')
  assert.equal(file.type, 'application/pdf')
  assert.equal(await file.text(), 'plano sintético')
})

test('informa permisos insuficientes, autorización vencida y archivos vacíos', async t => {
  const selection = {id: 'presupuesto', name: 'Presupuesto.xlsx'}
  const fetch = t.mock.method(globalThis, 'fetch')
  for (const [status, message] of [[403, /no permite descargar/], [401, /autorización venció/], [200, /archivo está vacío/]]) {
    fetch.mock.mockImplementationOnce(async () => new Response(null, {status}))
    await assert.rejects(downloadDriveFile(selection, 'token-de-prueba'), message)
  }
})

test('los documentos nativos de Google no se tratan como archivos binarios', async t => {
  const fetch = t.mock.method(globalThis, 'fetch')
  await assert.rejects(downloadDriveFile({
    id: 'presupuesto', name: 'Presupuesto', mimeType: 'application/vnd.google-apps.spreadsheet',
  }, 'token-de-prueba'), /PDF o XLSX/)
  assert.equal(fetch.mock.callCount(), 0)
})

function setup(t, filename = 'Costo.xlsx') {
  rememberToken('solo-en-memoria')
  t.after(()=>rememberToken(null))
  const ref = {id:'local', driveId:'remoto', source:'drive', name:filename}
  const project = {id:'obra-1', model:'obra', projectFiles:[ref], documents:[ref.name], ficha:{campos:{pisos:{valor:5}}}}
  project.versions = seedStudy(project)
  const meta = {id:'remoto', version:'22', headRevisionId:'A', modifiedTime:'2026-12-20T00:00:00Z'}
  const field = {valor:18000, fuente:{archivo:ref.name,ubicacion:'Ficha!B14'}}
  const fetch = t.mock.method(globalThis,'fetch',async url=>{
    assert.equal(url.pathname,'/drive/v3/files/remoto')
    if (url.searchParams.has('fields')) return Response.json(meta)
    return new Response('excel de prueba')
  })
  const preview = t.mock.fn(async ([file])=>{
    assert.equal(file.name,ref.name)
    return {campos:{presupuesto_total_uf:field}}
  })
  const store = t.mock.fn(async (id,file)=>({id:id+meta.headRevisionId,name:file.name}))
  const read = (p=project)=>readBudget(p,p.projectFiles[0],new AbortController().signal,preview,store)
  return {read,project,meta,field,fetch,store,preview}
}

test('consulta cada 5 segundos y detiene el reloj al salir', t=>{
  t.mock.timers.enable({apis:['setInterval']})
  const check=t.mock.fn()
  const stop=pollBudgets(check)
  t.mock.timers.tick(4999)
  assert.equal(check.mock.callCount(),0)
  t.mock.timers.tick(5001)
  assert.equal(check.mock.callCount(),2)
  stop()
  t.mock.timers.tick(5000)
  assert.equal(check.mock.callCount(),2)
})

test('lee el XLSM inicial y sincroniza su siguiente revisión a los 5 segundos', async t=>{
  assert.equal(isExcelFile('Costo.XLSM'), true)
  assert.equal(isExcelFile('Costo.xlsx'), true)
  assert.equal(isExcelFile('Costo.xlsm.pdf'), false)
  const {read,meta,field}=setup(t,'Costo.XLSM')
  const initial=await read()
  meta.headRevisionId='B'
  field.valor=104000
  t.mock.timers.enable({apis:['setInterval']})
  let reading
  const stop=pollBudgets(()=>{reading=read(initial)})
  t.after(stop)
  t.mock.timers.tick(4999)
  assert.equal(reading,undefined)
  t.mock.timers.tick(1)
  const updated=await reading
  assert.equal(updated.versions.at(-1).data.base,104000)
  assert.deepEqual(updated.ficha.campos.presupuesto_total_uf.fuente,{
    archivo:'Costo.XLSM', ubicacion:'Ficha!B14', driveId:'remoto', revision:'B', fecha:meta.modifiedTime,
  })
})

test('vincula un Excel, detecta cambios por revisión y conserva ficha, evidencia y márgenes anteriores', async t=>{
  const {read,project,meta,field,fetch,preview}=setup(t)
  const first=await read()
  assert.equal(first.versions.at(-1).data.base,18000)
  assert.equal(first.driveHistory[0].original.id,'local')
  assert.equal(first.ficha.campos.pisos.valor,5)
  assert.equal(first.ficha.campos.presupuesto_total_uf.fuente.revision,'A')
  assert.ok(!JSON.stringify(first).includes('solo-en-memoria'))
  meta.version='23'
  assert.equal(await read(first),null)
  assert.equal(fetch.mock.callCount(),4)
  assert.equal(preview.mock.callCount(),1)
  meta.headRevisionId='B'
  const same=await read(first)
  assert.equal(same.versions,first.versions)
  meta.headRevisionId='C'
  field.valor=19000
  const next=await read(same)
  assert.equal(next.versions.length,3)
  assert.equal(next.versions[1].data.base,18000)
  assert.equal(next.versions[2].data.base,19000)
  assert.equal(next.ficha.campos.presupuesto_total_uf.valor,19000)
  assert.ok(scenarios(next.versions[2].data)[1].margin<scenarios(next.versions[1].data)[1].margin)
  assert.equal(project.versions.length,1)
  meta.headRevisionId='D'
  field.valor=0
  assert.match((await read(next)).ficha.resumen,/0 UF/)
})

test('no sustituye el original si falta el dato, se elimina el archivo o la revisión cambia en tránsito', async t=>{
  const {read,meta,field,fetch,store}=setup(t)
  for (const value of [null,-1,Infinity,'100']) {
    field.valor=value
    await assert.rejects(read(),/presupuesto_total_uf/)
  }
  meta.trashed=true
  await assert.rejects(read(),/papelera/)
  meta.trashed=false
  fetch.mock.mockImplementationOnce(async()=>Response.json({...meta,headRevisionId:'anterior'}))
  await assert.rejects(read(),/cambió/)
  assert.equal(store.mock.callCount(),0)
})

test('pausa el acceso cuando vence el permiso y exige reconexión', async t=>{
  const {read,fetch}=setup(t)
  fetch.mock.mockImplementationOnce(async()=>new Response(null,{status:401}))
  await assert.rejects(read(),/venció/)
  assert.equal(connected(),false)
  await assert.rejects(read(),/Reconecta/)
  assert.equal(fetch.mock.callCount(),1)
})

test('una revisión escrita por el propio agente no se vuelve a leer ni crea una versión', async t=>{
  const {read,project,meta,preview,store}=setup(t)
  const linked={...project, driveBudget:{file:'local', revision:'Z', version:'21'}, driveWrites:[{driveId:'remoto', revision:meta.headRevisionId, at:1}]}
  const next=await read(linked)
  assert.equal(preview.mock.callCount(),0)
  assert.equal(store.mock.callCount(),0)
  assert.equal(next.versions,linked.versions)
  assert.equal(next.projectFiles,linked.projectFiles)
  assert.equal(next.driveBudget.revision,'A')
})
