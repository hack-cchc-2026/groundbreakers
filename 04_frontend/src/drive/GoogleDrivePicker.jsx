import React, {useEffect, useLayoutEffect, useRef, useState} from 'react'
import {downloadDriveFile, isExcelFile} from './download'
import {rememberToken} from './sync.js'
import './googleDrive.css'

const clientId = import.meta.env.VITE_GOOGLE_DRIVE_CLIENT_ID
const apiKey = import.meta.env.VITE_GOOGLE_DRIVE_API_KEY
const projectNumber = import.meta.env.VITE_GOOGLE_DRIVE_PROJECT_NUMBER
export const configured = Boolean(clientId && apiKey && projectNumber)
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

export default function GoogleDrivePicker({onImport, onBusy, disabled, onReconnect}) {
  const [ready, setReady] = useState(false)
  const [attempt, retry] = useState(0)
  const [status, setStatus] = useState('')
  const [errors, setErrors] = useState([])
  const current = useRef(null)
  const latestImport = useRef(onImport)
  useLayoutEffect(() => { latestImport.current = onImport }, [onImport])
  useEffect(() => {
    if (!configured) return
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
      const selections = result[Response.DOCUMENTS] || []
      const imported = []
      const failures = []
      for (const [index, item] of selections.entries()) {
        if (!active()) return
        const name = item[Document.NAME]
        setStatus(`Importando ${index + 1} de ${selections.length}…`)
        try {
          const file = await downloadDriveFile({
            id: item[Document.ID], name, mimeType: item[Document.MIME_TYPE],
          }, token, session.controller.signal)
          // Todo archivo de Drive conserva su fileId: lo usan la sincronización y la actualización aprobada.
          file.driveId = item[Document.ID]
          imported.push(file)
        } catch (error) {
          if (!active()) return
          failures.push(`${name}: ${error.message}`)
        }
      }
      if (!active()) return
      if (imported.length) {
        rememberToken(token)
        latestImport.current(imported)
      }
      finish(failures)
    }

    try {
      const oauth = window.google.accounts.oauth2
      oauth.initTokenClient({
        client_id: clientId,
        scope,
        error_callback: () => finish(['No se pudo abrir la autorización de Google. Comprueba que el navegador permite ventanas emergentes.']),
        callback: response => {
          if (!active()) return
          if (response.error || !response.access_token || !oauth.hasGrantedAllScopes(response, scope)) {
            return finish(['Autoriza el acceso a los archivos seleccionados para importar desde Drive.'])
          }
          try {
            const token = response.access_token
            if (onReconnect) {
              rememberToken(token)
              finish()
              onReconnect()
              return
            }
            const {PickerBuilder, DocsView, DocsViewMode, Feature} = window.google.picker
            session.picker = new PickerBuilder()
              .setAppId(projectNumber)
              .setDeveloperKey(apiKey)
              .setOAuthToken(token)
              .setOrigin(window.location.origin)
              .setLocale('es')
              .addView(new DocsView().setMode(DocsViewMode.LIST))
              .addView(new DocsView().setMode(DocsViewMode.LIST).setEnableDrives(true))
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
      {onReconnect ? 'Reconectar Google Drive' : 'Importar desde Google Drive'}
    </button>
    {status && <p role="status">{status}</p>}
    {errors.length > 0 && <ul role="alert">{errors.map((error, i) => <li key={i}>{error}</li>)}</ul>}
  </div>
}
