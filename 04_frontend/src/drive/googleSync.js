// Sincronización de los documentos del expediente con Google Drive. Tres pasos con dependencias inyectadas:
// observe (qué dice Drive, solo metadatos), reconcile (qué cambió, por fileId) y apply (descarga solo lo que cambió,
// compara SHA-256, conserva la versión anterior, una evaluación por lote y una versión nueva del proyecto).
// El nombre solo sirve para reconocer un archivo eliminado y vuelto a subir en la misma carpeta, o para asociar por
// primera vez, a pedido de la persona, un archivo ya cargado.
import {sha256, replaceFiles, reevaluate, fingerprint, readable} from '../expediente.js'
import {findings} from '../expedienteCases.js'
import {version} from '../study/study.js'
import * as defaultApi from './googleApi.js'
import {ownRevision} from './writeBack.js'

const env = import.meta.env || {}
export const DOC_POLL_SECONDS = Math.max(3, Number(env.VITE_GOOGLE_DRIVE_POLL_SECONDS) || 5)
export const MAX_DOWNLOAD_BYTES = 50 * 1024 * 1024

// El Excel del presupuesto tiene su propia sincronización (sync.js): no se monitorea dos veces.
const budgetRef = (p, ref) => ref.id === p.driveBudget?.file
export const linkOf = ref => ref.drive?.fileId ? ref.drive : ref.driveId ? {fileId: ref.driveId, legacy: true} : null
export const linkedRefs = p => (p.projectFiles || []).filter(f => linkOf(f) && !budgetRef(p, f))
// Las carpetas elegidas al importar (sin registro aún) se deducen de los archivos que trajeron.
export const linkedFolders = p => p.googleDrive ? p.googleDrive.folders || [] :
  [...new Map((p.projectFiles || []).filter(f => f.drive?.folderId).map(f => [f.drive.folderId, {folderId: f.drive.folderId, name: f.drive.folderName || 'Carpeta', subfolders: []}])).values()]
export const isLinked = p => linkedRefs(p).length > 0 || linkedFolders(p).length > 0
const folderIds = p => new Set(linkedFolders(p).flatMap(f => [f.folderId, ...(f.subfolders || [])]))
const folderOf = (p, parents = []) => linkedFolders(p).find(f => [f.folderId, ...(f.subfolders || [])].some(id => parents.includes(id)))

const KIND = {ARQ: 'plano', MEM: 'memoria', EETT: 'especificación técnica', PRE: 'presupuesto', EST: 'documento de estructura',
  SAN: 'documento sanitario', ELE: 'documento eléctrico', PROG: 'cronograma', CRO: 'cronograma'}
export function describeDocument(name) {
  const code = String(name).match(/[A-Z]{2,5}-\d{2,3}/)?.[0]
  return code ? (KIND[code.split('-')[0]] || 'documento') + ' ' + code : 'documento ' + name
}

/**
 * 1. Estado remoto, sin descargar contenidos.
 * - Completo (al conectar, «Sincronizar ahora», «Volver a evaluar» y cada cierto tiempo): recorre las carpetas
 *   vinculadas y pide los metadatos de cada archivo suelto.
 * - Incremental: usa los cambios que entregó la Changes API en este ciclo (una consulta para toda la cartera).
 */
