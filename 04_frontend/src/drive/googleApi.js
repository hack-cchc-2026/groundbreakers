// Llamadas de solo lectura a Google Drive API v3 para monitorear los documentos del expediente. El token OAuth
// (drive.file) vive en memoria; con ese permiso Drive solo muestra los archivos que la persona eligió en el selector.
// En desarrollo, VITE_GOOGLE_DRIVE_SIMULADO apunta a scripts/google-drive-simulado.mjs (nunca en producción).
const env = import.meta.env || {}
export const simulated = Boolean(env.DEV && env.VITE_GOOGLE_DRIVE_SIMULADO)
export const ORIGIN = simulated ? env.VITE_GOOGLE_DRIVE_SIMULADO.replace(/\/$/, '') : 'https://www.googleapis.com'
export const FOLDER = 'application/vnd.google-apps.folder'
export const FILE_FIELDS = 'id,name,mimeType,parents,headRevisionId,version,modifiedTime,trashed,size,md5Checksum,sha256Checksum,webViewLink'

export class DriveError extends Error {
  constructor(message, {status = 0, reason = '', retryAfter = null} = {}) {
    super(message)
    Object.assign(this, {status, reason, retryAfter,
      expired: status === 401,
      throttled: status === 429 || (status === 403 && /rateLimit/i.test(reason)) || status >= 500,
      forbidden: status === 403 && !/rateLimit/i.test(reason),
      notFound: status === 404})
  }
}

export function apiUrl(path, params = {}) {
  const url = new URL(ORIGIN + path)
  for (const [k, v] of Object.entries({supportsAllDrives: 'true', ...params})) if (v != null) url.searchParams.set(k, v)
  return url
}

async function call(url, token, signal) {
  const response = await fetch(url, {headers: {Authorization: 'Bearer ' + token}, signal, cache: 'no-store'})
  if (response.ok) return response
  let reason = ''
  try { reason = (await response.json())?.error?.errors?.[0]?.reason || '' } catch { /* cuerpo vacío */ }
  const retry = Number(response.headers.get('Retry-After'))
  const message = response.status === 401 ? 'La autorización de Google Drive venció. Reconecta Google Drive.' :
    response.status === 404 ? 'Drive no encontró el archivo o ya no está compartido con GroundZero.' :
    response.status === 403 && !/rateLimit/i.test(reason) ? 'Drive no permite leer este archivo con tu cuenta.' :
    response.status === 429 || /rateLimit/i.test(reason) ? 'Drive pidió esperar antes de volver a consultar.' :
    'Drive no respondió como se esperaba (' + response.status + ').'
  throw new DriveError(message, {status: response.status, reason, retryAfter: Number.isFinite(retry) && retry > 0 ? retry : null})
}

// Metadatos de un archivo. 404 (eliminado o sin acceso) se informa como ausente, no como error.
export async function fileMeta(id, token, signal) {
  try {
    return await (await call(apiUrl('/drive/v3/files/' + encodeURIComponent(id), {fields: FILE_FIELDS}), token, signal)).json()
  } catch (error) {
    if (error.notFound) return {id, missing: true}
    throw error
  }
}

// Contenido de una carpeta (con paginación). Con drive.file, Drive solo lista lo que GroundZero puede leer.
export async function listChildren(folderId, token, signal, prefix = '') {
  if (prefix && !/^[a-z0-9]+-[a-z0-9]+_$/i.test(prefix)) throw new Error('Prefijo de proyecto no válido.')
  const filter = prefix ? ` and name contains '${prefix}'` : ''
  const files = []
  let pageToken
  do {
    const url = apiUrl('/drive/v3/files', {q: `'${folderId.replace(/'/g, "\\'")}' in parents and trashed=false` + filter,
      fields: 'nextPageToken,files(' + FILE_FIELDS + ')', pageSize: '1000', includeItemsFromAllDrives: 'true', pageToken})
    const page = await (await call(url, token, signal)).json()
    files.push(...(page.files || []))
    pageToken = page.nextPageToken
  } while (pageToken)
  return files
}

// Recorre una carpeta y sus subcarpetas (con un límite de profundidad para evitar ciclos de accesos directos).
export async function walkFolder(folderId, token, signal, depth = 0, seen = new Set()) {
  if (depth > 8 || seen.has(folderId)) return {files: [], folders: []}
  seen.add(folderId)
  const out = {files: [], folders: [folderId]}
  for (const item of await listChildren(folderId, token, signal)) {
    if (item.mimeType === FOLDER) {
      const sub = await walkFolder(item.id, token, signal, depth + 1, seen)
      out.files.push(...sub.files)
      out.folders.push(...sub.folders)
    } else out.files.push(item)
  }
  return out
}

// Changes API: una sola consulta por ciclo para todos los proyectos. El token de página no vence.
export async function startPageToken(token, signal) {
  return (await (await call(apiUrl('/drive/v3/changes/startPageToken'), token, signal)).json()).startPageToken
}
export async function listChanges(pageToken, token, signal) {
  const changes = []
  let next = pageToken
  for (;;) {
    const url = apiUrl('/drive/v3/changes', {pageToken: next, pageSize: '1000', includeRemoved: 'true', includeItemsFromAllDrives: 'true',
      spaces: 'drive', fields: 'nextPageToken,newStartPageToken,changes(fileId,removed,time,file(' + FILE_FIELDS + '))'})
    const page = await (await call(url, token, signal)).json()
    changes.push(...(page.changes || []))
    if (page.newStartPageToken) return {changes, cursor: page.newStartPageToken}
    if (!page.nextPageToken) return {changes, cursor: next}
    next = page.nextPageToken
  }
}

// Vínculo que se guarda en projectFiles[].drive.
export function linkFor(meta, extra = {}) {
  return {fileId: meta.id, name: meta.name, mimeType: meta.mimeType, parents: meta.parents || [], headRevisionId: meta.headRevisionId ?? null,
    version: meta.version ?? null, modifiedTime: meta.modifiedTime ?? null, size: meta.size != null ? Number(meta.size) : null,
    md5: meta.md5Checksum ?? null, driveSha256: meta.sha256Checksum ?? null, webViewLink: meta.webViewLink ?? null, ...extra}
}
