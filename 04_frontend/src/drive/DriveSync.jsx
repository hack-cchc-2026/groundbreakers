import React, {createContext, useContext, useCallback, useEffect, useLayoutEffect, useRef, useState} from 'react'
import {previewFiles,evaluateDossier} from '../demo-api.js'
import {reevaluate} from '../expediente.js'
import {putFile,getFile} from '../deliveries/client.js'
import {date, uf} from '../study/study.js'
import GoogleDrivePicker from './GoogleDrivePicker'
import {useDriveDocuments} from './DriveDocuments.jsx'
import {announce} from '../activity.js'
import {isExcelFile} from './download.js'
import {connected, DRIVE_POLL_SECONDS, pollBudgets, readBudget, rememberToken} from './sync.js'

const Sync = createContext(null)
const previewBudget = files => previewFiles(files, {contexto:'sincronizacion'})

export function DriveSync({projects, save, notify, children}) {
  const latest = useRef()
  const pending = useRef(new Map()).current
  const blocked = useRef(new Set()).current
  const paused = id => [...blocked].some(key=>key.id===id)
  const [states,setStates] = useState({})
  useLayoutEffect(()=>{ latest.current = {projects, save} })
  // Una sola cola para el presupuesto y los documentos: nunca dos sincronizaciones a la vez sobre una obra.
  const queue = useRef(Promise.resolve())
  const serial = useCallback(task => {
    const run = queue.current.then(task, task)
    queue.current = run.catch(()=>{})
    return run
  },[])
  const docs = useDriveDocuments({latest, paused, notify, serial})

  async function check(project, fileId = project.driveBudget?.file) {
    const id = project.id
    const ref = project.projectFiles?.find(f=>f.id===fileId && f.driveId)
    if (!ref || !project.versions || paused(id) || pending.has(id)) return
    const controller = new AbortController()
    pending.set(id, controller)
    const status = value=>setStates(old=>({...old,[id]:value}))
    status({busy:true})
    try {
      const signal = AbortSignal.any([controller.signal, AbortSignal.timeout(60000)])
      let next = await readBudget(project, ref, signal, previewBudget, putFile)
      // Una revisión nueva del Excel vuelve a evaluar el expediente; si falla, se guarda igual la sincronización.
      // Solo un original nuevo dispara la reevaluación; una revisión escrita por el agente no vuelve a evaluarse.
      if (next && next.projectFiles !== project.projectFiles) next = await reevaluate(next, {getFile, evaluate:evaluateDossier, motivo:{tipo:'drive', at:Date.now(), archivos:[ref.name]}}).catch(()=>next)
      signal.throwIfAborted()
      if (paused(id) || !latest.current.projects.includes(project)) {
        status({error:'La obra cambió durante la lectura. Vuelve a sincronizar.'})
        return
      }
      if (next) latest.current.save(next, next.versions !== project.versions ? next.versions.at(-1) : null)
      if (next && next.projectFiles !== project.projectFiles) announce({kind:'download', provider:'Google Drive', files:[ref.name]})
      status({checked:Date.now()})
    } catch (error) {
      if (!controller.signal.aborted) status({error:error instanceof TypeError ? 'Comprueba la conexión con Drive y la API de lectura.' : error.message})
    } finally {
      pending.delete(id)
    }
  }
  useEffect(()=>{
    const stop = pollBudgets(()=>{
      if (connected()) for (const p of latest.current.projects) if (p.driveBudget) serial(()=>check(latest.current.projects.find(x=>x.id===p.id) || p))
    })
    return ()=>{
      stop()
      rememberToken(null)
      for (const controller of pending.values()) controller.abort()
    }
  },[])
  function unlink(project) {
    save({...project, driveBudget:null})
    setStates(old=>({...old,[project.id]:null}))
  }
  return <Sync.Provider value={{states,check,unlink,blocked,docs}}>{children}</Sync.Provider>
}

export function useDriveDocs() { return useContext(Sync)?.docs }

// No remontar el editor ni el expediente mientras hay cambios sin guardar.
export function usePauseDrive(id, pause) {
  const {blocked} = useContext(Sync)
  useLayoutEffect(()=>{
    if (!pause) return
    const key = {id}
    blocked.add(key)
    return ()=>blocked.delete(key)
  },[id,pause,blocked])
}

export function BudgetSync({project, disabled}) {
  const {states, check, unlink} = useContext(Sync)
  const [connecting,setConnecting] = useState(false)
  const onBusy = useCallback(value=>setConnecting(value),[])
  const files = project.projectFiles?.filter(f=>f.driveId && isExcelFile(f.name)) || []
  if (!files.length) return null
  const link = project.driveBudget
  const state = states[project.id] || {}
  const busy = disabled || connecting || state.busy
  const active = files.find(f=>f.id===link?.file)
  return <section className="panel">
    <h3>Presupuesto de Google Drive</h3>
    <p>Mientras la app esté abierta, GroundZero consulta Drive cada {DRIVE_POLL_SECONDS} segundos para actualizar el presupuesto de la ficha y el costo base de B en UF.</p>
    {active && <p><strong>{active.name} · {uf(project.ficha.campos.presupuesto_total_uf.valor)}</strong><br/>
      Revisión {link.version} · Última consulta {date(state.checked || link.at)}</p>}
    <div className="tools">
      {!connected() ? <GoogleDrivePicker disabled={busy} onBusy={onBusy} onReconnect={()=>active && check(project)}/> :
        active ? <button className="soft" disabled={busy} onClick={()=>check(project)}>Sincronizar ahora</button> :
        files.map(f=><button key={f.id} className="soft" disabled={busy} onClick={()=>check(project,f.id)}>Vincular {f.name}</button>)}
      {active && <button className="textlink" disabled={busy} onClick={()=>unlink(project)}>Desvincular</button>}
    </div>
    {state.busy && <p role="status">Consultando Drive…</p>}
    {state.error && <p role="alert" className="bad">{state.error}</p>}
    {disabled && <p>Termina de editar la ficha o los archivos para continuar.</p>}
    {!connected() && <p>Sincronización en pausa. Reconecta tu cuenta de Google.</p>}
  </section>
}