export async function observe(project, {token, signal, feed = null, api = defaultApi}) {
  const items = new Map(), deleted = new Set(), fromFolder = new Map()
  let folders = linkedFolders(project)
  const linked = new Map(linkedRefs(project).map(r => [linkOf(r).fileId, r]))
  if (!feed) {
    const seen = new Set()
    folders = []
    for (const folder of linkedFolders(project)) {
      const tree = await api.walkFolder(folder.folderId, token, signal)
      folders.push({...folder, subfolders: tree.folders.filter(id => id !== folder.folderId)})
      for (const file of tree.files) { items.set(file.id, file); fromFolder.set(file.id, folder.folderId); seen.add(file.id) }
    }
    for (const [id, ref] of linked) {
      if (seen.has(id) || ref.drive?.autoRead) continue
      const meta = await api.fileMeta(id, token, signal)
      if (meta.missing || meta.trashed) {
        deleted.add(id)
        // Un archivo suelto eliminado puede haberse vuelto a subir con el mismo nombre en su carpeta.
        const parent = (meta.parents || ref.drive?.parents || [])[0]
        if (parent && !ref.drive?.folderId) {
          const siblings = await api.listChildren(parent, token, signal).catch(() => [])
          for (const s of siblings) if (s.name === ref.name && !linked.has(s.id)) items.set(s.id, {...s, candidate: true})
        }
      } else items.set(id, meta)
    }
    return {items, deleted, fromFolder, folders, full: true}
  }
  // Incremental: primero las carpetas nuevas (para reconocer sus archivos en el mismo ciclo).
  const known = folderIds(project)
  folders = folders.map(f => ({...f, subfolders: [...(f.subfolders || [])]}))
  for (const c of feed) {
    const f = c.file
    if (c.removed || !f || f.trashed || f.mimeType !== defaultApi.FOLDER) continue
    const owner = folders.find(x => [x.folderId, ...x.subfolders].some(id => f.parents?.includes(id)))
    if (owner && !known.has(f.id)) { owner.subfolders.push(f.id); known.add(f.id) }
  }
  for (const c of feed) {
    const f = c.file
    if (f?.mimeType === defaultApi.FOLDER) continue
    if (linked.get(c.fileId)?.drive?.autoRead) continue
    if (linked.has(c.fileId)) {
      if (c.removed || !f || f.trashed) { deleted.add(c.fileId); items.delete(c.fileId) }
      else { items.set(c.fileId, f); deleted.delete(c.fileId) }
      continue
    }
    if (c.removed || !f || f.trashed) { items.delete(c.fileId); continue }
    const owner = folders.find(x => [x.folderId, ...x.subfolders].some(id => f.parents?.includes(id)))
    if (owner) { items.set(f.id, f); fromFolder.set(f.id, owner.folderId) }
    // Fuera de las carpetas vinculadas: puede ser el reemplazo de un archivo suelto con el mismo nombre.
    else if (linkedRefs(project).some(r => r.name === f.name && (r.drive?.parents || []).some(id => f.parents?.includes(id)))) items.set(f.id, {...f, candidate: true})
  }
  return {items, deleted, fromFolder, folders, full: false}
}

const parentsOf = l => [...(l.parents || [])].sort().join()
const contentChanged = (l, meta) => l.legacy || l.deletedAt || meta.headRevisionId !== l.headRevisionId ||
  Boolean(meta.sha256Checksum && l.driveSha256 && meta.sha256Checksum !== l.driveSha256)

// 2. Cambios: modificado, renombrado (o movido), nuevo, eliminado o reemplazado por otro fileId con el mismo nombre.
export function reconcile(project, observation) {
  const refs = linkedRefs(project)
  const byId = new Map(refs.map(r => [linkOf(r).fileId, r]))
  const changes = [], used = new Set()
  for (const [id, meta] of observation.items) {
    const ref = byId.get(id)
    if (ref) {
      const l = linkOf(ref)
      const renamed = !l.legacy && (meta.name !== (l.name ?? ref.name) || parentsOf(l) !== parentsOf(meta))
      if (!contentChanged(l, meta)) { if (renamed) changes.push({kind: 'renamed', ref, meta}); continue }
      // Revisión escrita por el propio agente tras una aprobación: ya está reflejada, no se vuelve a evaluar.
      if (ownRevision(project, id, meta.headRevisionId)) { changes.push({kind: 'own', ref, meta}); continue }
      changes.push({kind: 'modified', renamed, ref, meta})
      continue
    }
    const gone = r => (r.drive?.deletedAt || observation.deleted.has(linkOf(r).fileId)) && !observation.items.has(linkOf(r).fileId)
    const predecessor = refs.find(r => !used.has(r.id) && gone(r) && (r.drive?.name ?? r.name) === meta.name &&
      (!r.drive?.parents?.length || r.drive.parents.some(p => meta.parents?.includes(p))))
    if (predecessor) { used.add(predecessor.id); changes.push({kind: 'replaced', ref: predecessor, meta}); continue }
    if (!meta.candidate && observation.fromFolder.has(id) && readable(meta.name))
      changes.push({kind: 'added', meta, folderId: observation.fromFolder.get(id)})
  }
  for (const id of observation.deleted) {
    const ref = byId.get(id)
    if (ref && !used.has(ref.id) && !ref.drive?.deletedAt && !observation.items.has(id)) changes.push({kind: 'deleted', ref})
  }
  for (const change of changes) {
    if (observation.autoIds?.has(change.meta?.id)) change.autoLocation = observation.autoLocation
  }
  return changes
}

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
    if (value?.valor != null) campos[key] = {valor: value.valor, fuente: {...value.fuente, origen: 'Google Drive'}}
  }
  return {ficha: {...project.ficha, campos}}
}
const declared = (data, evaluation) => {
  const v = key => evaluation?.vigentes?.[key]?.valor
  if (data.declaredHeight === undefined) return {}
  return {declaredHeight: v('altura_m') ?? data.declaredHeight, declaredLevels: v('pisos') ?? data.declaredLevels, baseArea: v('superficie_total_m2') ?? data.baseArea}
}

