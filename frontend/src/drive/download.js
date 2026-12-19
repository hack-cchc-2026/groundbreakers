export async function downloadDriveFile(selection, token, signal) {
  if (selection.mimeType?.startsWith('application/vnd.google-apps.')) {
    throw new Error('Descarga una copia desde Drive en PDF o XLSX para adjuntarla.')
  }
  const url = new URL('https://www.googleapis.com/drive/v3/files/' + encodeURIComponent(selection.id))
  url.searchParams.set('supportsAllDrives', 'true')
  url.searchParams.set('alt', 'media')
  const response = await fetch(url, {
    headers: {Authorization: 'Bearer ' + token},
    signal,
  })
  if (response.status === 401) throw new Error('La autorización venció. Vuelve a conectar Drive.')
  if (response.status === 403 || response.status === 404) throw new Error('Drive no permite descargar este archivo.')
  if (!response.ok) throw new Error('Drive no pudo descargar el archivo. Intenta nuevamente.')
  const blob = await response.blob()
  if (!blob.size) throw new Error('El archivo está vacío.')
  return new File([blob], selection.name, {type: blob.type})
}
