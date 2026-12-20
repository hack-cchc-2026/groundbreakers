import React, {useEffect, useLayoutEffect, useRef, useState} from 'react'
import {downloadOneDriveFile, listOneDriveFiles, linkFor, simulated} from './oneDriveGraph'
import {configured, connect, prepareAuth} from './oneDriveAuth'
import './onedrive.css'

// mode="files" importa archivos; mode="folder" vincula la carpeta abierta (con sus subcarpetas) al proyecto.
export default function OneDrivePicker({onImport, onFolder, onBusy, disabled, mode = 'files', label}) {
  const dialog = useRef(null)
  const session = useRef(null)
  const latestImport = useRef(onImport)
  const [app, setApp] = useState(null)
  const [attempt, retry] = useState(0)
  const [errors, setErrors] = useState([])
  const [folders, setFolders] = useState([])
  const [page, setPage] = useState({items: [], next: null})
  const [selected, setSelected] = useState(new Map())
  const [status, setStatus] = useState('')
  const [folderError, setFolderError] = useState('')
  useLayoutEffect(() => { latestImport.current = onImport }, [onImport])

  useEffect(() => {
    if (!configured) return
    if (simulated) { setApp({simulated: true}); return }
    let active = true
    prepareAuth().then(ready => {
      if (active) setApp(ready)
    }).catch(() => {
      if (active) setErrors(['No se pudo preparar el acceso a OneDrive. Vuelve a intentar.'])
    })
    return () => { active = false }
  }, [attempt])
  useEffect(() => () => {
    session.current?.controller.abort()
    session.current = null
  }, [])

  function finish(failures = []) {
    session.current?.controller.abort()
    session.current = null
    dialog.current.close()
    setStatus('')
    setErrors(failures)
    onBusy(false)
  }

  async function browse(active, path, next) {
    setFolderError('')
    setStatus('Cargando archivos…')
    try {
      const result = await listOneDriveFiles(path.at(-1)?.id, next, active.token, active.controller.signal)
      if (session.current !== active) return
      setFolders(path)
      setPage(previous => ({...result, items: next ? [...previous.items, ...result.items] : result.items}))
    } catch (error) {
      if (session.current === active) setFolderError(error.message)
    } finally {
      if (session.current === active) setStatus('')
    }
  }

  async function open() {
    setErrors([])
    if (!app) {
      retry(attempt + 1)
      return
    }
    if (session.current) return
    const active = {controller: new AbortController()}
    session.current = active
    onBusy(true)
    setStatus('Conectando con OneDrive…')
    try {
      const token = await connect()
      if (session.current !== active) return
      active.token = token
      setFolders([])
      setPage({items: [], next: null})
      setSelected(new Map())
      dialog.current.showModal()
      await browse(active, [], null)
    } catch (error) {
      if (session.current !== active) return
      finish(error.errorCode === 'user_cancelled' ? [] : ['No se pudo autorizar OneDrive. Comprueba el acceso de la cuenta y vuelve a intentar.'])
    }
  }

  async function download() {
    const active = session.current
    const imported = []
    const failures = []
    setFolderError('')
    for (const item of selected.values()) {
      if (session.current !== active) return
      setStatus(`Importando ${imported.length + failures.length + 1} de ${selected.size}…`)
      try {
        imported.push(await downloadOneDriveFile(item, active.token, active.controller.signal))
      } catch (error) {
        if (session.current !== active) return
        failures.push(`${item.name}: ${error.message}`)
      }
    }
    if (session.current !== active) return
    if (imported.length) latestImport.current(imported)
    finish(failures)
  }

  function linkFolder() {
    const folder = folders.at(-1)
    if (!folder) return
    onFolder?.(linkFor(folder, {folderId: folder.id, kind: 'folder'}))
    finish()
  }

  if (!configured) return null
  return <div>
    <button type="button" className="soft" disabled={disabled || Boolean(status) || (!app && !errors.length)} onClick={open}>
      {label || (mode === 'folder' ? 'Vincular carpeta' : 'Importar desde OneDrive')}
    </button>
    {status && !dialog.current?.open && <p role="status">{status}</p>}
    {errors.length > 0 && <ul role="alert">{errors.map((error, i) => <li key={i}>{error}</li>)}</ul>}
    <dialog className="onedrive-picker" aria-label="Seleccionar archivos de OneDrive" ref={dialog}
      onCancel={event => {event.preventDefault(); event.stopPropagation(); finish()}}>
      <h3>{mode === 'folder' ? 'Carpeta del proyecto en OneDrive' : 'Archivos de OneDrive'}</h3>
      <p>{['Mis archivos', ...folders.map(folder => folder.name)].join(' / ')}</p>
      {folders.length > 0 && <button type="button" className="soft" disabled={Boolean(status)}
        onClick={() => browse(session.current, folders.slice(0, -1), null)}>Subir un nivel</button>}
      <ul>
        {page.items.map(item => <li key={item.id}>
          {item.folder ? <button type="button" className="textlink" disabled={Boolean(status)}
            onClick={() => browse(session.current, [...folders, item], null)}>{item.name} /</button> :
            mode === 'folder' ? <span className="onedrive-file">{item.name}</span> :
            <label><input type="checkbox" disabled={Boolean(status)} checked={selected.has(item.id)} onChange={event => {
              const updated = new Map(selected)
              if (event.target.checked) updated.set(item.id, item)
              else updated.delete(item.id)
              setSelected(updated)
            }}/>{item.name}</label>}
        </li>)}
      </ul>
      {!page.items.length && !status && !folderError && <p>Esta carpeta está vacía.</p>}
      {page.next && <button type="button" className="soft" disabled={Boolean(status)}
        onClick={() => browse(session.current, folders, page.next)}>Mostrar más archivos</button>}
      {status && <p role="status">{status}</p>}
      {folderError && <p role="alert">{folderError}</p>}
      <div className="onedrive-actions">
        <button type="button" className="soft" onClick={() => finish()}>Cancelar</button>
        {mode === 'folder' ? <button type="button" className="primary" disabled={!folders.length || Boolean(status)} onClick={linkFolder}>
          {folders.length ? 'Vincular «' + folders.at(-1).name + '» y sus subcarpetas' : 'Abre la carpeta del proyecto'}
        </button> : <button type="button" className="primary" disabled={!selected.size || Boolean(status)} onClick={download}>
          Importar {selected.size || ''} {selected.size === 1 ? 'archivo' : 'archivos'}
        </button>}
      </div>
    </dialog>
  </div>
}
