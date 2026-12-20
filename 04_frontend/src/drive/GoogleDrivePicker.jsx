import React, {useEffect, useLayoutEffect, useRef, useState} from 'react'
import {downloadDriveFile} from './download'
import {readScope} from './discovery.js'
import {rememberToken} from './sync.js'
import {FOLDER, fileMeta, linkFor, listChildren, simulated, walkFolder} from './googleApi.js'
import {readable} from '../expediente.js'
import {announce} from '../activity.js'
import './googleDrive.css'

const clientId = import.meta.env.VITE_GOOGLE_DRIVE_CLIENT_ID
const apiKey = import.meta.env.VITE_GOOGLE_DRIVE_API_KEY
const projectNumber = import.meta.env.VITE_GOOGLE_DRIVE_PROJECT_NUMBER
export const configured = simulated || Boolean(clientId && apiKey && projectNumber)
const scope = 'https://www.googleapis.com/auth/drive.file'
let libraries

function loadScript(src) {
  return new Promise((resolve, reject) => {
    const script = document.createElement('script')
    const timer = setTimeout(fail, 15000)
    function fail() {
      clearTimeout(timer)
      script.remove()
      reject(new Error('No se pudo cargar Google Drive.'))
    }
    script.src = src
    script.async = true
    script.onload = () => { clearTimeout(timer); resolve() }
    script.onerror = fail
    document.head.append(script)
  })
}

function loadLibraries() {
  libraries ??= Promise.all([
    window.google?.accounts?.oauth2 || loadScript('https://accounts.google.com/gsi/client'),
    window.gapi || loadScript('https://apis.google.com/js/api.js'),
  ]).then(() => new Promise((resolve, reject) => {
    window.gapi.load('picker', {callback: resolve, onerror: reject, ontimeout: reject, timeout: 15000})
  })).catch(error => {
    libraries = undefined
    throw error
  })
  return libraries
}

