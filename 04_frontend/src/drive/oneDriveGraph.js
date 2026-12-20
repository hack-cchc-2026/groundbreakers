const graphOrigin = 'https://graph.microsoft.com'
const drivePath = '/v1.0/me/drive'

async function graphRequest(path, token, signal) {
  const url = new URL(path, graphOrigin)
  if (url.origin !== graphOrigin || !url.pathname.startsWith('/v1.0/')) {
    throw new Error('La respuesta de OneDrive contiene una dirección inesperada.')
  }
  const response = await fetch(url, {
    headers: {Authorization: 'Bearer ' + token},
    credentials: 'omit',
    redirect: 'error',
    signal,
  })
  if (response.status === 401) throw new Error('La autorización venció. Vuelve a conectar OneDrive.')
  if (response.status === 403) throw new Error('Microsoft no autorizó el acceso a estos archivos.')
  if (!response.ok) throw new Error('OneDrive no pudo acceder a estos archivos.')
  return response.json()
}

export async function listOneDriveFiles(folderId, nextPage, token, signal) {
  const folder = folderId ? '/items/' + encodeURIComponent(folderId) : '/root'
  const query = '$select=id,name,folder,file&$top=100'
  const page = await graphRequest(nextPage || drivePath + folder + '/children?' + query, token, signal)
  return {
    items: page.value.filter(item => item.folder || item.file),
    next: page['@odata.nextLink'] || null,
  }
}

export async function downloadOneDriveFile(item, token, signal) {
  const path = drivePath + '/items/' + encodeURIComponent(item.id) + '?$select=@microsoft.graph.downloadUrl'
  const metadata = await graphRequest(path, token, signal)
  const downloadUrl = metadata['@microsoft.graph.downloadUrl']
  if (!downloadUrl || new URL(downloadUrl).protocol !== 'https:') {
    throw new Error('OneDrive no proporcionó una descarga para este archivo.')
  }
  // Microsoft autoriza esta URL temporal. El token de Graph nunca se envía al servidor de descarga.
  const response = await fetch(downloadUrl, {credentials: 'omit', referrerPolicy: 'no-referrer', signal})
  if (!response.ok) throw new Error('OneDrive no pudo descargar el archivo.')
  const blob = await response.blob()
  if (!blob.size) throw new Error('El archivo está vacío.')
  return new File([blob], item.name, {type: item.file.mimeType || blob.type})
}
