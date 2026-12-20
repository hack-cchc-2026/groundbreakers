// Cliente mínimo de Microsoft Graph para OneDrive: solo lectura (Files.Read).
// En desarrollo, VITE_ONEDRIVE_SIMULADO apunta a un OneDrive simulado local (scripts/onedrive-simulado.mjs).
const env = import.meta.env || {}
const simulatedOrigin = env.DEV && env.VITE_ONEDRIVE_SIMULADO ? new URL(env.VITE_ONEDRIVE_SIMULADO).origin : null
export const simulated = Boolean(simulatedOrigin)
const graphOrigin = simulatedOrigin || 'https://graph.microsoft.com'
const drivePath = '/v1.0/me/drive'
// Metadatos que identifican y versionan cada archivo sin descargarlo.
export const ITEM_FIELDS = 'id,name,eTag,cTag,lastModifiedDateTime,size,file,folder,deleted,parentReference'

export class GraphError extends Error {
  constructor(message, {status, retryAfter, location, code} = {}) {
    super(message)
    Object.assign(this, {status, retryAfter, location, code,
      expired: status === 401, forbidden: status === 403, notFound: status === 404, throttled: status === 429 || status === 503, gone: status === 410})
  }
}

function errorFor(status, headers, body) {
  const retry = Number(headers?.get?.('Retry-After') ?? headers?.['Retry-After'] ?? headers?.['retry-after'])
  const options = {status, retryAfter: Number.isFinite(retry) ? retry : null, location: headers?.get?.('Location') ?? headers?.Location ?? null, code: body?.error?.code}
  if (status === 401) return new GraphError('La autorización venció. Vuelve a conectar OneDrive.', options)
  if (status === 403) return new GraphError('Microsoft no autorizó el acceso a estos archivos.', options)
  if (status === 404) return new GraphError('El archivo ya no está en OneDrive.', options)
  if (status === 410) return new GraphError('OneDrive pidió volver a leer la carpeta completa.', options)
  if (status === 429 || status === 503) return new GraphError('OneDrive pidió esperar antes de volver a consultar.', options)
  return new GraphError('OneDrive no pudo acceder a estos archivos.', options)
}

function graphUrl(path) {
  const url = new URL(path, graphOrigin)
  if (url.origin !== graphOrigin || !url.pathname.startsWith('/v1.0/')) {
    throw new Error('La respuesta de OneDrive contiene una dirección inesperada.')
  }
  return url
}

async function graphRequest(path, token, signal, init = {}) {
  const response = await fetch(graphUrl(path), {
    ...init,
    headers: {Authorization: 'Bearer ' + token, ...init.headers},
    credentials: 'omit',
    redirect: 'error',
    signal,
  })
  if (!response.ok) throw errorFor(response.status, response.headers, await response.json().catch(() => null))
  return response.json()
}

export async function listOneDriveFiles(folderId, nextPage, token, signal) {
  const folder = folderId ? '/items/' + encodeURIComponent(folderId) : '/root'
  const query = '$select=' + ITEM_FIELDS + '&$top=100'
  const page = await graphRequest(nextPage || drivePath + folder + '/children?' + query, token, signal)
  return {
    items: page.value.filter(item => item.folder || item.file),
    next: page['@odata.nextLink'] || null,
  }
}

// Vínculo persistente de un archivo: proveedor, identificadores, ruta, etiquetas de versión y fechas.
export function linkFor(item, extra = {}) {
  const parent = item.parentReference || {}
  return {
    provider: 'onedrive', driveId: parent.driveId || null, itemId: item.id, parentId: parent.id || null,
    name: item.name, path: parent.path ? decodeURIComponent(parent.path.replace(/^\/drive(s\/[^/]+)?\/root:?/, '')) + '/' + item.name : null,
    eTag: item.eTag || null, cTag: item.cTag || null, modified: item.lastModifiedDateTime || null, size: item.size ?? null, ...extra,
  }
}

function downloadAllowed(url) {
  const parsed = new URL(url)
  return parsed.protocol === 'https:' || (simulatedOrigin && parsed.origin === simulatedOrigin)
}

