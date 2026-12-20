// Pruebas SIMULADAS de la sincronización con OneDrive: Microsoft Graph lo responde scripts/onedrive-simulado.mjs
// sobre una copia temporal de los PDF reales del expediente PR-A21. No se conectan a OneDrive real.
import {test, beforeEach, afterEach} from 'node:test'
import assert from 'node:assert/strict'
import {mkdtempSync, cpSync, readFileSync, writeFileSync, rmSync, renameSync, mkdirSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {createSimulatedDrive} from '../scripts/onedrive-simulado.mjs'
import * as graph from '../src/drive/oneDriveGraph.js'
import {observe, reconcile, apply, linkFolder, unlink, isLinked, describeDocument} from '../src/drive/oneDriveSync.js'
import {sha256, reevaluate} from '../src/expediente.js'
import {syncCases} from '../src/expedienteCases.js'
import {seedStudy} from '../src/study/study.js'

const fixtures = new URL('../src/test-fixtures/Providencia/01_Actuales/PR-A21_Patio_El_Avellanito/', import.meta.url).pathname
const R02 = readFileSync(fixtures + 'revisiones/02_Reemplazo_del_plano/PR-A21_ARQ-01_Corte_y_planta.pdf')
const MEM_FIXED = readFileSync(fixtures + 'revisiones/03_Memoria_corregida/PR-A21_MEM-01_Memoria.pdf')
const states = JSON.parse(readFileSync(new URL('./fixtures/expediente-pr-a21.json', import.meta.url)))
const ARQ = 'PR-A21_ARQ-01_Corte_y_planta.pdf', MEM = 'PR-A21_MEM-01_Memoria.pdf'

let dir, folder, drive, blobs, calls, fetchMock
beforeEach(t => {
  dir = mkdtempSync(join(tmpdir(), 'gz-onedrive-'))
  folder = join(dir, 'PR-A21')
  cpSync(fixtures, folder, {recursive: true, filter: src => !src.includes('revisiones')})
  drive = createSimulatedDrive(dir, {origin: 'https://graph.microsoft.com'})
  fetchMock = t.mock.method(globalThis, 'fetch', (input, init) => drive.handle(input, init))
  blobs = new Map()
  calls = {evaluate: 0, download: 0}
})
afterEach(() => rmSync(dir, {recursive: true, force: true}))

// El orquestador real responde estas mismas evaluaciones (grabadas del backend) según las huellas recibidas.
async function evaluate(files) {
  calls.evaluate++
  const shas = new Set(await Promise.all(files.map(f => sha256(f))))
  const state = Object.values(states).find(s => s.documentos.length === shas.size && s.documentos.every(d => shas.has(d.sha256)))
  if (!state) throw new Error('Combinación de documentos sin evaluación grabada')
  return structuredClone(state)
}
const deps = (at = Date.now()) => ({
  download: item => { calls.download++; return graph.downloadOneDriveFile(item, 'simulado') },
  store: async (_, file) => { const id = crypto.randomUUID(); blobs.set(id, file); return {id, name: file.name, size: file.size} },
  getFile: async (_, ref) => blobs.get(ref.id),
  hashOf: async ref => sha256(blobs.get(ref.id)),
  evaluate, at,
})
const newProject = () => ({id: 'pr-a21', name: 'Patio El Avellanito', model: 'edificio', projectFiles: [], documents: [],
  ficha: {campos: {altura_m: {valor: 16.5}}}, versions: seedStudy({id: 'pr-a21', name: 'Patio', ficha: {campos: {}}}, 1)})
const folderItem = () => graph.linkFor({id: drive.idOf('PR-A21'), name: 'PR-A21', parentReference: {driveId: 'simdrive', id: 'root'}}, {folderId: drive.idOf('PR-A21')})
async function link(project) {
  const linked = await linkFolder(project, folderItem(), {token: 'simulado', at: 1000})
  return apply(linked.project, linked.changes, deps(1000))
}
async function poll(project, at) {
  const observation = await observe(project, {token: 'simulado'})
  const changes = reconcile(project, observation)
  const result = await apply(project, changes, deps(at))
  const folders = result.project.oneDrive?.folders?.map(f => ({...f, deltaLink: observation.cursors[f.folderId] ?? f.deltaLink}))
  return {...result, changes, project: folders ? {...result.project, oneDrive: {...result.project.oneDrive, folders}} : result.project}
}
const write = (name, content) => writeFileSync(join(folder, name), content)
const ref = (p, name) => p.projectFiles.find(f => f.name === name)

test('Prueba PR-A21: reemplazar el plano en OneDrive cierra el caso de altura y abre el de la memoria, sin subirlo a mano', async () => {
  // Estado inicial: la carpeta se vincula y se evalúa una vez.
  let {project, report} = await link(newProject())
  assert.equal(project.projectFiles.length, 8)
  assert.ok(project.projectFiles.every(f => f.source === 'onedrive' && f.oneDrive.itemId && f.oneDrive.driveId === 'simdrive' && f.oneDrive.sha256 && f.oneDrive.cTag && f.oneDrive.folderLink))
  assert.equal(project.expediente.actual.estado, 'NO CUMPLE')
  assert.equal(calls.evaluate, 1)
  let cases = syncCases([], project.expediente.actual, {project: project.id, version: 2, at: 1}).items
  assert.deepEqual(cases.map(c => [c.id, c.closed, c.description.split('. ')[0]]), [[1, false, 'Incumplimiento de altura máxima']])
  const arqId = ref(project, ARQ).oneDrive.itemId

  // Sin cambios en OneDrive: no se descarga ni se evalúa nada.
  let result = await poll(project, 2000)
  assert.equal(result.changes.length, 0)
  assert.equal(calls.evaluate, 1)

  // ARQ-01 R02 reemplaza el archivo directamente en OneDrive (mismo Item ID).
  write(ARQ, R02)
  result = await poll(project, 3000)
  assert.deepEqual(result.changes.map(c => c.kind), ['modified'])
  assert.equal(calls.evaluate, 2)
  project = result.project
  assert.equal(ref(project, ARQ).oneDrive.itemId, arqId)
  assert.equal(project.expediente.actual.estado, 'REQUIERE CORRECCIÓN')
  assert.equal(project.expediente.actual.vigentes.altura_m.valor, 15.5)
  assert.equal(project.ficha.campos.altura_m.valor, 15.5)
  assert.equal(project.ficha.campos.altura_m.fuente.revision, 'R02')
  assert.equal(project.fileVersions.length, 1, 'la versión anterior queda en el historial')
  assert.equal(project.fileVersions[0].oneDrive.itemId, arqId)
  assert.equal(project.versions.length, 3, 'inicial, vinculación de la carpeta y versión de OneDrive')
  assert.match(project.versions.at(-1).source, /^OneDrive · PR-A21_ARQ-01/)
  assert.deepEqual(result.report.resueltos, ['Incumplimiento de altura máxima'])
  assert.deepEqual(result.report.nuevos, ['Memoria descriptiva desactualizada'])
  assert.ok(result.report.agentes.includes('Normativa'))
  cases = syncCases(cases, project.expediente.actual, {project: project.id, version: 3, at: 2}).items
  assert.deepEqual(cases.map(c => [c.id, c.closed]).sort(), [[1, true], [2, false]])
  const memo = project.expediente.actual.discrepancias[0]
  assert.equal(memo.codigo, 'MEM-01')
  assert.ok(memo.aplicable, 'propone corregir el PDF')

  // Aprobación humana: la corrección de MEM-01 queda local (OneDrive es de solo lectura) y se vuelve a evaluar.
  const memRef = ref(project, MEM)
  const fixedId = crypto.randomUUID()
  blobs.set(fixedId, new File([MEM_FIXED], MEM, {type: 'application/pdf'}))
  project = {...project, projectFiles: project.projectFiles.map(f => f === memRef ? {...f, id: fixedId, size: MEM_FIXED.length, oneDrive: {...f.oneDrive, correccionLocal: {at: 4000}}} : f)}
  project = await reevaluate(project, {getFile: deps().getFile, evaluate, at: 4000})
  assert.equal(project.expediente.actual.estado, 'VÁLIDO PARA LOS CONTROLES VERIFICADOS')
  cases = syncCases(cases, project.expediente.actual, {project: project.id, version: 4, at: 3}).items
  assert.ok(cases.every(c => c.closed))
  const evaluations = calls.evaluate

  // El OneDrive original de MEM-01 no cambió: la corrección local se mantiene.
  result = await poll(project, 5000)
  assert.equal(result.changes.length, 0)
  // Si alguien sube esa misma corrección a OneDrive, la huella coincide: no hay evaluación nueva.
  write(MEM, MEM_FIXED)
  result = await poll(project, 6000)
  assert.deepEqual(result.changes.map(c => c.kind), ['modified'])
  assert.equal(result.evaluated, false)
  assert.equal(calls.evaluate, evaluations)
  assert.equal(ref(result.project, MEM).oneDrive.correccionLocal, undefined)
})

test('Un archivo eliminado no cierra casos ni se evalúa; si vuelve con el mismo nombre y otro Item ID, se reconoce', async () => {
  let {project} = await link(newProject())
  const before = ref(project, ARQ)
  rmSync(join(folder, ARQ))
  let result = await poll(project, 2000)
  assert.deepEqual(result.changes.map(c => c.kind), ['deleted'])
  assert.equal(result.evaluated, false)
  project = result.project
  assert.ok(ref(project, ARQ).oneDrive.deletedAt, 'conserva la última copia marcada como eliminada')
  assert.equal(project.expediente.actual.estado, 'NO CUMPLE')
  // Vuelve a subirse con el mismo nombre: Item ID nuevo, contenido nuevo (R02).
  write(ARQ, R02)
  result = await poll(project, 3000)
  assert.deepEqual(result.changes.map(c => c.kind), ['replaced'])
  project = result.project
  const after = ref(project, ARQ)
  assert.notEqual(after.oneDrive.itemId, before.oneDrive.itemId)
  assert.equal(after.oneDrive.previousItemId, before.oneDrive.itemId)
  assert.equal(after.oneDrive.deletedAt, undefined)
  assert.equal(project.expediente.actual.estado, 'REQUIERE CORRECCIÓN')
})

test('Renombrar o reescribir el mismo contenido actualiza el vínculo sin ejecutar agentes', async () => {
  let {project} = await link(newProject())
  const evaluations = calls.evaluate
  const id = ref(project, 'PR-A21_EETT-01_Especificaciones.pdf').oneDrive.itemId
  renameSync(join(folder, 'PR-A21_EETT-01_Especificaciones.pdf'), join(folder, 'PR-A21_EETT-01_Especificaciones_v2.pdf'))
  let result = await poll(project, 2000)
  assert.deepEqual(result.changes.map(c => c.kind), ['renamed'])
  project = result.project
  const renamed = ref(project, 'PR-A21_EETT-01_Especificaciones_v2.pdf')
  assert.equal(renamed.oneDrive.itemId, id)
  assert.ok(project.documents.includes('PR-A21_EETT-01_Especificaciones_v2.pdf'))
  assert.ok(!project.documents.includes('PR-A21_EETT-01_Especificaciones.pdf'))
  // Mismo contenido escrito de nuevo: cambia la etiqueta, no la huella.
  write(MEM, readFileSync(join(folder, MEM)))
  result = await poll(project, 3000)
  assert.equal(result.evaluated, false)
  assert.equal(calls.evaluate, evaluations)
  assert.equal(result.project.versions.length, project.versions.length)
})

test('Varios cambios simultáneos se agrupan en una sola evaluación; un archivo nuevo en una subcarpeta se agrega', async () => {
  let {project} = await link(newProject())
  const evaluations = calls.evaluate
  write(ARQ, R02)
  mkdirSync(join(folder, 'Anexos'))
  writeFileSync(join(folder, 'Anexos', 'Nota.txt'), 'nota sintética')
  let result = await poll(project, 2000)
  assert.deepEqual(result.changes.map(c => c.kind).sort(), ['added', 'modified'])
  assert.equal(calls.evaluate, evaluations + 1, 'una sola evaluación para los dos cambios')
  project = result.project
  assert.ok(ref(project, 'Nota.txt').oneDrive.folderLink)
  assert.ok(project.documents.includes('Nota.txt'))
  assert.equal(project.expediente.actual.estado, 'REQUIERE CORRECCIÓN')
  // ARQ y MEM cambian a la vez: una evaluación y una versión.
  rmSync(join(folder, 'Anexos'), {recursive: true})
  write(MEM, MEM_FIXED)
  write('PR-A21_EETT-01_Especificaciones.pdf', readFileSync(join(folder, 'PR-A21_EETT-01_Especificaciones.pdf')))
  result = await poll(project, 3000)
  assert.deepEqual(result.changes.map(c => c.kind).sort(), ['deleted', 'modified', 'modified'])
  assert.equal(calls.evaluate, evaluations + 2)
  assert.equal(result.project.expediente.actual.estado, 'VÁLIDO PARA LOS CONTROLES VERIFICADOS')
  assert.equal(result.project.versions.length, project.versions.length + 1)
})

test('Archivos sueltos: metadatos en lote, reemplazo y archivo vuelto a subir en su carpeta', async () => {
  // Proyecto existente con archivos importados uno a uno (sin carpeta vinculada).
  const items = await graph.childrenOf('simdrive', drive.idOf('PR-A21'), 'simulado')
  let project = newProject()
  for (const item of items.filter(i => i.file)) {
    const file = await graph.downloadOneDriveFile(item, 'simulado')
    const stored = await deps().store(project.id, file)
    project.projectFiles.push({...stored, source: 'onedrive', oneDrive: {...file.oneDrive, sha256: await sha256(file)}})
  }
  project.documents = project.projectFiles.map(f => f.name)
  project = await reevaluate(project, {getFile: deps().getFile, evaluate, at: 1})
  assert.ok(isLinked(project))
  fetchMock.mock.resetCalls()
  let result = await poll(project, 2000)
  assert.equal(result.changes.length, 0)
  assert.equal(fetchMock.mock.callCount(), 1, 'una sola llamada $batch para 8 archivos')
  rmSync(join(folder, ARQ))
  write(ARQ, R02)
  result = await poll(project, 3000)
  assert.deepEqual(result.changes.map(c => c.kind), ['replaced'])
  assert.equal(result.project.expediente.actual.estado, 'REQUIERE CORRECCIÓN')
})

test('Vincular una carpeta a un proyecto existente conserva su historial y no duplica archivos', async () => {
  // Proyecto creado con carga manual (sin OneDrive), ya evaluado.
  let project = newProject()
  for (const name of ['PR-A21_00_Ficha.pdf', ARQ, MEM]) {
    const file = new File([readFileSync(join(folder, name))], name, {type: 'application/pdf'})
    project.projectFiles.push(await deps().store(project.id, file))
  }
  project.documents = project.projectFiles.map(f => f.name)
  project.fileVersions = [{id: 'antigua', name: 'PR-A21_00_Ficha.pdf', replacedAt: 1}]
  const linked = await linkFolder(project, folderItem(), {token: 'simulado', at: 1000})
  assert.deepEqual(linked.changes.map(c => c.kind).sort(), [...Array(3).fill('relink'), ...Array(5).fill('added')].sort())
  const result = await apply(linked.project, linked.changes, deps(1000))
  assert.equal(result.project.projectFiles.length, 8)
  assert.equal(new Set(result.project.projectFiles.map(f => f.name)).size, 8)
  assert.ok(result.project.projectFiles.every(f => f.oneDrive?.itemId))
  assert.deepEqual(result.project.fileVersions.map(f => f.id), ['antigua'], 'los tres ya cargados tenían el mismo contenido')
  const off = unlink(result.project, 2000)
  assert.equal(isLinked(off), false)
  assert.equal(off.projectFiles.length, 8)
  assert.ok(off.projectFiles.every(f => f.oneDriveUnlinked))
})

test('Errores de Graph: espera por 429, reconexión por 401 y relectura completa por 410', async t => {
  fetchMock.mock.restore()
  const fetch = t.mock.method(globalThis, 'fetch')
  fetch.mock.mockImplementationOnce(async () => new Response(null, {status: 429, headers: {'Retry-After': '7'}}))
  await assert.rejects(graph.itemsMetadata([{driveId: 'd', itemId: 'x'}], 't'), e => e.throttled && e.retryAfter === 7)
  fetch.mock.mockImplementationOnce(async () => new Response(null, {status: 401}))
  await assert.rejects(graph.childrenOf('d', 'x', 't'), e => e.expired)
  // Un ítem del lote con 429 también se informa (no se toma como eliminado).
  fetch.mock.mockImplementationOnce(async () => Response.json({responses: [{id: '0', status: 429, headers: {'Retry-After': '3'}, body: {}}]}))
  await assert.rejects(graph.itemsMetadata([{driveId: 'd', itemId: 'x'}], 't'), e => e.throttled && e.retryAfter === 3)
  // 410: se vuelve a enumerar desde Location y se marca como lectura completa.
  const location = 'https://graph.microsoft.com/v1.0/drives/d/items/f/delta?token=nuevo'
  fetch.mock.mockImplementationOnce(async () => new Response(JSON.stringify({error: {code: 'resyncChangesApplyDifferences'}}), {status: 410, headers: {Location: location}}))
  fetch.mock.mockImplementationOnce(async url => { assert.equal(String(url), location); return Response.json({value: [{id: 'a', name: 'A.pdf', file: {}}], '@odata.deltaLink': location + '2'}) }, fetch.mock.callCount() + 1)
  const out = await graph.folderDelta({driveId: 'd', folderId: 'f', deltaLink: 'https://graph.microsoft.com/v1.0/drives/d/items/f/delta?token=viejo'}, 't')
  assert.equal(out.resync, true)
  assert.equal(out.items.length, 1)
  await assert.rejects(graph.folderDelta({driveId: 'd', folderId: 'f', deltaLink: 'https://otro.example/delta'}, 't'), /dirección inesperada/)
})

test('Una lectura fallida no modifica el proyecto (se conserva la última versión válida)', async t => {
  const {project} = await link(newProject())
  write(ARQ, R02)
  const failing = {...deps(), download: async () => { throw new TypeError('sin red') }}
  const observation = await observe(project, {token: 'simulado'})
  await assert.rejects(apply(project, reconcile(project, observation), failing), /sin red/)
  assert.equal(project.expediente.actual.estado, 'NO CUMPLE')
  assert.equal(describeDocument(ARQ), 'plano ARQ-01')
  assert.equal(describeDocument('Notas.txt'), 'documento Notas.txt')
  void t
})
