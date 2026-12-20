// Sincronización de OneDrive con el expediente. Tres pasos puros o con dependencias inyectadas:
// observe (qué dice OneDrive, sin descargar), reconcile (qué cambió, por Item ID) y apply (descarga, huella,
// historial, una sola evaluación por lote y versión nueva del proyecto). El nombre solo sirve para reconocer un
// archivo eliminado y vuelto a subir en la misma carpeta, o para vincular por primera vez archivos ya cargados.
import {sha256, replaceFiles, reevaluate, fingerprint} from '../expediente.js'
import {findings} from '../expedienteCases.js'
import {version} from '../study/study.js'
import * as defaultGraph from './oneDriveGraph.js'

const env = import.meta.env || {}
export const POLL_SECONDS = Math.max(5, Number(env.VITE_ONEDRIVE_POLL_SECONDS) || 10)
export const MAX_DOWNLOAD_BYTES = 50 * 1024 * 1024

export const linkedRefs = p => (p.projectFiles || []).filter(f => f.oneDrive?.itemId)
export const linkedFolders = p => p.oneDrive?.folders || []
export const isLinked = p => linkedRefs(p).length > 0 || linkedFolders(p).length > 0

const KIND = {ARQ: 'plano', MEM: 'memoria', EETT: 'especificación técnica', PRE: 'presupuesto', EST: 'documento de estructura',
  SAN: 'documento sanitario', ELE: 'documento eléctrico', PROG: 'cronograma', CRO: 'cronograma'}
export function describeDocument(name) {
  const code = String(name).match(/[A-Z]{2,5}-\d{2,3}/)?.[0]
  return code ? (KIND[code.split('-')[0]] || 'documento') + ' ' + code : 'documento ' + name
}

// 1. Estado remoto. Las carpetas usan Delta Query; los archivos sueltos, metadatos en lote ($batch).
export async function observe(project, {token, signal, cursors = {}, graph = defaultGraph}) {
  const items = new Map(), deleted = new Set(), fromFolder = new Map(), next = {}, complete = new Set()
  const folders = linkedFolders(project)
  for (const folder of folders) {
    let result
    try {
      result = await graph.folderDelta({...folder, deltaLink: cursors[folder.folderId] ?? folder.deltaLink}, token, signal)
    } catch (error) {
      // Algunas cuentas no admiten delta bajo una carpeta: se recorre la carpeta (más costoso, mismo resultado).
      if (error.status !== 400 && error.status !== 501) throw error
      result = {items: await walk(graph, folder, token, signal), deltaLink: null, resync: true}
    }
    next[folder.folderId] = result.deltaLink
    if (result.resync) complete.add(folder.folderId)
    for (const item of result.items) {
      if (item.id === folder.folderId) continue
      if (item.deleted) deleted.add(item.id)
      else if (item.file) { items.set(item.id, item); fromFolder.set(item.id, folder.folderId) }
    }
  }
  // Una lectura completa de la carpeta que no trae un archivo vinculado a ella significa que ya no está.
  for (const ref of linkedRefs(project)) {
    const l = ref.oneDrive
    if (complete.has(l.folderLink) && !items.has(l.itemId)) deleted.add(l.itemId)
  }
  const covered = new Set(folders.map(f => f.folderId))
  const loose = linkedRefs(project).map(f => f.oneDrive).filter(l => !covered.has(l.folderLink))
  if (loose.length) {
    for (const [id, item] of await graph.itemsMetadata(loose, token, signal)) {
      if (item.deleted) deleted.add(id)
      else items.set(id, item)
    }
  }
  // Un archivo suelto eliminado puede haberse vuelto a subir con el mismo nombre (otro Item ID) en su carpeta.
  const parents = new Map()
  for (const l of loose) if ((deleted.has(l.itemId) || l.deletedAt) && l.parentId) parents.set(l.parentId, l.driveId)
  for (const [parentId, driveId] of parents) {
    const siblings = await graph.childrenOf(driveId, parentId, token, signal).catch(error => { if (error.notFound) return []; throw error })
    for (const item of siblings) if (item.file && !items.has(item.id)) items.set(item.id, {...item, candidate: true})
  }
  return {items, deleted, fromFolder, cursors: next}
}

async function walk(graph, folder, token, signal, depth = 0) {
  if (depth > 8) return []
  const out = []
  for (const item of await graph.childrenOf(folder.driveId, folder.folderId, token, signal)) {
    if (item.folder) out.push(...await walk(graph, {driveId: folder.driveId, folderId: item.id}, token, signal, depth + 1))
    else out.push(item)
  }
  return out
}

const contentChanged = (l, item) => item.cTag && l.cTag ? item.cTag !== l.cTag :
  item.eTag !== l.eTag || item.lastModifiedDateTime !== l.modified || item.size !== l.size