/**
 * 3. Aplica los cambios. Contenido idéntico (misma huella SHA-256, según Drive o tras descargar) = solo metadatos,
 * sin agentes. Si cambió algún contenido: conserva la versión anterior, evalúa una sola vez el lote completo y
 * registra una versión del proyecto.
 * deps: {download(meta), store(projectId, file), hashOf(ref), getFile, evaluate, at}
 */
export async function apply(project, changes, deps) {
  const at = deps.at ?? Date.now()
  const known = Object.fromEntries((project.expediente?.actual?.documentos || []).map(d => [d.archivo, d.sha256]))
  const meta = new Map(), uploaded = [], events = [], skipped = []
  const linkOfMeta = (m, previous, change) => defaultApi.linkFor(m, {folderId: previous?.folderId ?? change.folderId ?? null, syncedAt: at,
    ...(change.autoLocation ? {autoRead: true, autoLocation: change.autoLocation} : {})})
  for (const change of changes) {
    const {ref, meta: m} = change
    const previous = ref?.drive
    if (change.kind === 'deleted') {
      meta.set(ref.id, {...ref, drive: {...(previous || linkOf(ref)), deletedAt: at}})
      events.push({kind: 'deleted', name: ref.name})
      continue
    }
    const link = linkOfMeta(m, previous, change)
    if (change.kind === 'renamed' || change.kind === 'own') {
      meta.set(ref.id, {...ref, name: change.kind === 'renamed' ? m.name : ref.name, driveId: m.id, drive: {...link, sha256: previous?.sha256 ?? m.sha256Checksum ?? null}})
      events.push({kind: change.kind, name: m.name, from: ref.name})
      continue
    }
    if (Number(m.size) > MAX_DOWNLOAD_BYTES) { skipped.push(m.name); continue }
    const before = ref ? previous?.sha256 ?? known[ref.name] ?? await deps.hashOf(ref).catch(() => null) : null
    const replacedFrom = change.kind === 'replaced' ? {previousFileId: linkOf(ref).fileId} : {}
    // Drive informa la huella SHA-256 del contenido: si coincide, no hace falta descargar.
    if (ref && before && m.sha256Checksum === before) {
      meta.set(ref.id, {...ref, name: m.name, driveId: m.id, drive: {...link, sha256: before, ...replacedFrom}})
      events.push({kind: 'unchanged', name: m.name, from: ref.name !== m.name ? ref.name : undefined})
      continue
    }
    const file = await deps.download(m)
    const sha = await sha256(file)
    if (m.sha256Checksum && m.sha256Checksum !== sha) throw new Error(m.name + ' cambió durante la descarga. Se volverá a intentar.')
    if (ref && sha === before) {
      meta.set(ref.id, {...ref, name: file.name, driveId: m.id, drive: {...link, sha256: sha, ...replacedFrom}})
      events.push({kind: 'unchanged', name: file.name, from: ref.name !== file.name ? ref.name : undefined})
      continue
    }
    const stored = await deps.store(project.id, file)
    uploaded.push({...stored, source: 'drive', driveId: m.id, replacesId: ref?.id, drive: {...link, sha256: sha, ...replacedFrom}})
    events.push({kind: change.kind === 'relink' ? 'modified' : change.kind, name: file.name, from: ref && ref.name !== file.name ? ref.name : undefined})
  }
  if (!meta.size && !uploaded.length) return {project, changed: false, evaluated: false, events, skipped}

  const renamedFrom = new Map([...meta.values()].map(r => [project.projectFiles.find(f => f.id === r.id).name, r.name]))
  const base = {...project, projectFiles: project.projectFiles.map(f => meta.get(f.id) || f)}
  const swap = replaceFiles(base, uploaded, 'Nueva versión en Google Drive', at)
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
  next = await reevaluate(next, {getFile: deps.getFile, evaluate: deps.evaluate, at,
    motivo: {tipo: 'drive', at, archivos: uploaded.map(u => u.name)}})
  const after = next.expediente?.actual
  next = {...next, ...refreshFicha(next, after)}
  let v = null
  const prior = next.versions?.at(-1)
  if (prior) {
    const data = {...prior.data, docs: next.documents, fingerprint: fingerprint(after), ...declared(prior.data, after)}
    v = {...version(prior, data, 'Google Drive · ' + events.filter(e => !['deleted', 'renamed', 'own', 'unchanged'].includes(e.kind)).map(e => e.name).join(', '), at), googleDrive: true}
    next = {...next, versions: [...next.versions, v]}
  }
  return {project: next, changed: true, evaluated: true, version: v, events, skipped, report: outcome(before, after, events)}
}

