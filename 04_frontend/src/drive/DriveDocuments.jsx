import React, {useCallback, useEffect, useRef, useState} from 'react'
import {RefreshCw, Link2Off} from 'lucide-react'
import {evaluateDossier} from '../demo-api.js'
import {getFile, putFile} from '../deliveries/client.js'
import {sha256} from '../expediente.js'
import {date} from '../study/study.js'
import {downloadDriveFile} from './download.js'
import {listChanges, simulated, startPageToken} from './googleApi.js'
import {connected, currentToken, onTokenChange, rememberToken} from './sync.js'
import {DOC_POLL_SECONDS, apply, detectionNotice, finalNotice, isLinked, linkOf, linkSelection, linkedFolders, linkedRefs, observe, reconcile, unlink} from './googleSync.js'
import GoogleDrivePicker, {configured} from './GoogleDrivePicker'
import {discover, discoveryPlan, startDiscovery} from './discovery.js'
import {announce} from '../activity.js'

const downloaded = result => result.events.filter(e => ['modified', 'replaced', 'added'].includes(e.kind)).map(e => e.name)
const tellDownload = result => { const files = downloaded(result); if (files.length) announce({kind: 'download', provider: 'Google Drive', files}) }

const MAX_BACKOFF = 5 * 60 * 1000
const FULL_EVERY = 12 // además de la Changes API, una revisión completa cada 12 ciclos (~1 min) cubre lo que no informe

/**
 * Monitoreo de los documentos del expediente en Google Drive mientras la app está abierta. Una consulta a la
 * Changes API por ciclo para toda la cartera; solo se piden metadatos y se descarga lo que cambió. Las operaciones
 * pasan por la misma cola que el presupuesto (serial), así nunca hay dos sincronizaciones a la vez sobre una obra.
 */