// Modos: importar (descarga los archivos, también los de una carpeta), vincular (mode="link": devuelve lo elegido sin
// descargar, para asociarlo a un proyecto existente) y reconectar (onReconnect: solo renueva el permiso).
export default function GoogleDrivePicker({onImport, onPick, onBusy, disabled, onReconnect, onDiscover, mode = 'import', label}) {
  const [simulatedOpen, setSimulatedOpen] = useState(null)
  const [ready, setReady] = useState(false)
  const [attempt, retry] = useState(0)
  const [status, setStatus] = useState('')
  const [errors, setErrors] = useState([])
  const current = useRef(null)
  const latestImport = useRef(onImport)
  const latestPick = useRef(onPick)
  useLayoutEffect(() => { latestImport.current = onImport; latestPick.current = onPick }, [onImport, onPick])
  useEffect(() => {
    if (!configured) return
    if (simulated) { setReady(true); return }
    let active = true
    loadLibraries().then(() => {
      if (active) setReady(true)
    }).catch(() => {
      if (active) setErrors(['No se pudo cargar Google Drive. Comprueba la conexión y vuelve a intentar.'])
    })
    return () => { active = false }
  }, [attempt])
  useEffect(() => () => {
    const session = current.current
    current.current = null
    session?.controller.abort()
    session?.picker?.dispose()
    onBusy(false)
  }, [onBusy])

  function open(event) {
    if (!ready) {
      setErrors([])
      retry(attempt + 1)
      return
    }
    if (current.current) return
    const button = event.currentTarget
    const dialog = button.closest('dialog:modal')
    const session = {controller: new AbortController()}
    current.current = session
    const active = () => current.current === session
    setErrors([])
    setStatus('Conectando con Google Drive…')
    onBusy(true)

    function closePicker() {
      session.picker?.dispose()
      session.picker = null
      if (dialog?.isConnected && !dialog.open && session.scroll !== undefined) {
        dialog.showModal()
        dialog.scrollTop = session.scroll
        button.focus({preventScroll: true})
      }
    }

    function finish(errors = []) {
      if (!active()) return
      current.current = null
      closePicker()
      setErrors(errors)
      setStatus('')
      onBusy(false)
    }

    async function select(result, token) {
      if (!active()) return
      const {Action, Response, Document} = window.google.picker
      const action = result[Response.ACTION]
      if (action === Action.CANCEL) return finish()
      if (action === Action.ERROR) return finish(['Google Drive no pudo abrir el selector.'])
      if (action !== Action.PICKED || session.downloading) return
      session.downloading = true
      closePicker()
      const selections = (result[Response.DOCUMENTS] || []).map(item => ({id: item[Document.ID], name: item[Document.NAME], mimeType: item[Document.MIME_TYPE]}))
      await deliver(selections, token)
    }

    async function deliver(selections, token) {
      if (mode === 'link') {
        rememberToken(token)
        finish()
        if (selections.length) latestPick.current?.(selections)
        return
      }
      const signal = session.controller.signal
      // Una carpeta elegida aporta sus archivos legibles, también los de sus subcarpetas.
      const entries = [], failures = []
      for (const item of selections) {
        if (item.mimeType !== FOLDER) { entries.push({item, folder: null}); continue }
        try {
          setStatus('Leyendo la carpeta ' + item.name + '…')
          const files = (await walkFolder(item.id, token, signal)).files.filter(f => readable(f.name))
          if (!files.length) failures.push(`${item.name}: GroundZero no ve archivos PDF o Excel en esta carpeta. Si los tiene, elígelos directamente: con el permiso de Drive solo se leen los archivos elegidos.`)
          entries.push(...files.map(f => ({item: f, folder: item})))
        } catch (error) {
          if (!active()) return
          failures.push(`${item.name}: ${error.message}`)
        }
      }
      const imported = []
      for (const [index, {item, folder}] of entries.entries()) {
        if (!active()) return
        setStatus(`Importando ${index + 1} de ${entries.length}…`)
        try {
          const meta = await fileMeta(item.id, token, signal)
          if (meta.missing) throw new Error('Drive no encontró el archivo.')
          const file = await downloadDriveFile({id: item.id, name: meta.name || item.name, mimeType: meta.mimeType || item.mimeType}, token, signal)
          // Todo archivo de Drive conserva su fileId y su revisión: los usan el monitoreo y la actualización aprobada.
          file.driveId = item.id
          file.drive = linkFor(meta, {folderId: folder?.id ?? null, folderName: folder?.name ?? null})
          imported.push(file)
        } catch (error) {
          if (!active()) return
          failures.push(`${item.name}: ${error.message}`)
        }
      }
      if (!active()) return
      if (imported.length) {
        rememberToken(token)
        announce({kind: 'download', provider: 'Google Drive', files: imported.map(f => f.name)})
        latestImport.current(imported)
      }
      finish(failures)
    }
    session.deliver = deliver

    if (simulated) {
      if (onDiscover) { finish(); onDiscover('simulado'); return }
      // Google Drive simulado (solo desarrollo): selector propio sobre las rutas de Drive API del simulador.
      if (onReconnect) { rememberToken('simulado'); finish(); onReconnect(); return }
      setStatus('Selecciona los archivos en Google Drive simulado.')
      setSimulatedOpen({close: picked => picked ? (session.downloading = true, deliver(picked, 'simulado')) : finish()})
      return
    }

    try {
      const oauth = window.google.accounts.oauth2
      oauth.initTokenClient({
        client_id: clientId,
        scope: onDiscover ? readScope : scope,
        include_granted_scopes: false,
        error_callback: () => finish(['No se pudo abrir la autorización de Google. Comprueba que el navegador permite ventanas emergentes.']),
        callback: response => {
          if (!active()) return
          if (response.error || !response.access_token || !oauth.hasGrantedAllScopes(response, onDiscover ? readScope : scope)) {
            return finish([onDiscover ? 'Lectura automática sin activar. Puedes seguir vinculando archivos individuales.' : 'Autoriza el acceso a los archivos seleccionados para importar desde Drive.'])
          }
          try {
            const token = response.access_token
            if (onDiscover) { finish(); onDiscover(token); return }
            if (onReconnect) {
              rememberToken(token)
              finish()
              onReconnect()
              return
            }
            const {PickerBuilder, DocsView, DocsViewMode, Feature} = window.google.picker
            const folders = new DocsView().setMode(DocsViewMode.LIST).setIncludeFolders(true).setSelectFolderEnabled(true)
            session.picker = new PickerBuilder()
              .setAppId(projectNumber)
              .setDeveloperKey(apiKey)
              .setOAuthToken(token)
              .setOrigin(window.location.origin)
              .setLocale('es')
              .addView(folders)
              .addView(new DocsView().setMode(DocsViewMode.LIST).setIncludeFolders(true).setSelectFolderEnabled(true).setEnableDrives(true))
              .enableFeature(Feature.MULTISELECT_ENABLED)
              .setCallback(result => select(result, token))
              .build()
            // Picker se monta fuera del diálogo nativo y necesita recibir el foco.
            if (dialog) {
              session.scroll = dialog.scrollTop
              dialog.close()
            }
            setStatus('Selecciona los archivos en Google Drive.')
            session.picker.setVisible(true)
          } catch {
            finish(['Google Drive no pudo abrir el selector.'])
          }
        },
      }).requestAccessToken()
    } catch {
      finish(['No se pudo iniciar la autorización de Google Drive.'])
    }
  }

  if (!configured) return null
  return <div className="google-drive-picker">
    <button type="button" className="soft google-drive-button" disabled={disabled || Boolean(status) || (!ready && !errors.length)} onClick={open}>
      <img src="/google-drive.png" alt="" width="20" height="20" />
      {label || (onReconnect ? 'Reconectar Google Drive' : 'Importar desde Google Drive')}
    </button>
    {simulatedOpen && <SimulatedChooser mode={mode} onClose={picked => { const s = simulatedOpen; setSimulatedOpen(null); s.close(picked) }}/>}
    {status && <p role="status">{status}</p>}
    {errors.length > 0 && <ul role="alert">{errors.map((error, i) => <li key={i}>{error}</li>)}</ul>}
  </div>
}

