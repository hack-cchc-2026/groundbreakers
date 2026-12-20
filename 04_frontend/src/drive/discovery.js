// El permiso de lectura ampliada es opcional. Nunca usarlo para el feed global ni para escribir.
import {readable} from '../expediente.js'
import * as drive from './googleApi.js'

export const readScope = 'https://www.googleapis.com/auth/drive.readonly'

// Con documentos sueltos solo proponemos una familia inequívoca, p. ej. PR-A21_.
// Nunca se vigila toda Mi unidad por haber seleccionado un documento.
export function discoveryPlan(folders, refs) {
  if (folders.length) {
    if (folders.some(f => !f.folderId || f.folderId === 'root')) return null
    return {folders: folders.map(f => f.folderId), label: folders.map(f => f.name).join(', ') + ' y sus subcarpetas'}
  }
  const anchors = refs.filter(r => r.drive?.fileId && !r.drive.deletedAt && !r.drive.autoRead)
  const prefix = anchors[0]?.name.match(/^[a-z0-9]{1,12}-[a-z0-9]{1,16}_/i)?.[0]
  if (!prefix || !anchors.every(r => r.name.startsWith(prefix))) return null
  const parents = [...new Set(anchors.flatMap(r => r.drive.parents || []))]
  if (parents.length > 1) return null
  return {prefix, parent: parents[0], anchor: anchors[0].drive.fileId, label: 'archivos que empiecen por ' + prefix + ' junto a ' + anchors[0].name}
}

export async function startDiscovery(plan, token, signal, api = drive) {
  if (!plan || !token) throw new Error('Vincula una carpeta de proyecto para activar la lectura automática.')
  if (plan.folders) {
    for (const id of plan.folders) {
      const folder = await api.fileMeta(id, token, signal)
      if (folder.missing || folder.trashed || folder.mimeType !== drive.FOLDER || folder.id === 'root')
        throw new Error('Comprueba que la cuenta tenga acceso a la carpeta del proyecto.')
    }
    return {...plan, token}
  }
  const anchor = await api.fileMeta(plan.anchor, token, signal)
  const parent = anchor.parents?.[0]
  if (!parent || anchor.trashed || !anchor.name?.startsWith(plan.prefix) || (plan.parent && plan.parent !== parent))
    throw new Error('No se pudo confirmar la ubicación del proyecto. Usa la misma cuenta o vincula una carpeta.')
  return {...plan, parent, token}
}

// Combina los metadatos con el ciclo normal antes de clasificar. Esto evita una segunda
// evaluación y permite detectar archivos anteriores al consentimiento y al cursor de cambios.
export async function discover(session, project, observation, signal, api = drive) {
  const {token, prefix, parent, folders} = session
  const candidates = new Map()
  if (prefix) {
    for (const f of await api.listChildren(parent, token, signal, prefix)) {
      if (f.parents?.includes(parent) && f.name.startsWith(prefix)) candidates.set(f.id, f)
    }
  } else {
    for (const id of folders) {
      const tree = await api.walkFolder(id, token, signal)
      for (const f of tree.files) candidates.set(f.id, f)
    }
  }
  const refs = project.projectFiles || []
  const linked = new Map(refs.map(r => [r.drive?.fileId || r.driveId, r]))
  const occupied = new Set(refs.map(r => r.name))
  const ids = new Set()
  const skipped = []
  for (const [id, file] of candidates) {
    if (file.trashed || !readable(file.name) || file.mimeType?.startsWith('application/vnd.google-apps.')) continue
    const ref = linked.get(id)
    // Los archivos elegidos manualmente conservan su permiso y su canal de escritura.
    if (ref && !ref.drive?.autoRead) continue
    if (observation.items.has(id) && !observation.items.get(id).candidate) continue
    if (!ref && occupied.has(file.name)) { skipped.push(file.name); continue }
    occupied.add(file.name)
    ids.add(id)
    observation.items.set(id, file)
    observation.deleted.delete(id)
    if (!ref) observation.fromFolder.set(id, null)
  }
  for (const ref of refs) {
    const d = ref.drive
    if (!d?.autoRead || d.deletedAt || observation.items.has(d.fileId)) continue
    if (d.autoLocation === (parent || folders.join(','))) observation.deleted.add(d.fileId)
  }
  observation.autoIds = ids
  observation.autoLocation = parent || folders.join(',')
  return skipped
}
