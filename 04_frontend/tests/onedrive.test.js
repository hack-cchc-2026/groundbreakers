import assert from 'node:assert/strict'
import test from 'node:test'
import {downloadOneDriveFile, listOneDriveFiles} from '../src/drive/oneDriveGraph.js'

test('lista carpetas y archivos, y conserva el vínculo a la siguiente página', async t => {
  const next = 'https://graph.microsoft.com/v1.0/me/drive/items/carpeta/children?$skiptoken=dos'
  const folder = {id: 'subcarpeta', name: 'Planos', folder: {}}
  const file = {id: 'plano', name: 'Plano.pdf', file: {mimeType: 'application/pdf'}}
  const fetch = t.mock.method(globalThis, 'fetch', async (url, options) => {
    assert.equal(url.pathname, '/v1.0/me/drive/items/carpeta/children')
    assert.equal(options.headers.Authorization, 'Bearer token-de-prueba')
    return url.searchParams.has('$skiptoken')
      ? Response.json({value: [file]})
      : Response.json({value: [folder], '@odata.nextLink': next})
  })
  assert.deepEqual(await listOneDriveFiles('carpeta', null, 'token-de-prueba'), {items: [folder], next})
  assert.deepEqual(await listOneDriveFiles('carpeta', next, 'token-de-prueba'), {items: [file], next: null})
  await assert.rejects(listOneDriveFiles(null, 'https://otro.example/children', 'token-de-prueba'), /dirección inesperada/)
  assert.equal(fetch.mock.callCount(), 2)
})

test('descarga el original desde la URL temporal sin enviar el token de Graph', async t => {
  const downloadUrl = 'https://archivos.example/descarga'
  const controller = new AbortController()
  const fetch = t.mock.method(globalThis, 'fetch', async (url, options) => {
    assert.equal(options.signal, controller.signal)
    if (url instanceof URL) {
      assert.equal(url.pathname, '/v1.0/me/drive/items/plano%2F1')
      assert.match(url.searchParams.get('$select'), /cTag.*parentReference,@microsoft\.graph\.downloadUrl$/)
      assert.equal(options.headers.Authorization, 'Bearer token-de-prueba')
      return Response.json({'@microsoft.graph.downloadUrl': downloadUrl, id: 'plano/1', name: 'Plano.pdf', eTag: 'e1', cTag: 'c1',
        lastModifiedDateTime: '2026-12-20T10:00:00Z', size: 15, parentReference: {driveId: 'unidad', id: 'carpeta', path: '/drive/root:/Obra/Planos'}})
    }
    assert.equal(url, downloadUrl)
    assert.equal(options.headers, undefined)
    assert.equal(options.credentials, 'omit')
    return new Response('plano sintético')
  })
  const item = {id: 'plano/1', name: 'Plano.pdf', file: {mimeType: 'application/pdf'}}
  const original = await downloadOneDriveFile(item, 'token-de-prueba', controller.signal)
  assert.equal(original.name, 'Plano.pdf')
  assert.equal(original.type, 'application/pdf')
  assert.equal(await original.text(), 'plano sintético')
  // El archivo conserva el vínculo para seguir sincronizándolo.
  assert.deepEqual(original.oneDrive, {provider: 'onedrive', driveId: 'unidad', itemId: 'plano/1', parentId: 'carpeta', name: 'Plano.pdf',
    path: '/Obra/Planos/Plano.pdf', eTag: 'e1', cTag: 'c1', modified: '2026-12-20T10:00:00Z', size: 15})
  assert.equal(fetch.mock.callCount(), 2)
})

test('informa cuando Microsoft rechaza el acceso o la autorización venció', async t => {
  const fetch = t.mock.method(globalThis, 'fetch')
  fetch.mock.mockImplementationOnce(async () => new Response(null, {status: 403}))
  await assert.rejects(listOneDriveFiles(null, null, 'token-de-prueba'), /no autorizó/)
  fetch.mock.mockImplementationOnce(async () => new Response(null, {status: 401}))
  await assert.rejects(listOneDriveFiles(null, null, 'token-de-prueba'), /autorización venció/)
})
