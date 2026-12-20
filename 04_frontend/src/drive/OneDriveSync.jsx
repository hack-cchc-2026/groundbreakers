import React, {useCallback, useEffect, useRef, useState} from 'react'
import {Cloud, RefreshCw, Link2Off, LogIn} from 'lucide-react'
import {evaluateDossier} from '../demo-api.js'
import {getFile, putFile} from '../deliveries/client.js'
import {sha256} from '../expediente.js'
import {date} from '../study/study.js'
import * as graph from './oneDriveGraph.js'
import {accessToken, configured, connect, connected, forgetSession, onAuthChange} from './oneDriveAuth.js'
import {POLL_SECONDS, apply, describeDocument, isLinked, linkFolder, linkedFolders, linkedRefs, observe, reconcile, unlink} from './oneDriveSync.js'
import OneDrivePicker from './OneDrivePicker'
import './onedrive.css'

const MAX_BACKOFF = 5 * 60 * 1000

function finalNotice(project, result, at) {
  const r = result.report
  const changed = r.campos.map(d => (d.archivo.match(/[A-Z]{2,5}-\d{2,3}/)?.[0] || d.archivo) + (d.revision ? ' ' + (d.revision_anterior || '?') + ' → ' + d.revision : '') +
    (Array.isArray(d.campos) && d.campos.length && typeof d.campos[0] === 'object' ? ' (' + d.campos.map(c => c.nombre.toLowerCase() + ' ' + c.antes + ' → ' + c.despues).join(', ') + ')' : ''))
  const parts = [
    'Cambió: ' + (changed.join('; ') || r.events.map(e => e.name).join(', ')) + '.',
    'Agentes ejecutados: ' + (r.agentes.join(', ') || 'ninguno, sin datos afectados') + '.',
    r.resueltos.length ? 'Resuelto: ' + r.resueltos.join('; ') + '.' : 'Sin casos resueltos.',
    r.nuevos.length ? 'Nuevo problema: ' + r.nuevos.join('; ') + '.' : 'Sin problemas nuevos.',
  ]
  return {id: 'onedrive-' + project.id + '-fin-' + at, project: project.id, expediente: true, time: at + 1, read: false,
    source: 'OneDrive · Control del expediente', title: 'Revisión terminada · ' + r.events.map(e => describeDocument(e.name)).join(', '),
    finding: parts.join(' '), impact: 'Estado del expediente: ' + r.estado + '.', description: parts.join(' ')}
}

/**
 * Monitoreo de OneDrive mientras la app está abierta. Una sola consulta a la vez para toda la cartera, espera
 * según Retry-After o con retroceso exponencial, y pausa por proyecto mientras haya cambios locales sin guardar.
 */