export function useDriveDocuments({latest, paused: isPaused, notify: send, serial}) {
  const hooks = useRef({})
  hooks.current = {isPaused, send}
  const paused = useCallback(id => hooks.current.isPaused(id), [])
  const notify = useCallback(n => n && hooks.current.send?.(n), [])
  const [states, setStates] = useState({})
  const [, rerender] = useState(0)
  const status = useCallback((id, value) => setStates(old => ({...old, [id]: {...old[id], ...value}})), [])
  // Solo en la memoria de esta pestaña y por proyecto. Nunca se serializa el permiso.
  const discovery = useRef(new Map()).current
  const stopDiscovery = useCallback((id, message = null) => {
    discovery.get(id)?.abort.abort()
    discovery.delete(id)
    status(id, {watch: null, watchError: message, duplicates: []})
  }, [discovery, status])
  const cursor = useRef(null), ticks = useRef(0), backoff = useRef({tries: 0, until: 0}), needsFull = useRef(new Set())
  const latestProject = useCallback(id => latest.current.projects.find(p => p.id === id), [latest])
  useEffect(() => onTokenChange(() => {
    // Sin permiso se pierde el registro de cambios: al reconectar se hace una revisión completa.
    if (!connected()) {
      cursor.current = null
      for (const id of discovery.keys()) stopDiscovery(id)
    }
    rerender(n => n + 1)
  }), [discovery, stopDiscovery])
  useEffect(() => () => {
    for (const session of discovery.values()) session.abort.abort()
    discovery.clear()
  }, [discovery])

  const deps = (id, token, signal, at) => ({download: meta => downloadDriveFile(meta, token, signal), store: putFile, getFile,
    evaluate: evaluateDossier, hashOf: async ref => sha256(await getFile(id, ref)), at})

  // Revisa una obra (completa o con los cambios del ciclo). Devuelve {ok, changed, error}.
  const process = useCallback(async (project, {token, signal, feed = null, force = false}) => {
    const id = project.id
    if (!feed) status(id, {phase: 'syncing', error: null})
    try {
      const observation = await observe(project, {token, signal, feed})
      const session = discovery.get(id)
      if (session) {
        try {
          const duplicates = await discover(session, project, observation, AbortSignal.any([signal, session.abort.signal]))
          status(id, {duplicates, watchError: null})
        } catch (error) {
          if (session.abort.signal.aborted) return {ok: false}
          if (error.throttled) throw error
          if (error.expired || error.forbidden) stopDiscovery(id, 'Renueva la lectura automática para detectar archivos nuevos.')
          else status(id, {watchError: 'No se pudieron buscar archivos nuevos. Se reintentará.'})
        }
      }
      const changes = reconcile(project, observation)
      const foldersChanged = JSON.stringify(observation.folders) !== JSON.stringify(linkedFolders(project))
      if (!changes.length) {
        const current = latestProject(id)
        const actual = current?.expediente?.actual
        // Drive confirmó que las copias son las vigentes: la evaluación hecha con ellas deja de estar en duda.
        if (current && (actual?.copiaLocal || (foldersChanged && current.projectFiles === project.projectFiles)))
          latest.current.save({...current, googleDrive: {...current.googleDrive, folders: observation.folders},
            expediente: actual?.copiaLocal ? {...current.expediente, actual: {...actual, copiaLocal: null, confirmadoAt: Date.now()}} : current.expediente})
        status(id, {phase: 'idle', checked: Date.now(), error: null})
        return {ok: true, changed: false}
      }
      const at = Date.now()
      notify(detectionNotice(project, changes, at))
      status(id, {phase: changes.some(c => ['modified', 'replaced', 'added'].includes(c.kind)) ? 'analyzing' : 'syncing', error: null})
      const dependencies = deps(id, token, signal, at)
      if (session) {
        const download = dependencies.download
        dependencies.download = async meta => {
          if (!observation.autoIds?.has(meta.id)) return download(meta)
          try { return await downloadDriveFile(meta, session.token, AbortSignal.any([signal, session.abort.signal])) }
          catch (error) {
            if (error.expired) {
              stopDiscovery(id, 'Renueva la lectura automática para detectar archivos nuevos.')
              throw new Error('Se interrumpió la descarga del archivo nuevo.')
            }
            throw error
          }
        }
      }
      const result = await apply({...project, googleDrive: {...project.googleDrive, folders: observation.folders}}, changes, dependencies)
      // Si la obra cambió durante la lectura, se descarta y se repite completa en el próximo ciclo.
      if (latestProject(id)?.projectFiles !== project.projectFiles || (!force && paused(id))) {
        status(id, {phase: 'idle', error: 'La obra cambió durante la sincronización. Se repetirá en unos segundos.'})
        return {ok: false, error: 'La obra cambió durante la sincronización.'}
      }
      const next = {...result.project, googleDrive: {...result.project.googleDrive, lastSync: Date.now()}}
      const actual = next.expediente?.actual
      if (actual?.copiaLocal) next.expediente = {...next.expediente, actual: {...actual, copiaLocal: null, confirmadoAt: Date.now()}}
      latest.current.save(next, result.version)
      tellDownload(result)
      const deleted = result.events.filter(e => e.kind === 'deleted')
      if (deleted.length) notify({id: 'gdrive-' + id + '-eliminado-' + at, project: id, expediente: true, time: at + 2, read: false, source: 'Google Drive',
        title: 'Eliminado en Google Drive · ' + deleted.map(e => e.name).join(', '),
        finding: 'Se conserva la última copia válida en GroundZero. Los casos no se cierran por un archivo eliminado.',
        impact: 'Si el archivo se vuelve a subir con el mismo nombre en su carpeta, GroundZero lo reconoce.', description: ''})
      if (result.evaluated) notify(finalNotice(project, result, at))
      status(id, {phase: 'idle', checked: Date.now(), skipped: result.skipped, error: null})
      return {ok: true, changed: result.evaluated}
    } catch (error) {
      if (error.expired) {
        rememberToken(null)
        status(id, {phase: 'reconnect', error: 'La autorización de Google Drive venció. Reconecta Google Drive.'})
        return {ok: false, error: 'No hay una sesión de Google Drive activa.'}
      }
      if (error.throttled) throw error
      const message = error instanceof TypeError ? 'No se pudo conectar con Google Drive. Se reintentará.' : error.message
      status(id, {phase: 'error', error: message})
      return {ok: false, error: message}
    }
  }, [latest, latestProject, notify, paused, status, discovery, stopDiscovery])

  const throttle = useCallback(error => {
    const tries = backoff.current.tries + 1
    const wait = error.retryAfter ? error.retryAfter * 1000 : Math.min(MAX_BACKOFF, DOC_POLL_SECONDS * 1000 * 2 ** tries)
    backoff.current = {tries, until: Date.now() + wait}
    for (const p of latest.current.projects) if (isLinked(p)) status(p.id, {phase: 'error', error: 'Google Drive pidió esperar ' + Math.round(wait / 1000) + ' s antes de volver a consultar.'})
  }, [latest, status])

  // Un ciclo del monitor.
  const tick = useCallback(async () => {
    const token = currentToken()
    if (!token || Date.now() < backoff.current.until) return
    const projects = latest.current.projects.filter(p => p.versions && isLinked(p))
    if (!projects.length) return
    const signal = AbortSignal.timeout(180000)
    try {
      let feed = null, nextCursor = null
      if (!cursor.current) nextCursor = await startPageToken(token, signal)
      else ({changes: feed, cursor: nextCursor} = await listChanges(cursor.current, token, signal))
      ticks.current++
      const fullDue = !cursor.current || ticks.current % FULL_EVERY === 0
      for (const p of projects) {
        const project = latestProject(p.id)
        if (!project) continue
        if (paused(project.id)) { needsFull.current.add(project.id); continue }
        const full = fullDue || needsFull.current.has(project.id)
        if (!full && !feed.length && !discovery.has(project.id)) { status(project.id, {checked: Date.now()}); continue }
        const result = await process(project, {token, signal, feed: full ? null : feed})
        if (result.ok) needsFull.current.delete(project.id)
        else needsFull.current.add(project.id)
        if (!currentToken()) return
      }
      cursor.current = nextCursor
      backoff.current = {tries: 0, until: 0}
    } catch (error) {
      if (error.expired) { rememberToken(null); return }
      if (error.status === 400 || error.status === 410) { cursor.current = null; return }
      if (error.throttled) return throttle(error)
      const tries = backoff.current.tries + 1
      backoff.current = {tries, until: Date.now() + Math.min(MAX_BACKOFF, DOC_POLL_SECONDS * 1000 * 2 ** tries)}
      const message = error instanceof TypeError ? 'No se pudo conectar con Google Drive. Se reintentará.' : error.message
      for (const p of projects) status(p.id, {phase: 'error', error: message})
    }
  }, [latest, latestProject, paused, process, status, throttle, discovery])

  useEffect(() => {
    const timer = setInterval(() => { if (connected()) serial(tick).catch(() => {}) }, DOC_POLL_SECONDS * 1000)
    return () => clearInterval(timer)
  }, [serial, tick])

  // «Sincronizar ahora» y «Volver a evaluar»: revisión completa de la obra, fuera de turno pero en la misma cola.
  const syncNow = useCallback(project => serial(async () => {
    const token = currentToken()
    if (!token) {
      status(project.id, {phase: 'reconnect'})
      return {ok: false, error: 'No hay una sesión de Google Drive activa.'}
    }
    try {
      const signal = AbortSignal.timeout(180000)
      if (!cursor.current) cursor.current = await startPageToken(token, signal)
      const result = await process(latestProject(project.id) || project, {token, signal, force: true})
      if (result.ok) needsFull.current.delete(project.id)
      return result
    } catch (error) {
      if (error.throttled) throttle(error)
      else status(project.id, {phase: 'error', error: error.message})
      return {ok: false, error: error.message}
    }
  }), [latestProject, process, serial, status, throttle])

  const enable = useCallback(async (id, token) => {
    const project = latestProject(id)
    if (!project || !connected()) return
    try {
      const plan = discoveryPlan(linkedFolders(project), linkedRefs(project))
      const session = await startDiscovery(plan, token, AbortSignal.timeout(30000))
      if (!connected() || latestProject(id)?.projectFiles !== project.projectFiles)
        throw new Error('Cambió la selección de archivos. Vuelve a activar la lectura.')
      discovery.set(id, {...session, abort: new AbortController()})
      status(id, {watch: session.label, watchError: null})
      await syncNow(project)
    } catch (error) { stopDiscovery(id, error.message) }
  }, [latestProject, discovery, stopDiscovery, status, syncNow])

  // Vincular archivos o carpetas elegidos en el selector a una obra existente.
  const link = useCallback((project, picked) => serial(async () => {
    const id = project.id
    const token = currentToken()
    status(id, {phase: 'syncing', error: null, empty: null})
    try {
      const signal = AbortSignal.timeout(180000)
      const current = latestProject(id) || project
      const linked = await linkSelection(current, picked, {token, signal})
      const at = Date.now()
      if (linked.changes.some(c => c.kind === 'added')) status(id, {phase: 'analyzing'})
      const result = await apply(linked.project, linked.changes, deps(id, token, signal, at))
      const next = {...result.project, googleDrive: {...result.project.googleDrive, lastSync: Date.now()}}
      latest.current.save(next, result.version)
      tellDownload(result)
      if (result.evaluated) notify(finalNotice(current, result, at))
      needsFull.current.delete(id)
      status(id, {phase: 'idle', checked: Date.now(), skipped: result.skipped, empty: linked.empty})
    } catch (error) {
      if (error.expired) rememberToken(null)
      status(id, {phase: error.expired ? 'reconnect' : 'error', error: error.message})
    }
  }), [latest, latestProject, notify, serial, status])

  const stop = useCallback(project => {
    stopDiscovery(project.id)
    latest.current.save(unlink(latestProject(project.id) || project))
    needsFull.current.delete(project.id)
    status(project.id, {phase: 'idle', error: null, empty: null})
  }, [latest, latestProject, status, stopDiscovery])

  // Tras reconectar: revisión completa de todas las obras vinculadas.
  const resume = useCallback(() => { cursor.current = null; for (const p of latest.current.projects) if (isLinked(p)) needsFull.current.add(p.id); serial(tick).catch(() => {}) }, [latest, serial, tick])

  return {states, syncNow, link, unlink: stop, resume, enable, disable: stopDiscovery}
}