// 2. Cambios: modificado, renombrado (o movido), nuevo, eliminado, o reemplazado por otro Item ID con el mismo nombre.
export function reconcile(project, observation) {
  const refs = linkedRefs(project)
  const byId = new Map(refs.map(r => [r.oneDrive.itemId, r]))
  const changes = [], used = new Set()
  for (const [id, item] of observation.items) {
    const ref = byId.get(id)
    if (ref) {
      const l = ref.oneDrive
      const renamed = item.name !== l.name || Boolean(item.parentReference?.id && l.parentId && item.parentReference.id !== l.parentId)
      if (l.deletedAt || contentChanged(l, item)) changes.push({kind: 'modified', renamed, ref, item})
      else if (renamed) changes.push({kind: 'renamed', ref, item})
      continue
    }
    const gone = r => (r.oneDrive.deletedAt || observation.deleted.has(r.oneDrive.itemId)) && !observation.items.has(r.oneDrive.itemId)
    const predecessor = refs.find(r => !used.has(r.id) && gone(r) && r.oneDrive.name === item.name &&
      (!r.oneDrive.parentId || r.oneDrive.parentId === item.parentReference?.id))
    if (predecessor) { used.add(predecessor.id); changes.push({kind: 'replaced', ref: predecessor, item}); continue }
    if (!item.candidate && observation.fromFolder.has(id)) changes.push({kind: 'added', item, folderLink: observation.fromFolder.get(id)})
  }
  for (const id of observation.deleted) {
    const ref = byId.get(id)
    if (ref && !used.has(ref.id) && !ref.oneDrive.deletedAt && !observation.items.has(id)) changes.push({kind: 'deleted', ref})
  }
  return changes
}

const needsDownload = c => ['modified', 'replaced', 'added', 'relink'].includes(c.kind)

// Resumen para la notificación final: qué cambió, qué agentes corrieron y qué hallazgos se resolvieron o aparecieron.
export function outcome(before, after, events) {
  const old = new Map(findings(before).map(f => [f.key, f])), now = new Map(findings(after).map(f => [f.key, f]))
  return {
    events,
    agentes: (after?.agentes || []).filter(a => a.ejecutado).map(a => a.agente),
    resueltos: [...old.values()].filter(f => !now.has(f.key)).map(f => f.title),
    nuevos: [...now.values()].filter(f => !old.has(f.key)).map(f => f.title),
    campos: (after?.cambios?.documentos || []).filter(d => d.estado !== 'sin_cambios'),
    estado: after?.estado,
  }
}

// Datos vigentes de la ficha que vienen de los documentos (con su fuente) y cifras declaradas del estudio.
function refreshFicha(project, evaluation) {
  const changed = new Set(evaluation?.cambios?.campos || [])
  if (!project.ficha?.campos || !changed.size) return {}
  const campos = {...project.ficha.campos}
  for (const key of changed) {
    const value = evaluation.vigentes?.[key]
    if (value?.valor != null) campos[key] = {valor: value.valor, fuente: {...value.fuente, origen: 'OneDrive'}}
  }
  return {ficha: {...project.ficha, campos}}
}
const declared = (data, evaluation) => {
  const v = key => evaluation?.vigentes?.[key]?.valor
  if (data.declaredHeight === undefined) return {}
  return {declaredHeight: v('altura_m') ?? data.declaredHeight, declaredLevels: v('pisos') ?? data.declaredLevels, baseArea: v('superficie_total_m2') ?? data.baseArea}
}

/**
 * 3. Aplica los cambios: descarga, compara SHA-256 (contenido idéntico = solo metadatos, sin evaluar), conserva la
 * versión anterior, evalúa una sola vez si cambió algún contenido y registra una versión del proyecto.
 * deps: {download(item), store(projectId, file), hashOf(ref), getFile, evaluate, at}
 */
