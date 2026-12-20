export function isExcelFile(name) {
  return /\.(xlsx|xlsm)$/i.test(name)
}

async function requestFile(selection, token, signal, fields) {
  if (selection.mimeType?.startsWith('application/vnd.google-apps.')) {
    throw new Error('Descarga una copia desde Drive en PDF o XLSX para adjuntarla.')
  }
  const url = new URL('https://www.googleapis.com/drive/v3/files/' + encodeURIComponent(selection.id))
  url.searchParams.set('supportsAllDrives', 'true')
  if (fields) url.searchParams.set('fields', fields)
  else url.searchParams.set('alt', 'media')
  const response = await fetch(url, {
    headers: {Authorization: 'Bearer ' + token},
    signal, cache: 'no-store',
  })
  if (response.status === 401) throw Object.assign(new Error('La autorización venció. Vuelve a conectar Drive.'), {expired:true})
  if (response.status === 403 || response.status === 404) throw new Error('Drive no permite descargar este archivo.')
  if (!response.ok) throw new Error('Drive no pudo descargar el archivo. Intenta nuevamente.')
  return response
}

export async function driveMetadata(id, token, signal) {
  const response = await requestFile({id}, token, signal, 'id,version,headRevisionId,modifiedTime,trashed,size,mimeType')
  const meta = await response.json()
  if (meta.trashed) throw new Error('El Excel está en la papelera de Drive.')
  if (meta.id !== id || !meta.version || !meta.headRevisionId || meta.mimeType?.startsWith('application/vnd.google-apps.'))
    throw new Error('Drive no encontró una revisión de Excel compatible.')
  if (Number(meta.size) > 10 * 1024 * 1024) throw new Error('El Excel supera los 10 MiB.')
  return meta
}

export async function downloadDriveFile(selection, token, signal) {
  const blob = await (await requestFile(selection, token, signal)).blob()
  if (!blob.size) throw new Error('El archivo está vacío.')
  return new File([blob], selection.name, {type: blob.type})
}
