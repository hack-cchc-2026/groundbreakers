import {driveMetadata, downloadDriveFile} from './download.js'
import {ownRevision} from './writeBack.js'
import {version} from '../study/study.js'
import {summary} from '../projectSummary.js'

export const DRIVE_POLL_SECONDS = 5

// El permiso vive exclusivamente en memoria de esta pestaña.
let accessToken
const listeners = new Set()
export function rememberToken(token) {
  const changed = Boolean(token) !== Boolean(accessToken)
  accessToken = token
  if (changed) for (const listener of listeners) listener()
}
export function onTokenChange(listener) { listeners.add(listener); return () => listeners.delete(listener) }
export function connected() { return Boolean(accessToken) }
export function currentToken() { return accessToken }

export async function readBudget(project, ref, signal, preview, store) {
  const token = accessToken
  if (!token) throw new Error('Reconecta Google Drive para sincronizar.')
  const id = ref.driveId
  const previous = project.driveBudget
  try {
    const meta = await driveMetadata(id, token, signal)
    if (previous?.file === ref.id && previous.revision === meta.headRevisionId) return null
    // Una revisión que escribió el propio agente ya está reflejada: se registra sin volver a leerla ni reevaluar.
    if (ownRevision(project, id, meta.headRevisionId))
      return previous?.file === ref.id ? {...project, driveBudget:{...previous, revision:meta.headRevisionId, version:meta.version, modified:meta.modifiedTime, at:Date.now()}} : null
    const file = await downloadDriveFile({id, name:ref.name}, token, signal)
    const check = await driveMetadata(id, token, signal)
    if (check.headRevisionId !== meta.headRevisionId) throw new Error('El Excel cambió durante la lectura. Se volverá a intentar.')
    const result = await preview([file])
    const field = result.campos?.presupuesto_total_uf
    if (!Number.isFinite(field?.valor) || field.valor < 0 || field.fuente?.archivo !== ref.name || !field.fuente.ubicacion)
      throw new Error('Se necesita un presupuesto_total_uf válido en el Excel.')
    signal.throwIfAborted()
    const original = await store(project.id, file)
    const next = {...original, source:'drive', driveId:id}
    const link = {file:next.id, revision:meta.headRevisionId, version:meta.version, modified:meta.modifiedTime, at:Date.now()}
    const fuente = {...field.fuente, driveId:id, revision:link.revision, fecha:link.modified}
    const campos = {...project.ficha?.campos, presupuesto_total_uf:{valor:field.valor, fuente}}
    const ficha = {...project.ficha, campos, data_origin:project.ficha?.data_origin ?? result.data_origin,
      resumen:summary(campos, project.model, project.ficha?.cambio)}
    const prior = project.versions.at(-1)
    const projectFiles = project.projectFiles.map(f=>f.id===ref.id ? next : f)
    const updated = {...project, projectFiles, driveBudget:link, ficha,
      driveHistory:[...(project.driveHistory || []), {original:ref, link:previous, presupuesto:project.ficha?.campos?.presupuesto_total_uf}],
      ...(project.source==='api' || /^p0[1-6]$/.test(project.id) ? {} : {overview:ficha.resumen})}
    if (previous?.file === ref.id && field.valor === project.ficha?.campos?.presupuesto_total_uf?.valor && prior.data.base === field.valor) {
      // Una corrección de formato conserva el original sin reiniciar las decisiones.
      return updated
    }
    const v = version(prior, {...prior.data, base:field.valor}, 'Google Drive · '+ref.name+' · rev. '+link.version, link.at)
    const revision = {...v, driveBudget:link, presupuesto:campos.presupuesto_total_uf}
    return {...updated, versions:[...project.versions,revision]}
  } catch (error) {
    if (error.expired && accessToken === token) rememberToken(undefined)
    throw error
  }
}

export function pollBudgets(check) {
  const timer = setInterval(check, DRIVE_POLL_SECONDS * 1000)
  return () => clearInterval(timer)
}
