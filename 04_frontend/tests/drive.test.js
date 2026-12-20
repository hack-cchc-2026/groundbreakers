import assert from 'node:assert/strict'
import test from 'node:test'
import {downloadDriveFile} from '../src/drive/download.js'

test('descarga el original seleccionado con el token temporal y admite unidades compartidas', async t => {
  const controller = new AbortController()
  t.mock.method(globalThis, 'fetch', async (url, options) => {
    assert.equal(url.origin, 'https://www.googleapis.com')
    assert.equal(url.pathname, '/drive/v3/files/plano%2F1')
    assert.equal(url.searchParams.get('alt'), 'media')
    assert.equal(url.searchParams.get('supportsAllDrives'), 'true')
    assert.equal(options.headers.Authorization, 'Bearer token-de-prueba')
    assert.equal(options.signal, controller.signal)
    return new Response('plano sintético', {headers: {'Content-Type': 'application/pdf'}})
  })
  const file = await downloadDriveFile({id: 'plano/1', name: 'Plano.pdf'}, 'token-de-prueba', controller.signal)
  assert.equal(file.name, 'Plano.pdf')
  assert.equal(file.type, 'application/pdf')
  assert.equal(await file.text(), 'plano sintético')
})

test('informa permisos insuficientes, autorización vencida y archivos vacíos', async t => {
  const selection = {id: 'presupuesto', name: 'Presupuesto.xlsx'}
  const fetch = t.mock.method(globalThis, 'fetch')
  for (const [status, message] of [[403, /no permite descargar/], [401, /autorización venció/], [200, /archivo está vacío/]]) {
    fetch.mock.mockImplementationOnce(async () => new Response(null, {status}))
    await assert.rejects(downloadDriveFile(selection, 'token-de-prueba'), message)
  }
})

test('los documentos nativos de Google no se tratan como archivos binarios', async t => {
  const fetch = t.mock.method(globalThis, 'fetch')
  await assert.rejects(downloadDriveFile({
    id: 'presupuesto', name: 'Presupuesto', mimeType: 'application/vnd.google-apps.spreadsheet',
  }, 'token-de-prueba'), /PDF o XLSX/)
  assert.equal(fetch.mock.callCount(), 0)
})