const labels = {syncing: ['Sincronizando cambios', 'blue'], analyzing: ['Agentes analizando nueva versión', 'blue'], reconnect: ['Reconexión necesaria', 'amber'], error: ['Error de sincronización', 'red']}

// Indicador y acciones de Google Drive dentro del proyecto.
export function DrivePanel({project, docs, disabled}) {
  const [busy, setBusy] = useState(false)
  const onBusy = useCallback(value => setBusy(value), [])
  if (!docs || (!configured && !isLinked(project))) return null
  const state = docs.states[project.id] || {}
  const linked = isLinked(project)
  const refs = linkedRefs(project)
  const removed = refs.filter(r => r.drive?.deletedAt)
  const pending = refs.filter(r => linkOf(r).legacy)
  const folders = linkedFolders(project)
  const plan = discoveryPlan(folders, refs)
  const live = connected()
  const [label, tone] = labels[state.phase] || (!live ? (linked ? labels.reconnect : ['Sin conectar', 'blue']) : linked ? ['Monitoreo activo', 'green'] : ['Google Drive conectado', 'green'])
  const last = state.checked || project.googleDrive?.lastSync || Math.max(0, ...refs.map(r => r.drive?.syncedAt || 0)) || null
  const working = busy || disabled || state.phase === 'syncing' || state.phase === 'analyzing'
  const run = async task => { setBusy(true); try { await task() } finally { setBusy(false) } }
  return <section className="panel drive-docs" aria-labelledby={'drive-docs-' + project.id}>
    <div className="intro-line">
      <h3 id={'drive-docs-' + project.id}><img src="/google-drive.png" alt="" width="18" height="18"/>Google Drive{simulated ? ' simulado' : ''}</h3>
      <span className={'pill ' + tone} role="status">{label}</span>
    </div>
    <p>{linked ? <>{live ? 'Conectado · ' : ''}{refs.length - removed.length} {refs.length - removed.length === 1 ? 'documento vinculado' : 'documentos vinculados'}
      {folders.length > 0 && <> · {folders.map(f => f.name).join(', ')} (con subcarpetas)</>}
      {' · '}Última sincronización: {last ? date(last) : 'pendiente'}{live && state.phase !== 'reconnect' ? ' · Consulta cada ' + DOC_POLL_SECONDS + ' s' : ''}</> :
      'Vincula los documentos o la carpeta del proyecto para que GroundZero detecte sus versiones nuevas y vuelva a evaluar el expediente.'}</p>
    {linked && configured && <div className="drive-watch">
      {state.watch && live ? <>
        <strong>Ingreso automático activo</strong>
        <p>PDF y Excel de {state.watch}. Se revisan mientras esta pestaña tenga autorización.</p>
        <button className="textlink" disabled={working} onClick={() => docs.disable(project.id)}>Pausar ingreso automático</button>
      </> : <>
        <strong>{folders.length ? 'Carpetas con acceso limitado' : 'Solo archivos vinculados'}</strong>
        {plan ? <>
          <p>Para incorporar y evaluar nuevos PDF y Excel, activa la lectura de {plan.label}.</p>
          <p>Google pide permiso de lectura de todo Drive. GroundZero limita la búsqueda a esta selección y envía los documentos coincidentes al evaluador. El permiso se usa en esta pestaña hasta que venza o lo pauses.</p>
          {live && <GoogleDrivePicker disabled={working} onBusy={onBusy} label="Activar ingreso automático"
            onDiscover={token => run(() => docs.enable(project.id, token))}/>}
        </> : <p>Vincula una carpeta exclusiva del proyecto para incorporar archivos nuevos.</p>}
        {refs.some(r => r.drive?.autoRead) && <p>Las copias incorporadas automáticamente se conservan sin buscar nuevas revisiones hasta reactivar la lectura.</p>}
      </>}
      {state.watchError && <p role="alert" className="fix">{state.watchError}</p>}
      {!!state.duplicates?.length && <p className="fix">Hay nombres repetidos. Revisa en Drive antes de importar {state.duplicates.join(', ')}.</p>}
    </div>}
    {pending.length > 0 && <p className="fix">Pendiente de confirmar con Drive: {pending.map(r => r.name).join(', ')}. Se confirma en la próxima sincronización.</p>}
    {removed.length > 0 && <p className="fix">Eliminado en Google Drive: {removed.map(r => r.name).join(', ')}. Se conserva la última copia y sus casos siguen abiertos hasta comprobar una solución.</p>}
    {state.empty?.length > 0 && <p className="fix">GroundZero no ve archivos PDF o Excel en {state.empty.join(', ')}. Con el permiso de Drive solo se leen los archivos elegidos: si los tiene, elígelos directamente.</p>}
    {state.error && <p className="bad" role="alert">{state.error}</p>}
    {state.skipped?.length > 0 && <p className="fix">Sin descargar por tamaño (más de 50 MB): {state.skipped.join(', ')}.</p>}
    {disabled && linked && <p className="fix">En pausa mientras haya cambios sin guardar.</p>}
    <div className="tools">
      {linked && live && <button className="soft" disabled={working} onClick={() => run(() => docs.syncNow(project))}><RefreshCw size={15}/>Sincronizar ahora</button>}
      {configured && <GoogleDrivePicker mode="link" disabled={working} onBusy={onBusy} onPick={picked => run(() => docs.link(project, picked))}
        label={linked ? 'Vincular más documentos o carpetas' : 'Vincular carpeta o documentos'}/>}
      {configured && linked && (!live || state.phase === 'reconnect') && <GoogleDrivePicker disabled={busy} onBusy={onBusy} onReconnect={() => docs.resume()}/>}
      {linked && <button className="textlink" disabled={working} onClick={() => docs.unlink(project)}><Link2Off size={15}/>Desvincular</button>}
    </div>
  </section>
}