export function useOneDriveMonitor({latest, paused: isPaused, notify: send}) {
  // Referencias estables: el temporizador no se reinicia en cada render.
  const hooks = useRef({})
  hooks.current = {isPaused, send}
  const paused = useCallback(id => hooks.current.isPaused(id), [])
  const notify = useCallback(n => hooks.current.send?.(n), [])
  const [states, setStates] = useState({})
  const [, rerender] = useState(0)
  const running = useRef(false)
  const cursors = useRef({})
  const backoff = useRef({})
  const status = (id, value) => setStates(old => ({...old, [id]: {...old[id], ...value}}))
  useEffect(() => onAuthChange(() => rerender(n => n + 1)), [])

  const latestProject = id => latest.current.projects.find(p => p.id === id)

  // Consulta un proyecto. Devuelve {ok, changed, error} para que «Volver a evaluar» sepa si usa una copia anterior.
  const syncProject = useCallback(async (project, {force = false} = {}) => {
    const id = project.id
    if (!isLinked(project)) return {ok: true, changed: false}
    if (!force && (paused(id) || Date.now() < (backoff.current[id]?.until || 0))) return {ok: false, skipped: true}
    status(id, {phase: 'syncing', error: null})
    const controller = new AbortController()
    const signal = AbortSignal.any([controller.signal, AbortSignal.timeout(120000)])
    try {
      const token = await accessToken()
      const observation = await observe(project, {token, signal, cursors: cursors.current[id] || {}})
      const changes = reconcile(project, observation)
      if (!changes.length) {
        cursors.current[id] = {...cursors.current[id], ...observation.cursors}
        // OneDrive confirmó que las copias son las vigentes: la evaluación hecha con ellas deja de estar en duda.
        const actual = latestProject(id)?.expediente?.actual
        if (actual?.copiaLocal) latest.current.save({...latestProject(id), expediente: {...latestProject(id).expediente, actual: {...actual, copiaLocal: null, confirmadoAt: Date.now()}}})
        backoff.current[id] = null
        status(id, {phase: 'idle', checked: Date.now()})
        return {ok: true, changed: false}
      }
      const at = Date.now()
      const content = changes.filter(c => c.kind !== 'deleted' && c.kind !== 'renamed')
      if (content.length) notify({id: 'onedrive-' + id + '-inicio-' + at, project: id, expediente: true, time: at, read: false, source: 'OneDrive',
        title: 'Nueva versión en OneDrive · ' + content.map(c => describeDocument(c.item.name)).join(', '),
        finding: 'Se detectó una nueva versión del ' + content.map(c => describeDocument(c.item.name)).join(', ') + ' en OneDrive. GroundZero está revisando los documentos afectados.',
        impact: 'Se descargará la versión nueva y se compararán sus huellas antes de evaluar.', description: ''})
      status(id, {phase: 'analyzing'})
      const result = await apply(project, changes, {download: item => graph.downloadOneDriveFile(item, token, signal),
        store: putFile, getFile, evaluate: evaluateDossier, hashOf: async ref => sha256(await getFile(id, ref)), at})
      // Si la obra cambió durante la lectura, se descarta y se repite en la próxima consulta (los cursores no avanzan).
      if (latestProject(id)?.projectFiles !== project.projectFiles || (!force && paused(id))) {
        status(id, {phase: 'idle', error: 'La obra cambió durante la sincronización. Se repetirá en unos segundos.'})
        return {ok: false, error: 'La obra cambió durante la sincronización.'}
      }
      cursors.current[id] = {...cursors.current[id], ...observation.cursors}
      const folders = linkedFolders(result.project).map(f => ({...f, deltaLink: observation.cursors[f.folderId] ?? f.deltaLink}))
      const next = {...result.project, oneDrive: {...result.project.oneDrive, folders, lastSync: Date.now()}}
      if (result.changed) latest.current.save(next, result.version)
      const deleted = result.events.filter(e => e.kind === 'deleted')
      if (deleted.length) notify({id: 'onedrive-' + id + '-eliminado-' + at, project: id, expediente: true, time: at + 2, read: false, source: 'OneDrive',
        title: 'Eliminado en OneDrive · ' + deleted.map(e => e.name).join(', '),
        finding: 'Se conserva la última copia válida en GroundZero. Los casos no se cierran por un archivo eliminado.', impact: 'Revisa si el archivo se movió o se reemplazará.', description: ''})
      if (result.evaluated) notify(finalNotice(project, result, at))
      backoff.current[id] = null
      status(id, {phase: 'idle', checked: Date.now(), skipped: result.skipped})
      return {ok: true, changed: result.evaluated}
    } catch (error) {
      if (error.reconnect || error.expired) {
        if (error.expired) forgetSession()
        status(id, {phase: 'reconnect', error: 'Reconecta OneDrive para seguir sincronizando.'})
        return {ok: false, error: 'No hay una sesión de OneDrive activa.'}
      }
      const tries = (backoff.current[id]?.tries || 0) + 1
      const wait = error.retryAfter ? error.retryAfter * 1000 : Math.min(MAX_BACKOFF, POLL_SECONDS * 1000 * 2 ** tries)
      backoff.current[id] = {tries, until: Date.now() + wait}
      const message = error.throttled ? 'OneDrive pidió esperar ' + Math.round(wait / 1000) + ' s antes de volver a consultar.' :
        error instanceof TypeError ? 'No se pudo conectar con OneDrive. Se reintentará.' : error.message
      status(id, {phase: 'error', error: message})
      return {ok: false, error: message}
    }
  }, [latest, notify, paused])

  const syncNow = useCallback(async project => {
    while (running.current) await new Promise(r => setTimeout(r, 200))
    running.current = true
    try { return await syncProject(latestProject(project.id) || project, {force: true}) } finally { running.current = false }
  }, [syncProject])

  useEffect(() => {
    const tick = async () => {
      if (running.current || !connected()) return
      running.current = true
      try {
        for (const p of latest.current.projects) if (p.versions && isLinked(p)) await syncProject(p)
      } finally { running.current = false }
    }
    const timer = setInterval(tick, POLL_SECONDS * 1000)
    return () => clearInterval(timer)
  }, [syncProject, latest])

  const link = useCallback(async (project, folder) => {
    while (running.current) await new Promise(r => setTimeout(r, 200))
    running.current = true
    const id = project.id
    status(id, {phase: 'syncing', error: null})
    try {
      const token = await accessToken()
      const signal = AbortSignal.timeout(180000)
      const linked = await linkFolder(project, folder, {token, signal})
      status(id, {phase: 'analyzing'})
      const result = await apply(linked.project, linked.changes, {download: item => graph.downloadOneDriveFile(item, token, signal), store: putFile, getFile,
        evaluate: evaluateDossier, hashOf: async ref => sha256(await getFile(id, ref))})
      const next = {...result.project, oneDrive: {...result.project.oneDrive, lastSync: Date.now()}}
      latest.current.save(next, result.version)
      if (result.evaluated) notify(finalNotice(project, result, Date.now()))
      status(id, {phase: 'idle', checked: Date.now(), skipped: result.skipped})
    } catch (error) {
      status(id, {phase: error.reconnect ? 'reconnect' : 'error', error: error.message})
    } finally { running.current = false }
  }, [latest, notify])

  const stop = useCallback(project => {
    latest.current.save(unlink(latestProject(project.id) || project))
    delete cursors.current[project.id]
    status(project.id, {phase: 'idle', error: null})
  }, [latest])

  return {states, syncNow, link, unlink: stop, paused}
}