/**
 * Vincular lo elegido en el selector (archivos o carpetas con sus subcarpetas). Los archivos ya cargados se asocian
 * por fileId o, a pedido de la persona, por nombre o por huella; los proyectos existentes conservan su historial.
 * Devuelve también cuántos archivos de una carpeta no pudo leer GroundZero con el permiso drive.file.
 */
export async function linkSelection(project, picked, {token, signal, api = defaultApi, at = Date.now()}) {
  const refs = project.projectFiles || []
  const known = Object.fromEntries((project.expediente?.actual?.documentos || []).map(d => [d.sha256, d.archivo]))
  const files = [], folders = [...linkedFolders(project)], empty = []
  for (const item of picked) {
    if (item.mimeType === defaultApi.FOLDER) {
      const tree = await api.walkFolder(item.id, token, signal)
      const record = {folderId: item.id, name: item.name, subfolders: tree.folders.filter(id => id !== item.id), linkedAt: at}
      const i = folders.findIndex(f => f.folderId === item.id)
      if (i >= 0) folders[i] = {...folders[i], ...record}
      else folders.push(record)
      const readableFiles = tree.files.filter(f => readable(f.name))
      if (!readableFiles.length) empty.push(item.name)
      files.push(...readableFiles.map(f => ({meta: f, folderId: item.id})))
    } else {
      const meta = await api.fileMeta(item.id, token, signal)
      if (!meta.missing && !meta.trashed) files.push({meta, folderId: null})
    }
  }
  const changes = [], taken = new Set()
  for (const {meta, folderId} of files) {
    if (changes.some(c => c.meta.id === meta.id)) continue
    const free = r => !taken.has(r.id) && !budgetRef(project, r)
    const ref = refs.find(r => linkOf(r)?.fileId === meta.id && free(r)) ||
      refs.find(r => free(r) && !r.drive && r.name === meta.name) ||
      (meta.sha256Checksum && known[meta.sha256Checksum] ? refs.find(r => free(r) && !r.drive && r.name === known[meta.sha256Checksum]) : null)
    if (ref) { taken.add(ref.id); changes.push({kind: 'relink', ref, meta, folderId}) }
    else if (readable(meta.name)) changes.push({kind: 'added', meta, folderId})
  }
  return {project: {...project, googleDrive: {...project.googleDrive, folders, unlinkedAt: undefined}}, changes, empty}
}