export async function downloadOneDriveFile(item, token, signal) {
  const drive = item.parentReference?.driveId ? '/v1.0/drives/' + encodeURIComponent(item.parentReference.driveId) : drivePath
  const path = drive + '/items/' + encodeURIComponent(item.id) + '?$select=' + ITEM_FIELDS + ',@microsoft.graph.downloadUrl'
  const metadata = await graphRequest(path, token, signal)
  const downloadUrl = metadata['@microsoft.graph.downloadUrl']
  if (!downloadUrl || !downloadAllowed(downloadUrl)) {
    throw new Error('OneDrive no proporcionó una descarga para este archivo.')
  }
  // Microsoft autoriza esta URL temporal. El token de Graph nunca se envía al servidor de descarga.
  const response = await fetch(downloadUrl, {credentials: 'omit', referrerPolicy: 'no-referrer', signal})
  if (!response.ok) throw new Error('OneDrive no pudo descargar el archivo.')
  const blob = await response.blob()
  if (!blob.size) throw new Error('El archivo está vacío.')
  const file = new File([blob], metadata.name || item.name, {type: item.file?.mimeType || metadata.file?.mimeType || blob.type})
  // Se conserva junto al archivo para que el proyecto pueda seguir sincronizándolo.
  file.oneDrive = linkFor({...item, ...metadata, parentReference: metadata.parentReference || item.parentReference})
  return file
}

const itemPath = (driveId, itemId) => (driveId ? '/drives/' + encodeURIComponent(driveId) : '/me/drive') + '/items/' + encodeURIComponent(itemId)

// Metadatos de varios archivos en una sola llamada ($batch admite 20 solicitudes). Un 404 es un archivo eliminado.
export async function itemsMetadata(refs, token, signal) {
  const results = new Map()
  for (let i = 0; i < refs.length; i += 20) {
    const chunk = refs.slice(i, i + 20)
    const body = {requests: chunk.map((ref, n) => ({id: String(n), method: 'GET', url: itemPath(ref.driveId, ref.itemId) + '?$select=' + ITEM_FIELDS}))}
    const page = await graphRequest('/v1.0/$batch', token, signal, {method: 'POST', headers: {'Content-Type': 'application/json'}, body: JSON.stringify(body)})
    for (const response of page.responses || []) {
      const ref = chunk[Number(response.id)]
      if (!ref) continue
      if (response.status === 200) results.set(ref.itemId, response.body)
      else if (response.status === 404) results.set(ref.itemId, {id: ref.itemId, deleted: {}})
      else throw errorFor(response.status, response.headers, response.body)
    }
  }
  return results
}

export async function childrenOf(driveId, folderId, token, signal) {
  const items = []
  let next = '/v1.0' + itemPath(driveId, folderId) + '/children?$select=' + ITEM_FIELDS + '&$top=200'
  while (next) {
    const page = await graphRequest(next, token, signal)
    items.push(...page.value)
    next = page['@odata.nextLink'] || null
  }
  return items
}

// Delta Query sobre una carpeta (incluye subcarpetas). Sin deltaLink enumera todo; con él, solo los cambios.
// Si el token caducó (410), vuelve a enumerar desde el Location que entrega Graph o desde el inicio.
export async function folderDelta(folder, token, signal) {
  const start = '/v1.0' + itemPath(folder.driveId, folder.folderId) + '/delta?$select=' + ITEM_FIELDS
  let next = folder.deltaLink || start
  let resync = false
  const items = []
  for (let pages = 0; next; pages++) {
    if (pages > 500) throw new Error('La carpeta de OneDrive tiene demasiados cambios para una sola lectura.')
    let page
    try {
      page = await graphRequest(next, token, signal)
    } catch (error) {
      if (!error.gone || resync) throw error
      resync = true
      items.length = 0
      next = error.location || start
      continue
    }
    items.push(...page.value)
    if (page['@odata.deltaLink']) return {items, deltaLink: page['@odata.deltaLink'], resync: resync || !folder.deltaLink}
    next = page['@odata.nextLink'] || null
  }
  return {items, deltaLink: folder.deltaLink || null, resync}
}