// Selector del Google Drive simulado: navega carpetas con files.list y permite elegir archivos o carpetas.
function SimulatedChooser({mode, onClose}) {
  const [path, setPath] = useState([{id: 'root', name: 'Mi unidad'}])
  const [items, setItems] = useState(null)
  const [chosen, setChosen] = useState(new Map())
  const [error, setError] = useState('')
  const ref = useRef(null)
  const here = path.at(-1)
  useEffect(() => { ref.current?.showModal?.() }, [])
  useEffect(() => {
    let active = true
    setItems(null)
    listChildren(here.id, 'simulado').then(list => active && setItems(list.sort((a, b) => (b.mimeType === FOLDER) - (a.mimeType === FOLDER) || a.name.localeCompare(b.name))),
      e => active && setError(e.message))
    return () => { active = false }
  }, [here.id])
  const toggle = item => setChosen(old => { const next = new Map(old); next.has(item.id) ? next.delete(item.id) : next.set(item.id, item); return next })
  return <dialog ref={ref} className="google-drive-simulated" aria-label="Google Drive simulado" onCancel={e => { e.preventDefault(); onClose(null) }}>
    <h3>Google Drive simulado</h3>
    <p className="crumbs">{path.map((f, i) => <button key={f.id} type="button" className="textlink" onClick={() => setPath(path.slice(0, i + 1))}>{f.name}</button>)}</p>
    {error && <p role="alert">{error}</p>}
    {!items ? <p role="status">Cargando…</p> : <ul>{items.map(item => <li key={item.id}>
      <label><input type="checkbox" checked={chosen.has(item.id)} onChange={() => toggle(item)}/>{item.mimeType === FOLDER ? '📁 ' : ''}{item.name}</label>
      {item.mimeType === FOLDER && <button type="button" className="textlink" onClick={() => setPath([...path, item])}>Abrir</button>}
    </li>)}</ul>}
    <div className="tools">
      <button type="button" className="primary" disabled={!chosen.size} onClick={() => onClose([...chosen.values()].map(({id, name, mimeType}) => ({id, name, mimeType})))}>
        {mode === 'link' ? 'Vincular' : 'Importar'} {chosen.size || ''}</button>
      <button type="button" className="soft" onClick={() => onClose(null)}>Cancelar</button>
    </div>
  </dialog>
}
