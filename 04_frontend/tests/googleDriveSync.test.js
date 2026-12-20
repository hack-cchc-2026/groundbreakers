// Pruebas SIMULADAS de la sincronización con Google Drive: Drive API v3 la responde scripts/google-drive-simulado.mjs
// sobre una copia temporal de los PDF reales del expediente PR-A21. No se conectan a Google Drive real.
import {test, beforeEach, afterEach} from 'node:test'
import assert from 'node:assert/strict'
import {mkdtempSync, cpSync, readFileSync, writeFileSync, rmSync, renameSync, mkdirSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {createSimulatedDrive} from '../scripts/google-drive-simulado.mjs'
import * as api from '../src/drive/googleApi.js'
import {downloadDriveFile} from '../src/drive/download.js'
import {observe, reconcile, apply, linkSelection, unlink, isLinked, linkedRefs, describeDocument, writtenRef, detectionNotice, finalNotice} from '../src/drive/googleSync.js'
import {writeBack} from '../src/drive/writeBack.js'
import {sha256, reevaluate} from '../src/expediente.js'
import {syncCases} from '../src/expedienteCases.js'
import {seedStudy} from '../src/study/study.js'

const fixtures = new URL('../src/test-fixtures/Providencia/01_Actuales/PR-A21_Patio_El_Avellanito/', import.meta.url).pathname
const R02 = readFileSync(fixtures + 'revisiones/02_Reemplazo_del_plano/PR-A21_ARQ-01_Corte_y_planta.pdf')
const MEM_FIXED = readFileSync(fixtures + 'revisiones/03_Memoria_corregida/PR-A21_MEM-01_Memoria.pdf')
const states = JSON.parse(readFileSync(new URL('./fixtures/expediente-pr-a21.json', import.meta.url)))
const ARQ = 'PR-A21_ARQ-01_Corte_y_planta.pdf', MEM = 'PR-A21_MEM-01_Memoria.pdf'
const TOKEN = 'simulado'

let dir, folder, drive, blobs, calls
beforeEach(t => {
  dir = mkdtempSync(join(tmpdir(), 'gz-gdrive-'))
  folder = join(dir, 'PR-A21')
  cpSync(fixtures, folder, {recursive: true, filter: src => !src.includes('revisiones')})
  drive = createSimulatedDrive(dir)
  t.mock.method(globalThis, 'fetch', (input, init) => drive.handle(input, init))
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
  download: meta => { calls.download++; return downloadDriveFile(meta, TOKEN) },
  store: async (_, file) => { const id = crypto.randomUUID(); blobs.set(id, file); return {id, name: file.name, size: file.size} },
  getFile: async (_, ref) => blobs.get(ref.id),
  hashOf: async ref => sha256(blobs.get(ref.id)),
  evaluate, at,
})
const newProject = () => ({id: 'pr-a21', name: 'Patio El Avellanito', model: 'edificio', projectFiles: [], documents: [],
  ficha: {campos: {altura_m: {valor: 16.5}}}, versions: seedStudy({id: 'pr-a21', name: 'Patio', ficha: {campos: {}}}, 1)})
const pickedFolder = () => ({id: drive.idOf('PR-A21'), name: 'PR-A21', mimeType: api.FOLDER})
async function link(project, picked = [pickedFolder()]) {
  const linked = await linkSelection(project, picked, {token: TOKEN, at: 1000})
  const result = await apply(linked.project, linked.changes, deps(1000))
  calls.download = 0
  return {...result, changes: linked.changes, empty: linked.empty}
}
// Un ciclo del monitor: una consulta a la Changes API para todos los proyectos.
let cursor
const start = async () => { cursor = await api.startPageToken(TOKEN) }
async function poll(project, at, {full = false} = {}) {
  let feed = null
  if (!full) { const r = await api.listChanges(cursor, TOKEN); feed = r.changes; cursor = r.cursor }
  const observation = await observe(project, {token: TOKEN, feed})
  const changes = reconcile(project, observation)
  const result = await apply({...project, googleDrive: {...project.googleDrive, folders: observation.folders}}, changes, deps(at))
  return {...result, changes}
}
const write = (name, content) => writeFileSync(join(folder, name), content)
const ref = (p, name) => p.projectFiles.find(f => f.name === name)
const casesOf = (items, p, at) => syncCases(items, p.expediente.actual, {project: p.id, version: p.versions.length, at})

test('Prueba PR-A21: reemplazar el plano en Drive cierra el caso de altura, abre el de la memoria y la corrección aprobada vuelve a Drive', async () => {
  // Estado inicial: se vincula la carpeta y se evalúa una vez.
  let {project} = await link(newProject())
  assert.equal(project.projectFiles.length, 8)
  assert.ok(project.projectFiles.every(f => f.source === 'drive' && f.driveId === f.drive.fileId && f.drive.headRevisionId && f.drive.version &&
    f.drive.modifiedTime && f.drive.mimeType === 'application/pdf' && f.drive.parents.length && f.drive.sha256 && f.drive.syncedAt === 1000 && f.drive.folderId))
  assert.equal(project.expediente.actual.estado, 'NO CUMPLE')
  assert.equal(calls.evaluate, 1)
  let cases = casesOf([], project, 1).items
  assert.deepEqual(cases.map(c => [c.id, c.closed, c.description.split('. ')[0]]), [[1, false, 'Incumplimiento de altura máxima']])
  const arqId = ref(project, ARQ).drive.fileId
  await start()

  // Sin cambios: no se descarga ni se evalúa nada.
  let result = await poll(project, 2000)
  assert.equal(result.changes.length, 0)
  assert.equal(calls.evaluate, 1)

  // ARQ-01 R02 reemplaza el archivo directamente en Drive (mismo fileId, revisión nueva).
  write(ARQ, R02)
  drive.resetRequests()
  calls.download = 0
  result = await poll(project, 3000)
  assert.deepEqual(result.changes.map(c => c.kind), ['modified'])
  assert.equal(calls.download, 1, 'solo se descarga el documento que cambió')
  assert.equal(calls.evaluate, 2)
  const before = project
  project = result.project
  assert.equal(ref(project, ARQ).drive.fileId, arqId)
  assert.notEqual(ref(project, ARQ).drive.headRevisionId, ref(before, ARQ).drive.headRevisionId)
  assert.equal(project.expediente.actual.estado, 'REQUIERE CORRECCIÓN')
  assert.equal(project.ficha.campos.altura_m.valor, 15.5)
  assert.equal(project.fileVersions.length, 1, 'la versión anterior del plano se conserva')
  assert.equal(project.fileVersions[0].drive.headRevisionId, ref(before, ARQ).drive.headRevisionId)
  assert.equal(project.versions.length, before.versions.length + 1)
  assert.match(project.versions.at(-1).label || project.versions.at(-1).reason || JSON.stringify(project.versions.at(-1)), /Google Drive · PR-A21_ARQ-01/)
  cases = casesOf(cases, project, 2).items
  assert.deepEqual(cases.map(c => [c.id, c.closed]), [[2, false], [1, true]])
  assert.match(result.report.resueltos.join(), /altura/i)
  assert.match(result.report.nuevos.join(), /Memoria/i)
  assert.match(detectionNotice(project, result.changes, 3000).finding, /nueva versión del plano ARQ-01 en Google Drive/)
  assert.match(finalNotice(project, result, 3000).finding, /ARQ-01 R01 → R02.*Agentes ejecutados: .*Resuelto: .*altura.*Nuevo problema: .*Memoria/s)

  // La persona aprueba la corrección: se sube a Drive (mismo fileId), se respalda la revisión anterior y se verifica.
  const s = project.expediente.actual.discrepancias.find(d => d.documento === MEM)
  const memRef = ref(project, MEM)
  const original = new File([blobs.get(memRef.id)], MEM, {type: 'application/pdf'})
  const corrected = new File([MEM_FIXED], MEM, {type: 'application/pdf'})
  const written = await writeBack({driveId: memRef.driveId, original, corrected, expectedSha: s.sha256, token: TOKEN})
  assert.equal(written.after.id, memRef.drive.fileId)
  assert.deepEqual(drive.kept(memRef.drive.fileId), [memRef.drive.headRevisionId], 'la revisión anterior quedó fijada en Drive')
  assert.deepEqual(readFileSync(join(folder, MEM)), MEM_FIXED, 'el PDF corregido quedó en Drive')
  const stored = await deps().store(project.id, corrected)
  const kept = writtenRef(stored, memRef, written, 4000)
  project = {...project, projectFiles: project.projectFiles.map(f => f.id === memRef.id ? kept : f),
    driveWrites: [{driveId: memRef.driveId, revision: written.revision, at: 4000}]}
  project = await reevaluate(project, {getFile: deps().getFile, evaluate, at: 4000})
  assert.equal(calls.evaluate, 3)
  assert.equal(project.expediente.actual.estado, 'VÁLIDO PARA LOS CONTROLES VERIFICADOS')
  cases = casesOf(cases, project, 3).items
  assert.deepEqual(cases.map(c => [c.id, c.closed]), [[2, true], [1, true]])
  assert.equal(project.expediente.actual.discrepancias.length, 0)
  assert.ok(project.expediente.actual.normativa.controles.every(c => c.estado === 'CUMPLE'))

  // La revisión escrita por el agente no dispara otra evaluación (sin bucles).
  result = await poll(project, 5000)
  assert.equal(calls.evaluate, 3)
  assert.ok(result.changes.every(c => c.kind !== 'modified'))
  project = result.project
  result = await poll(project, 6000, {full: true})
  assert.equal(result.changes.length, 0)
  assert.equal(calls.evaluate, 3)
})

test('Un archivo eliminado conserva su copia y sus casos; al volver a subirlo con otro fileId se reconoce como reemplazo', async () => {
  let {project} = await link(newProject())
  await start()
  const old = readFileSync(join(folder, ARQ))
  const oldId = ref(project, ARQ).drive.fileId
  rmSync(join(folder, ARQ))
  let result = await poll(project, 2000)
  assert.deepEqual(result.changes.map(c => c.kind), ['deleted'])
  assert.equal(calls.evaluate, 1, 'un archivo eliminado no se evalúa ni cierra casos')
  project = result.project
  assert.ok(ref(project, ARQ).drive.deletedAt)
  assert.ok(blobs.has(ref(project, ARQ).id), 'la última copia se conserva')

  // Se vuelve a subir con el mismo nombre (fileId nuevo) y el mismo contenido: se vincula sin evaluar.
  write(ARQ, old)
  result = await poll(project, 3000)
  assert.deepEqual(result.changes.map(c => c.kind), ['replaced'])
  assert.equal(calls.evaluate, 1)
  assert.equal(calls.download, 0, 'la huella de Drive coincide: no se descarga')
  project = result.project
  assert.notEqual(ref(project, ARQ).drive.fileId, oldId)
  assert.equal(ref(project, ARQ).drive.previousFileId, oldId)
  assert.equal(ref(project, ARQ).drive.deletedAt, undefined)

  // Ahora se borra y se sube R02 con el mismo nombre en un solo paso: reemplazo con contenido nuevo.
  rmSync(join(folder, ARQ))
  write(ARQ, R02)
  result = await poll(project, 4000)
  assert.deepEqual(result.changes.map(c => c.kind), ['replaced'])
  assert.equal(calls.evaluate, 2)
  assert.equal(result.project.expediente.actual.estado, 'REQUIERE CORRECCIÓN')
  assert.equal(result.project.projectFiles.length, 8, 'sin duplicados')
})

test('Renombrar, mover o reescribir el mismo contenido actualiza el vínculo sin ejecutar agentes', async () => {
  let {project} = await link(newProject())
  await start()
  renameSync(join(folder, 'PR-A21_EST-01_Estructura.pdf'), join(folder, 'PR-A21_EST-01_Estructura_v2.pdf'))
  let result = await poll(project, 2000)
  assert.deepEqual(result.changes.map(c => c.kind), ['renamed'])
  assert.equal(calls.evaluate, 1)
  project = result.project
  assert.ok(ref(project, 'PR-A21_EST-01_Estructura_v2.pdf'))
  assert.ok(project.documents.includes('PR-A21_EST-01_Estructura_v2.pdf'))

  // Reescribir el mismo contenido: revisión nueva en Drive, misma huella → sin descarga ni evaluación.
  write(MEM, readFileSync(join(folder, MEM)))
  await new Promise(r => setTimeout(r, 5))
  writeFileSync(join(folder, MEM), readFileSync(join(folder, MEM)))
  result = await poll(project, 3000)
  assert.ok(result.changes.every(c => c.kind === 'modified'))
  assert.equal(calls.download, 0)
  assert.equal(calls.evaluate, 1)
  assert.ok(result.events.every(e => e.kind === 'unchanged'))
})

test('Varios cambios simultáneos se evalúan una sola vez; un PDF nuevo en una subcarpeta vinculada se agrega', async () => {
  let {project} = await link(newProject())
  await start()
  mkdirSync(join(folder, 'Anexos'))
  write(ARQ, R02)
  write(MEM, MEM_FIXED)
  let result = await poll(project, 2000)
  assert.deepEqual(result.changes.map(c => c.kind).sort(), ['modified', 'modified'])
  assert.equal(calls.evaluate, 2, 'un lote, una evaluación')
  assert.equal(result.project.expediente.actual.estado, 'VÁLIDO PARA LOS CONTROLES VERIFICADOS')
  project = result.project
  assert.ok(project.googleDrive.folders[0].subfolders.includes(drive.idOf('PR-A21/Anexos')), 'la subcarpeta nueva queda vigilada')

  // Un PDF nuevo dentro de la subcarpeta. El orquestador grabado no conoce esa combinación: se agrega igual y la evaluación falla sin perder nada.
  writeFileSync(join(folder, 'Anexos', 'notas.txt'), 'no evaluable')
  result = await poll(project, 3000)
  assert.equal(result.changes.length, 0, 'los archivos que GroundZero no lee no se agregan')
  writeFileSync(join(folder, 'Anexos', 'PR-A21_ANX-01_Anexo.pdf'), readFileSync(join(folder, 'PR-A21_EETT-01_Especificaciones.pdf')))
  const {changes: feed} = await api.listChanges(cursor, TOKEN)
  const added = reconcile(project, await observe(project, {token: TOKEN, feed}))
  assert.deepEqual(added.map(c => [c.kind, c.meta.name, c.folderId]), [['added', 'PR-A21_ANX-01_Anexo.pdf', drive.idOf('PR-A21')]])
})

test('Proyecto existente sin vínculo: elegir de nuevo sus archivos los asocia sin duplicarlos ni volver a evaluar', async () => {
  // Proyecto creado con carga manual (sin driveId).
  let {project} = await link(newProject())
  project = unlink(project, 1500)
  assert.equal(isLinked(project), false)
  assert.ok(project.projectFiles.every(f => !f.drive && !f.driveId && f.driveUnlinked))
  // La persona elige de nuevo los archivos sueltos en el selector.
  const picked = project.projectFiles.map(f => ({id: f.driveUnlinked.fileId, name: f.name, mimeType: 'application/pdf'}))
  const linked = await linkSelection(project, picked, {token: TOKEN, at: 2000})
  assert.ok(linked.changes.every(c => c.kind === 'relink'))
  const result = await apply(linked.project, linked.changes, deps(2000))
  assert.equal(calls.evaluate, 1, 'contenido idéntico: se asocia sin evaluar')
  assert.equal(calls.download, 0)
  assert.equal(result.project.projectFiles.length, 8)
  assert.equal(linkedRefs(result.project).length, 8)
  assert.equal(result.project.versions.length, project.versions.length, 'sin versiones nuevas')
})

test('Errores de Drive: 401 pide reconectar, 429 y 403 por cuota se reintentan, un token de página inválido falla', async t => {
  await assert.rejects(api.fileMeta('x', 'otro-token'), e => e.expired)
  t.mock.method(globalThis, 'fetch', async () => new Response(JSON.stringify({error: {errors: [{reason: 'userRateLimitExceeded'}]}}), {status: 403}))
  await assert.rejects(api.listChanges('1', TOKEN), e => e.throttled && !e.forbidden)
  t.mock.method(globalThis, 'fetch', async () => new Response('', {status: 429, headers: {'Retry-After': '7'}}))
  await assert.rejects(api.startPageToken(TOKEN), e => e.throttled && e.retryAfter === 7)
  t.mock.method(globalThis, 'fetch', async () => new Response(JSON.stringify({error: {errors: [{reason: 'insufficientFilePermissions'}]}}), {status: 403}))
  await assert.rejects(api.walkFolder('c', TOKEN), e => e.forbidden && !e.throttled)
})

test('Si una descarga falla, el proyecto queda igual y los casos no se tocan', async t => {
  let {project} = await link(newProject())
  await start()
  write(ARQ, R02)
  const {changes: feed, cursor: c} = await api.listChanges(cursor, TOKEN)
  const observation = await observe(project, {token: TOKEN, feed})
  const changes = reconcile(project, observation)
  const failing = {...deps(2000), download: async () => { throw new TypeError('Failed to fetch') }}
  await assert.rejects(apply(project, changes, failing), TypeError)
  assert.equal(project.expediente.actual.estado, 'NO CUMPLE')
  assert.equal(calls.evaluate, 1)
  // El siguiente intento completo (sin depender del registro de cambios) lo recupera.
  const full = await observe(project, {token: TOKEN})
  const retry = await apply(project, reconcile(project, full), deps(3000))
  assert.equal(retry.project.expediente.actual.estado, 'REQUIERE CORRECCIÓN')
})

test('describeDocument nombra el tipo de documento por su código', () => {
  assert.equal(describeDocument(ARQ), 'plano ARQ-01')
  assert.equal(describeDocument(MEM), 'memoria MEM-01')
})

test('Una carpeta elegida al crear el proyecto queda vigilada aunque el proyecto no tenga registro de carpetas', async () => {
  let {project} = await link(newProject())
  const {googleDrive, ...imported} = project
  assert.equal(imported.googleDrive, undefined)
  await start()
  mkdirSync(join(folder, 'Nuevos'))
  writeFileSync(join(folder, 'Nuevos', 'PR-A21_ANX-02.pdf'), readFileSync(join(folder, MEM)))
  const changes = reconcile(imported, await observe(imported, {token: TOKEN}))
  assert.deepEqual(changes.map(c => [c.kind, c.meta.name]), [['added', 'PR-A21_ANX-02.pdf']])
})