export async function apply(project, changes, deps) {
  const at = deps.at ?? Date.now()
  const known = Object.fromEntries((project.expediente?.actual?.documentos || []).map(d => [d.archivo, d.sha256]))
  const meta = new Map(), uploaded = [], events = [], skipped = []
  for (const change of changes) {
    const {ref, item} = change
    const previous = ref?.oneDrive
    if (change.kind === 'deleted') {
      meta.set(ref.id, {...ref, oneDrive: {...previous, deletedAt: at}})
      events.push({kind: 'deleted', name: ref.name})
      continue
    }
    const link = {...(deps.linkFor || defaultGraph.linkFor)(item), folderLink: previous?.folderLink ?? change.folderLink ?? null, syncedAt: at}
    if (change.kind === 'renamed') {
      meta.set(ref.id, {...ref, name: item.name, oneDrive: {...link, sha256: previous.sha256}})
      events.push({kind: 'renamed', name: item.name, from: ref.name})
      continue
    }
    if (!needsDownload(change)) continue
    if (item.size > MAX_DOWNLOAD_BYTES) { skipped.push(item.name); continue }
    const file = await deps.download(item)
    const sha = await sha256(file)
    const before = ref ? previous?.sha256 ?? known[ref.name] ?? await deps.hashOf(ref).catch(() => null) : null
    // Tras una corrección aprobada en GroundZero, subir esa misma corrección a OneDrive no es una versión nueva.
    const local = previous?.correccionLocal ? await deps.hashOf(ref).catch(() => null) : null
    if (ref && (sha === before || sha === local)) {
      // Mismo contenido (otra etiqueta, renombre o reemplazo idéntico): se actualiza el vínculo sin evaluar.
      const keep = sha === before && previous?.correccionLocal ? {correccionLocal: previous.correccionLocal} : {}
      meta.set(ref.id, {...ref, name: file.name, oneDrive: {...link, sha256: sha, ...keep, ...(change.kind === 'replaced' ? {previousItemId: previous.itemId} : {})}})
      events.push({kind: 'unchanged', name: file.name, from: ref.name !== file.name ? ref.name : undefined})
      continue
    }
    const stored = await deps.store(project.id, file)
    uploaded.push({...stored, source: 'onedrive', replacesId: ref?.id,
      oneDrive: {...link, sha256: sha, ...(change.kind === 'replaced' ? {previousItemId: previous.itemId} : {})}})
    events.push({kind: change.kind === 'relink' ? 'modified' : change.kind, name: file.name, from: ref && ref.name !== file.name ? ref.name : undefined})
  }
  if (!meta.size && !uploaded.length) return {project, changed: false, evaluated: false, events, skipped}

  const renamedFrom = new Map([...meta.values()].map(r => [project.projectFiles.find(f => f.id === r.id).name, r.name]))
  const base = {...project, projectFiles: project.projectFiles.map(f => meta.get(f.id) || f)}
  const swap = replaceFiles(base, uploaded, 'Nueva versión en OneDrive', at)
  const names = [...(project.documents || project.projectFiles.map(f => f.name)).map(n => renamedFrom.get(n) ?? n)]
  for (const u of uploaded) {
    const old = u.replacesId && project.projectFiles.find(f => f.id === u.replacesId)?.name
    const i = old ? names.indexOf(renamedFrom.get(old) ?? old) : -1
    if (i >= 0) names[i] = u.name
    else if (!names.includes(u.name)) names.push(u.name)
  }
  let next = {...base, ...swap, documents: [...new Set(names)]}
  if (!uploaded.length) return {project: next, changed: true, evaluated: false, events, skipped}

  // Un lote, una evaluación: el orquestador recibe todos los documentos vigentes y solo repite los agentes afectados.
  const before = project.expediente?.actual
  next = await reevaluate(next, {getFile: deps.getFile, evaluate: deps.evaluate, at})
  const after = next.expediente?.actual
  next = {...next, ...refreshFicha(next, after)}
  let v = null
  const prior = next.versions?.at(-1)
  if (prior) {
    const data = {...prior.data, docs: next.documents, fingerprint: fingerprint(after), ...declared(prior.data, after)}
    v = {...version(prior, data, 'OneDrive · ' + events.filter(e => e.kind !== 'deleted').map(e => e.name).join(', '), at), oneDrive: true}
    next = {...next, versions: [...next.versions, v]}
  }
  return {project: next, changed: true, evaluated: true, version: v, events, skipped, report: outcome(before, after, events)}
}

// Vincular una carpeta: enumera su contenido, asocia los archivos ya cargados (por Item ID o, por única vez y a
// pedido de la persona, por nombre) y agrega los nuevos. Los proyectos existentes no pierden su historial.
export async function linkFolder(project, folder, {token, signal, graph = defaultGraph, at = Date.now()}) {
  const record = {provider: 'onedrive', driveId: folder.driveId, folderId: folder.folderId || folder.itemId, name: folder.name, path: folder.path, linkedAt: at}
  const {items, deltaLink} = await graph.folderDelta({...record, deltaLink: null}, token, signal)
  const files = items.filter(i => i.file && !i.deleted)
  const refs = project.projectFiles || []
  const changes = []
  const taken = new Set()
  for (const item of files) {
    const ref = refs.find(r => r.oneDrive?.itemId === item.id) || refs.find(r => !r.oneDrive && !taken.has(r.id) && r.name === item.name)
    if (ref) { taken.add(ref.id); changes.push({kind: 'relink', ref, item, folderLink: record.folderId}) }
    else changes.push({kind: 'added', item, folderLink: record.folderId})
  }
  const folders = [...linkedFolders(project).filter(f => f.folderId !== record.folderId), {...record, deltaLink}]
  return {project: {...project, oneDrive: {...project.oneDrive, folders}}, changes}
}

// Desvincular: deja de monitorear y conserva las copias locales, su historial y las evaluaciones.
export function unlink(project, at = Date.now()) {
  const projectFiles = (project.projectFiles || []).map(f => f.oneDrive ? {...f, oneDrive: undefined, oneDriveUnlinked: {itemId: f.oneDrive.itemId, at}} : f)
  return {...project, projectFiles, oneDrive: {folders: [], unlinkedAt: at}}
}
