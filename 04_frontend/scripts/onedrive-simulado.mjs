#!/usr/bin/env node
// OneDrive simulado para desarrollo y pruebas. Sirve una carpeta local con la parte de Microsoft Graph que usa
// GroundZero: children, items, delta, $batch y descargas. La identidad de cada archivo es su inodo, como el Item ID:
// reemplazar el contenido (cp sobre el archivo) conserva el ID, mover o renombrar también, y borrar y volver a
// subir crea uno nuevo. No es OneDrive: los resultados con este servidor son pruebas simuladas.
//
//   node scripts/onedrive-simulado.mjs <carpeta> [puerto]
//   VITE_ONEDRIVE_SIMULADO=http://127.0.0.1:8790 npx vite
import {createServer} from 'node:http'
import {readdirSync, statSync, readFileSync} from 'node:fs'
import {join, relative, extname, resolve} from 'node:path'
import {pathToFileURL} from 'node:url'

const DRIVE = 'simdrive'
const types = {'.pdf': 'application/pdf', '.xlsx': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'}

export function createSimulatedDrive(root, {origin}) {
  root = resolve(root)
  const byIno = new Map()   // inodo -> registro
  const byId = new Map()    // id -> registro
  const log = []            // {seq, id}
  let seq = 0, counter = 0
  const rootIno = statSync(root).ino

  function scan() {
    const seen = new Set()
    const visit = (dir, parentId) => {
      for (const name of readdirSync(dir).sort()) {
        if (name.startsWith('.')) continue
        const path = join(dir, name)
        const st = statSync(path)
        seen.add(st.ino)
        let rec = byIno.get(st.ino)
        const folder = st.isDirectory()
        if (!rec || rec.deleted) {
          rec = {id: 'SIM' + String(++counter).padStart(4, '0'), ino: st.ino, folder, c: 1, e: 1}
          byIno.set(st.ino, rec); byId.set(rec.id, rec)
          Object.assign(rec, {name, parentId, path, size: st.size, mtime: st.mtimeMs, deleted: false})
          log.push({seq: ++seq, id: rec.id})
        } else {
          const content = !folder && (rec.size !== st.size || rec.mtime !== st.mtimeMs)
          const moved = rec.name !== name || rec.parentId !== parentId
          if (content) rec.c++
          if (content || moved) { rec.e++; log.push({seq: ++seq, id: rec.id}) }
          Object.assign(rec, {name, parentId, path, size: st.size, mtime: st.mtimeMs})
        }
        if (folder) visit(path, rec.id)
      }
    }
    visit(root, 'root')
    for (const rec of byIno.values()) if (!rec.deleted && !seen.has(rec.ino)) { rec.deleted = true; rec.e++; log.push({seq: ++seq, id: rec.id}) }
  }

  const parentPath = rec => '/drive/root:' + (rec.parentId === 'root' ? '' : '/' + relative(root, join(rec.path, '..')).split('\\').join('/'))
  function json(rec) {
    if (rec.deleted) return {id: rec.id, name: rec.name, deleted: {}, parentReference: {driveId: DRIVE, id: rec.parentId}, ...(rec.folder ? {folder: {}} : {file: {}})}
    return {id: rec.id, name: rec.name, eTag: `"{${rec.id}},${rec.e}"`, cTag: `"c:{${rec.id}},${rec.c}"`, size: rec.folder ? 0 : rec.size,
      lastModifiedDateTime: new Date(rec.mtime).toISOString(), parentReference: {driveId: DRIVE, id: rec.parentId, path: parentPath(rec)},
      ...(rec.folder ? {folder: {childCount: [...byId.values()].filter(r => r.parentId === rec.id && !r.deleted).length}} :
        {file: {mimeType: types[extname(rec.name).toLowerCase()] || 'application/octet-stream'}}),
      '@microsoft.graph.downloadUrl': rec.folder ? undefined : origin + '/descarga/' + rec.id + '?v=' + rec.c}
  }
  const under = (rec, folderId) => {
    for (let p = rec.parentId, n = 0; p && n < 50; n++) { if (p === folderId) return true; p = p === 'root' ? null : byId.get(p)?.parentId }
    return folderId === 'root'
  }
  const item = id => id === 'root' ? {id: 'root', name: 'root', folder: {}, parentReference: {driveId: DRIVE}} : byId.get(id)

  function route(method, url, body) {
    if (url.pathname.startsWith('/descarga/')) {
      const rec = byId.get(url.pathname.split('/')[2])
      return rec && !rec.deleted ? {status: 200, raw: readFileSync(rec.path), type: 'application/octet-stream'} : {status: 404}
    }
    if (method === 'POST' && url.pathname === '/v1.0/$batch') {
      return {status: 200, body: {responses: body.requests.map(r => {
        const out = route(r.method, new URL(r.url.replace(/^\/?/, '/v1.0/'), origin))
        return {id: r.id, status: out.status, headers: {}, body: out.body ?? {error: {code: 'itemNotFound'}}}
      })}}
    }
    const m = url.pathname.match(/^\/v1\.0\/(?:me\/drive|drives\/[^/]+)\/(?:root|items\/([^/]+))(\/children|\/delta)?$/)
    if (!m) return {status: 400, body: {error: {code: 'invalidRequest'}}}
    const id = m[1] ? decodeURIComponent(m[1]) : 'root'
    const rec = item(id)
    if (!rec || rec.deleted) return {status: 404, body: {error: {code: 'itemNotFound'}}}
    if (m[2] === '/children') return {status: 200, body: {value: [...byId.values()].filter(r => r.parentId === id && !r.deleted).map(json)}}
    if (m[2] === '/delta') {
      const token = url.searchParams.get('token')
      const since = token == null ? null : Number(token)
      if (token != null && (!Number.isFinite(since) || since > seq)) return {status: 410, body: {error: {code: 'resyncRequired'}}}
      const ids = since == null ? [...byId.values()].filter(r => !r.deleted).map(r => r.id) : [...new Set(log.filter(l => l.seq > since).map(l => l.id))]
      const value = ids.map(i => byId.get(i)).filter(r => under(r, id)).map(json)
      return {status: 200, body: {value, '@odata.deltaLink': origin + '/v1.0/drives/' + DRIVE + '/items/' + encodeURIComponent(id) + '/delta?token=' + seq}}
    }
    return {status: 200, body: json(rec)}
  }

  // Responde como fetch: recibe la URL y las opciones, devuelve un Response.
  async function handle(input, init = {}) {
    const url = new URL(String(input))
    if (url.pathname.startsWith('/v1.0/') && init.headers?.Authorization !== 'Bearer simulado') return Response.json({error: {code: 'InvalidAuthenticationToken'}}, {status: 401})
    scan()
    const out = route(init.method || 'GET', url, init.body ? JSON.parse(init.body) : null)
    if (out.raw) return new Response(out.raw, {status: 200, headers: {'Content-Type': out.type}})
    return out.body === undefined ? new Response(null, {status: out.status}) : Response.json(out.body, {status: out.status})
  }
  scan()
  return {handle, scan, idOf: name => [...byId.values()].find(r => r.name === name && !r.deleted)?.id}
}

if (import.meta.url === pathToFileURL(process.argv[1] || '').href) {
  const [dir, port = '8790'] = process.argv.slice(2)
  if (!dir) { console.error('Uso: node scripts/onedrive-simulado.mjs <carpeta> [puerto]'); process.exit(1) }
  const origin = 'http://127.0.0.1:' + port
  const drive = createSimulatedDrive(dir, {origin})
  createServer(async (req, res) => {
    const cors = {'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'Authorization, Content-Type', 'Access-Control-Allow-Methods': 'GET, POST, OPTIONS', 'Access-Control-Expose-Headers': 'Retry-After, Location'}
    if (req.method === 'OPTIONS') { res.writeHead(204, cors); res.end(); return }
    const chunks = []
    for await (const chunk of req) chunks.push(chunk)
    try {
      const response = await drive.handle(origin + req.url, {method: req.method, headers: {Authorization: req.headers.authorization}, body: chunks.length ? Buffer.concat(chunks).toString() : undefined})
      res.writeHead(response.status, {...cors, 'Content-Type': response.headers.get('Content-Type') || 'application/json'})
      res.end(Buffer.from(await response.arrayBuffer()))
    } catch (error) {
      res.writeHead(500, cors); res.end(JSON.stringify({error: {code: 'simulador', message: error.message}}))
    }
  }).listen(Number(port), '127.0.0.1', () => console.log('OneDrive simulado en ' + origin + ' · carpeta ' + resolve(dir)))
}