// Desvincular: deja de monitorear y conserva las copias locales, su historial y las evaluaciones.
// El Excel del presupuesto mantiene su propio vínculo (se desvincula en su panel).
export function unlink(project, at = Date.now()) {
  const projectFiles = (project.projectFiles || []).map(f => {
    if (!linkOf(f) || budgetRef(project, f)) return f
    const {drive, driveId, ...rest} = f
    return {...rest, driveUnlinked: {fileId: drive?.fileId ?? driveId, at}}
  })
  return {...project, projectFiles, googleDrive: {folders: [], unlinkedAt: at}}
}

// Notificación final: qué cambió, qué agentes corrieron, qué se resolvió y qué problema nuevo apareció.
export function finalNotice(project, result, at) {
  const r = result.report
  const changed = r.campos.map(d => (d.archivo.match(/[A-Z]{2,5}-\d{2,3}/)?.[0] || d.archivo) + (d.revision ? ' ' + (d.revision_anterior || '?') + ' → ' + d.revision : '') +
    (Array.isArray(d.campos) && d.campos.length && typeof d.campos[0] === 'object' ? ' (' + d.campos.map(c => c.nombre.toLowerCase() + ' ' + c.antes + ' → ' + c.despues).join(', ') + ')' : ''))
  const touched = r.events.filter(e => !['deleted', 'renamed', 'own', 'unchanged'].includes(e.kind))
  const parts = [
    'Cambió: ' + (changed.join('; ') || touched.map(e => e.name).join(', ')) + '.',
    'Agentes ejecutados: ' + (r.agentes.join(', ') || 'ninguno, sin datos afectados') + '.',
    r.resueltos.length ? 'Resuelto: ' + r.resueltos.join('; ') + '.' : 'Sin casos resueltos.',
    r.nuevos.length ? 'Nuevo problema: ' + r.nuevos.join('; ') + '.' : 'Sin problemas nuevos.',
  ]
  return {id: 'gdrive-' + project.id + '-fin-' + at, project: project.id, expediente: true, time: at + 1, read: false,
    source: 'Google Drive · Control del expediente', title: 'Revisión terminada · ' + touched.map(e => describeDocument(e.name)).join(', '),
    finding: parts.join(' '), impact: 'Estado del expediente: ' + r.estado + '.', description: parts.join(' ')}
}
export function detectionNotice(project, changes, at) {
  const docs = changes.filter(c => ['modified', 'replaced', 'added', 'relink'].includes(c.kind)).map(c => describeDocument(c.meta.name))
  if (!docs.length) return null
  return {id: 'gdrive-' + project.id + '-inicio-' + at, project: project.id, expediente: true, time: at, read: false, source: 'Google Drive',
    title: 'Nueva versión en Google Drive · ' + docs.join(', '),
    finding: 'Se detectó una nueva versión del ' + docs.join(', ') + ' en Google Drive. GroundZero está revisando los documentos afectados.',
    impact: 'Se descarga solo lo que cambió y se compara su huella antes de evaluar.', description: ''}
}

// Referencia local tras una corrección aprobada y subida a Drive: queda vinculada a la revisión que escribió el
// agente, así el monitoreo la reconoce (misma revisión y misma huella) y no vuelve a evaluarla.
export function writtenRef(stored, ref, drive, at = Date.now()) {
  const link = drive.after ? defaultApi.linkFor(drive.after, {folderId: ref.drive?.folderId ?? null, syncedAt: at}) : {}
  return {...stored, source: ref.source ?? 'drive', driveId: ref.driveId ?? ref.drive?.fileId, driveRevision: drive.revision,
    drive: {...(ref.drive || {fileId: ref.driveId}), ...link, headRevisionId: drive.revision, sha256: drive.sha.despues, driveSha256: drive.sha.despues}}
}
