// Google Drive SIMULADO para pruebas y desarrollo: responde las rutas de Drive API v3 que usa GroundZero sobre una
// carpeta local. No es Google Drive: sirve para ensayar sin cuenta ni claves.
//   node scripts/google-drive-simulado.mjs <carpeta> [puerto]
// Identidad de los archivos: el inodo. `cat nuevo > original` conserva el fileId (nueva revisión del mismo archivo);
// borrar y volver a crear el archivo le da otro fileId, como subir un archivo nuevo con el mismo nombre en Drive.
import {createServer} from 'node:http'
import {createHash} from 'node:crypto'
import {readdirSync, readFileSync, statSync, writeFileSync, existsSync} from 'node:fs'
import {join, relative, basename, dirname} from 'node:path'

const FOLDER = 'application/vnd.google-apps.folder'
const TOKEN = 'Bearer simulado'
const mime = name => /\.pdf$/i.test(name) ? 'application/pdf' : /\.xlsx$/i.test(name) ? 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' :
  /\.xlsm$/i.test(name) ? 'application/vnd.ms-excel.sheet.macroEnabled.12' : 'application/octet-stream'

export function createSimulatedDrive(root, {origin = 'https://www.googleapis.com', user = {displayName: 'Persona de prueba', emailAddress: 'prueba@example.test'}} = {}) {
  const hashes = new Map() // ruta+mtime+size → sumas, para no releer archivos sin cambios
  const kept = new Map()   // fileId → revisiones fijadas con keepForever
  const revisions = new Map() // fileId → contador de revisiones, avanza con cada cambio de contenido
  let snapshot = null, log = [], requests = []

  function scan() {
    const items = new Map()
    const walk = (dir, parent) => {
      for (const name of readdirSync(dir).sort()) {
        if (name.startsWith('.')) continue
        const path = join(dir, name), st = statSync(path), id = 'g' + st.ino
        if (st.isDirectory()) {
          items.set(id, {id, name, mimeType: FOLDER, parents: [parent], path, trashed: false})
          walk(path, id)
          continue
        }
        const key = path + ':' + st.mtimeMs + ':' + st.size
        if (!hashes.has(key)) {
          const data = readFileSync(path)
          hashes.set(key, {sha256: createHash('sha256').update(data).digest('hex'), md5: createHash('md5').update(data).digest('hex')})
        }
        const sums = hashes.get(key)
        const stamp = Math.round(st.mtimeMs) + ':' + st.size + ':' + sums.sha256
        const known = revisions.get(id)
        if (!known || known.stamp !== stamp) revisions.set(id, {stamp, n: (known?.n || 0) + 1})
        const n = revisions.get(id).n
        items.set(id, {id, name, mimeType: mime(name), parents: [parent], path, trashed: false, size: String(st.size),
          modifiedTime: new Date(st.mtimeMs).toISOString(), headRevisionId: id + '-r' + n, version: String(n),
          md5Checksum: sums.md5, sha256Checksum: sums.sha256, webViewLink: origin + '/simulado/' + id,
          capabilities: {canEdit: true}, lastModifyingUser: user})
      }
    }
    walk(root, 'root')
    return items
  }
  // Registro de cambios estilo changes.list: cada consulta compara el estado actual con el anterior.
  function refresh() {
    const now = scan()
    if (snapshot) {
      for (const [id, item] of now) {
        const old = snapshot.get(id)
        if (!old || old.headRevisionId !== item.headRevisionId || old.name !== item.name || old.parents[0] !== item.parents[0])
          log.push({fileId: id, removed: false, time: new Date().toISOString(), file: item})
      }
      for (const id of snapshot.keys()) if (!now.has(id)) log.push({fileId: id, removed: true, time: new Date().toISOString()})
    }
    snapshot = now
    return now
  }
  const pick = (item, fields) => {
    if (!fields) return item
    const {path, ...rest} = item
    return rest
  }
  const json = (body, status = 200, headers = {}) => new Response(JSON.stringify(body), {status, headers: {'Content-Type': 'application/json', ...headers}})
  const error = (status, reason, message = reason) => json({error: {code: status, message, errors: [{reason, message}]}}, status)

  async function handle(input, init = {}) {
    const url = new URL(typeof input === 'string' ? input : input.url ?? String(input))
    const method = (init.method || 'GET').toUpperCase()
    const auth = init.headers?.Authorization ?? init.headers?.authorization ?? (init.headers?.get && init.headers.get('Authorization'))
    requests.push({method, path: url.pathname, params: Object.fromEntries(url.searchParams)})
    if (auth !== TOKEN) return error(401, 'authError', 'Invalid Credentials')
    const items = refresh()
    const parts = url.pathname.split('/').filter(Boolean)
    // /drive/v3/changes/startPageToken · /drive/v3/changes
    if (parts[0] === 'drive' && parts[2] === 'changes') {
      if (parts[3] === 'startPageToken') return json({startPageToken: String(log.length)})
      const from = Number(url.searchParams.get('pageToken'))
      if (!Number.isInteger(from) || from < 0 || from > log.length) return error(400, 'invalidParameter', 'Invalid pageToken')
      const size = Math.min(Number(url.searchParams.get('pageSize') || 100), 1000)
      const changes = log.slice(from, from + size).map(c => c.removed ? c : {...c, file: pick(c.file, true)})
      const next = from + changes.length
      return json(next < log.length ? {nextPageToken: String(next), changes} : {newStartPageToken: String(next), changes})
    }
    // /upload/drive/v3/files/{id}?uploadType=media — files.update con contenido nuevo
    if (parts[0] === 'upload' && parts[3] === 'files' && method === 'PATCH') {
      const item = items.get(decodeURIComponent(parts[4] || ''))
      if (!item) return error(404, 'notFound', 'File not found')
      const body = init.body instanceof Blob ? Buffer.from(await init.body.arrayBuffer()) : Buffer.from(init.body ?? '')
      writeFileSync(item.path, body)
      return json(pick(refresh().get(item.id), true))
    }
    if (parts[0] !== 'drive' || parts[2] !== 'files') return error(404, 'notFound')
    const id = parts[3] && decodeURIComponent(parts[3])
    // revisions.update keepForever
    if (id && parts[4] === 'revisions' && method === 'PATCH') {
      const item = items.get(id)
      if (!item || decodeURIComponent(parts[5]) !== item.headRevisionId) return error(404, 'notFound', 'Revision not found')
      kept.set(id, [...(kept.get(id) || []), item.headRevisionId])
      return json({id: item.headRevisionId, keepForever: true})
    }
    if (!id) {
      // files.list con q="'<carpeta>' in parents and trashed=false"
      const q = url.searchParams.get('q') || ''
      const parent = q.match(/'([^']+)' in parents/)?.[1]
      const files = [...items.values()].filter(i => !parent || i.parents[0] === parent).map(i => pick(i, true))
      return json({files})
    }
    if (id === 'root') return json({id: 'root', name: 'Mi unidad', mimeType: FOLDER, parents: []})
    const item = items.get(id)
    if (!item) return error(404, 'notFound', 'File not found: ' + id)
    if (url.searchParams.get('alt') === 'media') {
      if (item.mimeType === FOLDER) return error(403, 'fileNotDownloadable')
      return new Response(readFileSync(item.path), {headers: {'Content-Type': item.mimeType}})
    }
    return json(pick(item, true))
  }
  return {
    handle,
    idOf: path => 'g' + statSync(join(root, path)).ino,
    pathOf: id => { const item = scan().get(id); return item && relative(root, item.path) },
    kept: id => kept.get(id) || [],
    requests: () => requests,
    resetRequests: () => { requests = [] },
  }
}