const labels = {syncing: ['Sincronizando cambios', 'blue'], analyzing: ['Analizando nueva versión', 'blue'], reconnect: ['Reconexión necesaria', 'amber'], error: ['Error de sincronización', 'red']}

// Indicador y acciones de OneDrive dentro del proyecto.
export function OneDrivePanel({project, oneDrive, disabled}) {
  const [busy, setBusy] = useState(false)
  if (!oneDrive || (!configured && !isLinked(project))) return null
  const state = oneDrive.states[project.id] || {}
  const linked = isLinked(project)
  const refs = linkedRefs(project)
  const removed = refs.filter(r => r.oneDrive.deletedAt)
  const folders = linkedFolders(project)
  const live = connected()
  const [label, tone] = labels[state.phase] || (!live ? (linked ? labels.reconnect : ['Sin conectar', 'blue']) : linked ? ['Monitoreo activo', 'green'] : ['OneDrive conectado', 'green'])
  const last = state.checked || project.oneDrive?.lastSync || Math.max(0, ...refs.map(r => r.oneDrive.syncedAt || 0)) || null
  const working = busy || disabled || state.phase === 'syncing' || state.phase === 'analyzing'
  const run = async task => { setBusy(true); try { await task() } finally { setBusy(false) } }
  return <section className="panel onedrive-sync" aria-labelledby={'onedrive-' + project.id}>
    <div className="intro-line">
      <h3 id={'onedrive-' + project.id}><Cloud size={18}/>OneDrive{graph.simulated ? ' simulado' : ''}</h3>
      <span className={'pill ' + tone} role="status">{label}</span>
    </div>
    <p>{linked ? <>{refs.length - removed.length} {refs.length - removed.length === 1 ? 'documento vinculado' : 'documentos vinculados'}
      {folders.length > 0 && <> · {folders.map(f => f.path || f.name).join(', ')} (con subcarpetas)</>}
      {' · '}Última sincronización: {last ? date(last) : 'pendiente'}{live && !state.phase?.match(/reconnect/) ? ' · Consulta cada ' + POLL_SECONDS + ' s' : ''}</> :
      'Vincula la carpeta del proyecto para que GroundZero detecte las versiones nuevas y vuelva a evaluar el expediente.'}</p>
    {removed.length > 0 && <p className="fix">Eliminado en OneDrive: {removed.map(r => r.name).join(', ')}. Se conserva la última copia y sus casos siguen abiertos hasta comprobar una solución.</p>}
    {state.error && <p className="bad" role="alert">{state.error}</p>}
    {state.skipped?.length > 0 && <p className="fix">Sin descargar por tamaño: {state.skipped.join(', ')}.</p>}
    {disabled && linked && <p className="fix">En pausa mientras haya cambios sin guardar.</p>}
    <div className="tools">
      {linked && live && <button className="soft" disabled={working} onClick={() => run(() => oneDrive.syncNow(project))}><RefreshCw size={15}/>Sincronizar ahora</button>}
      {configured && <OneDrivePicker mode="folder" disabled={working} onBusy={() => {}} onFolder={folder => run(() => oneDrive.link(project, folder))}
        label={folders.length ? 'Vincular otra carpeta' : 'Vincular carpeta'}/>}
      {configured && (!live || state.phase === 'reconnect') && <button className="soft" disabled={busy} onClick={() => run(async () => { await connect(); if (linked) await oneDrive.syncNow(project) })}><LogIn size={15}/>Reconectar OneDrive</button>}
      {linked && <button className="textlink" disabled={working} onClick={() => oneDrive.unlink(project)}><Link2Off size={15}/>Desvincular</button>}
    </div>
  </section>
}