// Servidor HTTP para el navegador (solo desarrollo): VITE_GOOGLE_DRIVE_SIMULADO=http://127.0.0.1:<puerto>
if (process.argv[1] && import.meta.url === new URL('file://' + process.argv[1]).href) {
  const [dir, port = '8791'] = process.argv.slice(2)
  if (!dir || !existsSync(dir)) {
    console.error('Uso: node scripts/google-drive-simulado.mjs <carpeta> [puerto]')
    process.exit(1)
  }
  const origin = 'http://127.0.0.1:' + port
  const drive = createSimulatedDrive(dir, {origin})
  const cors = {'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'Authorization, Content-Type',
    'Access-Control-Allow-Methods': 'GET, PATCH, OPTIONS', 'Access-Control-Expose-Headers': 'Retry-After'}
  createServer(async (req, res) => {
    if (req.method === 'OPTIONS') { res.writeHead(204, cors); return res.end() }
    const chunks = []
    for await (const c of req) chunks.push(c)
    const body = chunks.length ? new Blob([Buffer.concat(chunks)]) : undefined
    const response = await drive.handle(origin + req.url, {method: req.method, body, headers: {Authorization: req.headers.authorization}})
    res.writeHead(response.status, {...cors, 'Content-Type': response.headers.get('Content-Type') || 'application/json'})
    res.end(Buffer.from(await response.arrayBuffer()))
  }).listen(Number(port), '127.0.0.1', () => console.log('Google Drive simulado en ' + origin + ' · carpeta ' + basename(dir) + ' · ' + dirname(dir)))
}
