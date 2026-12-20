import React,{useCallback,useEffect,useRef,useState} from 'react'
import {Bell,RefreshCw,ChevronLeft,ChevronRight,X,CheckCheck,FolderOpen,Radio,ScanSearch,CalendarClock,Globe,Mail} from 'lucide-react'
import {templates} from './projectData'
import {numberOf} from './caseReview'
import {interval,scan,relatedCase,solutions,originFor,inboxFor,markRead,caseEvents} from './monitor'
import {Alternatives} from './Cases'
import {addBatch,toggleIncident} from './incidents'
import {useLive} from './live/LiveContext.js'
import {AgentNote} from './live/Activity.jsx'
import {prefersReducedMotion,useInk} from './live/Motion.jsx'
import * as workspaceApi from './live/client.js'
import './notices.css'

const clock=new Intl.DateTimeFormat('es-CL',{hour:'2-digit',minute:'2-digit',hourCycle:'h23'})
const stamp=new Intl.DateTimeFormat('es-CL',{day:'numeric',month:'short',hour:'2-digit',minute:'2-digit',hourCycle:'h23'})
const toastDuration=8500
const toastGrace=3000
const toastExitFallback=280

export function useMonitor(projects,records,state,setState,live=null){
  const [screen,setScreen]=useState(null)
  const [scope,setScope]=useState(null)
  const [toasts,setToasts]=useState([])
  const held=useRef(false)
  const hold=useCallback(value=>{
    if(held.current===value)return
    held.current=value
    const now=performance.now()
    setToasts(prev=>prev.map(t=>{
      if(t.removeAt)return t
      const remaining=value?Math.max(0,t.expiresAt-now):Math.max(toastGrace,t.remaining)
      return {...t,remaining,expiresAt:value?null:now+remaining}
    }))
  },[])
  function setToast(notice){
    if(!notice){
      held.current=false
      setToasts([])
      return
    }
    const toast={...notice,remaining:toastDuration,expiresAt:held.current?null:performance.now()+toastDuration}
    setToasts(prev=>[toast,...prev.filter(t=>t.id!==toast.id)].slice(0,3))
  }
  function dismiss(id){
    const removeAt=performance.now()+toastExitFallback
    const immediate=prefersReducedMotion()
    setToasts(prev=>immediate?prev.filter(t=>t.id!==id):prev.map(t=>t.id===id&&!t.removeAt?{...t,removeAt}:t))
  }
  function remove(id){
    setToasts(prev=>prev.filter(t=>t.id!==id||!t.removeAt))
  }
  useEffect(()=>{
    const next=Math.min(...toasts.map(t=>t.removeAt??t.expiresAt??Infinity))
    if(!Number.isFinite(next))return
    const timer=setTimeout(()=>{
      const now=performance.now()
      const immediate=prefersReducedMotion()
      setToasts(prev=>prev.flatMap(t=>{
        if(t.removeAt)return t.removeAt<=now?[]:[t]
        if(t.expiresAt==null||t.expiresAt>now)return [t]
        return immediate?[]:[{...t,removeAt:now+toastExitFallback}]
      }))
    },Math.max(0,Math.ceil(next-performance.now())))
    return ()=>clearTimeout(timer)
  },[toasts])
  const [message,setMessage]=useState('')
  const {notices,unread}=inboxFor(state.items,scope)
  function check(projectId=null){
    if(live){
      // Con la API, el agente lee la bandeja; las alertas de los casos se siguen armando aquí.
      setState(prev=>addBatch(prev,caseEvents(projectId==null?projects:projects.filter(p=>p.id===projectId),records)))
      setMessage('El agente está revisando la bandeja…')
      workspaceApi.check(projectId).then(r=>setMessage(r.released?'El agente está leyendo un aviso nuevo…':'No quedan avisos nuevos en la bandeja.'))
        .catch(()=>setMessage('No se pudo consultar la bandeja de la API.'))
      return null
    }
    const next=scan(state,projectId==null?projects:projects.filter(p=>p.id===projectId),records)
    const count=next.items.length-state.items.length
    setState(next)
    const current=next.items.slice(0,count).filter(n=>scope==null||n.project===scope)
    if(current.length)setToast(current[0])
    setMessage(!current.length?'Sin cambios desde la última revisión.':current.length===1?'Se encontró un nuevo aviso.':current.length+' avisos nuevos.')
    return count
  }
  // Populate old browser sessions and newly created projects without resetting existing alerts.
  const activeIds=projects.filter(p=>p.stage!==3).map(p=>p.id).join('|')
  useEffect(()=>{
    if(live)return
    const now=Date.now()
    setState(prev=>{
      const next=scan(prev,projects,{},now)
      return next.items===prev.items?prev:next
    })
  },[activeIds])
  function simulate(entries){
    setState(prev=>addBatch(prev,entries))
  }
  function resolve(id,projectId){
    setState(prev=>({...prev,items:toggleIncident(prev.items,projectId,id)}))
  }
  useEffect(()=>{
    if(live)return
    const timer=setTimeout(check,Math.max(0,interval-(Date.now()-state.checked)))
    return ()=>clearTimeout(timer)
  },[state,projects,records,scope])
  // Un aviso que el agente terminó de leer (llega por SSE).
  function arrive(notice){
    if(state.items.some(n=>n.id===notice.id))return
    setState(prev=>addBatch(prev,[notice]))
    if(scope==null||scope===notice.project)setToast({...notice,read:false})
    setMessage('El agente publicó un aviso nuevo.')
  }
  function simulateProject(projectId){
    return workspaceApi.simulate(projectId).then(r=>r.released.length)
  }
  useEffect(()=>{
    const timer=setTimeout(()=>setMessage(''),8500)
    return ()=>clearTimeout(timer)
  },[state.checked])
  function read(id,projectId=scope){
    setState(prev=>({...prev,items:markRead(prev.items,projectId,id)}))
  }
  function open(id,projectId=scope){
    setToast(null)
    if(projectId!==scope)setMessage('')
    setScope(projectId)
    if(id)read(id,projectId)
    setScreen(id||'list')
  }
  function close(){setScreen(null);setToast(null);setScope(null);setMessage('')}
  return {screen,open,close,scope,notices,unread,resolve,simulate,simulateProject,arrive,live:!!live,checkProject:check,check:()=>check(scope),read,message,toast:toasts[0]||null,toasts,hold,dismiss,remove,state}
}

export function Alerts({monitor:m,projects,project,act}){
  const {unread}=inboxFor(m.state.items,project?.id)
  const toasts=m.toasts.filter(t=>!project||t.project===project.id)
  const showToasts=!m.screen&&toasts.length>0
  const projectId=project?.id
  const {hold}=m
  useEffect(()=>{
    if(showToasts)return ()=>hold(false)
  },[showToasts,projectId,hold])
  return <div className="alerts">
    <button className="notice-bell" title="Notificaciones" aria-label={'Notificaciones'+(project?' de '+project.name:'')+', '+unread+' sin leer'} onClick={()=>m.open(null,project?.id??null)}>
      <BellIcon unread={unread}/>{unread>0&&<b key={unread} className="count-pop">{unread}</b>}
    </button>
    {showToasts&&<div className="notice-toasts" onMouseEnter={()=>hold(true)}
      onMouseLeave={e=>{if(!e.currentTarget.contains(document.activeElement))hold(false)}}
      onFocus={()=>hold(true)}
      onBlur={e=>{if(!e.currentTarget.contains(e.relatedTarget)&&!e.currentTarget.matches(':hover'))hold(false)}}>
      {toasts.map(toast=><div className={'notice-toast'+(toast.removeAt?' leaving':'')} key={toast.id}
        onAnimationEnd={e=>{if(e.target===e.currentTarget&&e.animationName==='toastOut')m.remove(toast.id)}}>
        <div className="notice-toast-main">
          <button onClick={()=>m.open(toast.id,project?.id??null)}><Bell size={21}/><span role="status"><small>{projects.find(p=>p.id===toast.project)?.name}{toast.priority?' · Prioridad '+toast.priority.toLowerCase():''}</small><strong>{toast.title}</strong></span></button>
          <button onClick={()=>m.dismiss(toast.id)} aria-label="Descartar aviso"><X size={17}/></button>
        </div>
        {toast.caseId==null&&<div className="notice-toast-actions">
          <button onClick={()=>{m.dismiss(toast.id);m.open(toast.id,project?.id??null)}}>Ver alternativas</button>
          {act&&<button className="strong" onClick={()=>{m.dismiss(toast.id);act(toast,null,{title:'Revisar hallazgo',detail:toast.finding,draft:toast.description})}}>Evaluar como caso</button>}
        </div>}
        <i key={toast.expiresAt??'paused'} aria-hidden="true" className={'toast-progress'+(toast.expiresAt?' running':'')}
          style={{'--toast-fill':toast.remaining/toastDuration,'--toast-time':toast.remaining+'ms'}}/>
      </div>)}
    </div>}
  </div>
}

function BellIcon({unread}){
  const [ring,setRing]=useState(0)
  const previous=useRef(unread)
  useEffect(()=>{
    if(unread>previous.current)setRing(value=>value+1)
    previous.current=unread
  },[unread])
  return <span className={'bell-icon'+(ring?' ringing':'')} key={ring}><Bell size={21}/></span>
}

export function NoticeSource({notice,compact=false}){
  const origin=originFor(notice)
  const web=origin.type==='web'
  const email=origin.type==='email'
  const Icon=web?Globe:email?Mail:FolderOpen
  const label=web?'Página web':email?'Correo electrónico':origin.type==='case'?'Caso interno':'Fuente'
  if(compact)return <span className="source-preview">
    <Icon size={15} aria-hidden="true"/>
    <span>{email?'Correo de '+origin.sender+' · '+origin.subject:web?origin.url:origin.label}</span>
  </span>
  return <section className="notice-section notice-source">
    <Icon size={21} aria-hidden="true"/>
    <div>
      <h3>{label}</h3>
      {email?<dl>
        <div><dt>Remitente</dt><dd>{origin.sender}</dd></div>
        <div><dt>Asunto</dt><dd>{origin.subject}</dd></div>
      </dl>:<p>{web?origin.url:origin.label}</p>}
    </div>
  </section>
}

function ProjectThumb({project}){
  const cover=templates[project.cover||project.model]
  return <img className="notice-cover" src={cover.image} style={{background:cover.bg}} alt=""/>
}

// Pegar un correo o publicación: entra a la bandeja y el agente lo lee como cualquier otro aviso.
function PasteNotice({projects,scope}){
  const live=useLive()
  const [open,setOpen]=useState(false)
  const [project,setProject]=useState(scope||projects.find(p=>p.stage!==3)?.id||'')
  const [text,setText]=useState('')
  const [status,setStatus]=useState('')
  if(!live)return null
  if(!open)return <button className="soft" onClick={()=>setOpen(true)}><Mail size={16}/>Pegar un aviso</button>
  return <form className="paste-notice" onSubmit={e=>{
    e.preventDefault();setStatus('Enviando a la bandeja…')
    workspaceApi.paste({project_id:project,texto:text.trim()}).then(()=>{setText('');setStatus('El agente está leyendo el aviso. Aparecerá en esta lista.')})
      .catch(error=>setStatus(error.message))
  }}>
    <label>Obra<select value={project} onChange={e=>setProject(e.target.value)}>
      {projects.filter(p=>p.stage!==3&&p.source==='api').map(p=><option key={p.id} value={p.id}>{p.name}</option>)}</select></label>
    <label>Texto del correo o la publicación<textarea rows={4} minLength={20} maxLength={2000} required value={text} onChange={e=>setText(e.target.value)}
      placeholder="Ej. El proveedor informa que la entrega de cerámicas demora 12 días y el programa reserva 9 días en la semana 5."/></label>
    {live.mode==='replay'&&<small>Modo replay: solo los avisos grabados tienen lectura del agente. Un texto nuevo queda pendiente de revisión.</small>}
    <div className="tools"><button className="primary" disabled={text.trim().length<20}>Enviar a la bandeja</button>
      <button type="button" className="soft" onClick={()=>{setOpen(false);setStatus('')}}>Cancelar</button></div>
    {status&&<small role="status">{status}</small>}
  </form>
}

export default function Notices({monitor:m,projects,records,act,openStudy,close}){
  const live=useLive()
  const [onlyUnread,filter]=useState(false)
  const tabs=useInk()
  const [busy,setBusy]=useState(false)
  const ref=useRef(null)
  const scope=projects.find(p=>p.id===m.scope)
  const event=m.notices.find(n=>n.id===m.screen)
  const project=scope||(event&&projects.find(p=>p.id===event.project))
  const related=event&&relatedCase(event,project,records)
  const list=m.notices.filter(n=>!onlyUnread||!n.read)
  useEffect(()=>{
    ref.current.closest('dialog').scrollTop=0
    ref.current.focus({preventScroll:true})
  },[m.screen])
  useEffect(()=>{
    if(!busy)return
    const timer=setTimeout(()=>setBusy(false),750)
    return ()=>clearTimeout(timer)
  },[busy])
  return <div className="case-body notices">
    <header className="case-top"><div className="case-project">
      <button className="projects-return" onClick={()=>event?m.open():close()}><ChevronLeft size={18}/>{event?'Notificaciones':'Volver'}</button>
      {project?<><ProjectThumb project={project}/><div><strong>{project.name}</strong><small>{project.location}</small></div></>:
        <span className="watching"><Radio size={18}/>{live?'Bandeja vigilada por el agente'+(live.feed?.seconds?' · un aviso cada '+live.feed.seconds+' s':''):'Monitoreo de prueba · Cada minuto'}</span>}
      <button className="notice-exit" onClick={close} aria-label="Cerrar notificaciones"><X size={21}/></button>
    </div></header>
    <main className={'case-content '+(event?'case-page':'notice-all')}>
      <div className="case-heading" key={m.screen}>
        <h2 id="notice-title" ref={ref} tabIndex={-1}>{event?event.title:'Notificaciones'}</h2>
        {!event&&<button className="primary" disabled={busy} onClick={()=>{setBusy(true);m.check()}}>
          <RefreshCw size={16} className={busy?'checking':''}/>{busy?'Revisando…':'Revisar ahora'}</button>}
      </div>
      {!event?<><div className="notice-time" role="status">{busy?'Revisando las obras…':m.message||'Última revisión a las '+clock.format(m.state.checked)}</div>
        <PasteNotice projects={projects} scope={m.scope}/>
        <div role="group" aria-label="Filtrar notificaciones" className="case-tabs" ref={tabs}>
          <button aria-pressed={!onlyUnread} onClick={()=>filter(false)}>Todas <span>{m.notices.length}</span></button>
          <button aria-pressed={onlyUnread} onClick={()=>filter(true)}>Sin leer <span>{m.unread}</span></button>
          {m.unread>0&&<button className="read-all" title={scope?'Marcar las de este proyecto como leídas':'Marcar todas como leídas'} aria-label={scope?'Marcar las de este proyecto como leídas':'Marcar todas como leídas'} onClick={()=>m.read()}><CheckCheck size={18}/><b>Marcar todas como leídas</b></button>}
        </div>
        {list.map((n,index)=>{
          const p=projects.find(p=>p.id===n.project)
          if(!p)return null
          return <button key={n.id} className={'notice-row'+(n.read?'':' unread')} style={{'--i':Math.min(index,5)}} onClick={()=>m.open(n.id)}>
            <ProjectThumb project={p}/>
            <span className="notice-info">
              <small>{p.name}</small>
              <strong>{!n.read&&<i aria-label="Sin leer"/>}{n.title}{n.resolvedAt?' · Resuelto':''}</strong>
              <NoticeSource notice={n} compact/>
            </span>
            <time dateTime={new Date(n.time).toISOString()}>{stamp.format(n.time)}</time>
            <ChevronRight size={18}/>
          </button>
        })}
        {!list.length&&<div className="no-cases"><Bell size={32}/><p>{onlyUnread?'Estás al día':'Sin notificaciones'}</p></div>}
      </>:<section className="case-report">
        <p className="notice-origin">{event.caseId==null&&event.source+' · '}{stamp.format(event.time)}</p>
        <NoticeSource notice={event}/>
        <div className="notice-section"><ScanSearch size={21}/><div><h3>Qué encontró el agente</h3><p>{event.finding}</p></div></div>
        <div className="notice-section impact"><CalendarClock size={21}/><div><h3>Cómo afecta a la obra</h3><p>{event.impact}</p>
          <AgentNote agent={event.agent} prefix="Leído por"/></div></div>
        {event.raw&&<details className="notice-raw"><summary>Aviso original</summary><p>{event.raw}</p></details>}
        {event.resolvedAt&&<p className="notice-origin">Evento resuelto · Puedes reabrirlo desde Casos.</p>}
        {(!event.caseId||event.resolvedAt)&&<button className="linked-case" onClick={()=>openStudy(event)}><FolderOpen size={18}/>{event.expediente?'Abrir el proyecto':event.version?'Comparar versiones':!event.resolvedAt&&event.key==='access'?'Simular impacto en la oferta':'Ver en Monitoreo'}</button>}
        {!event.resolvedAt&&!event.expediente&&<><h3>Alternativas recomendadas</h3>
        <Alternatives description={event.description} options={solutions(event)} choose={option=>act(event,related,option)} disabled={related?.pending}/></>}
        {related&&<button className="linked-case" onClick={()=>act(event,related,null)}><FolderOpen size={18}/>Ver {numberOf(related.id)} · {related.pending?'En revisión':related.closed?'Cerrado':'Abierto'}</button>}
        {!event.resolvedAt&&!related&&<small className="notice-help">Elige una alternativa para editarla. Al evaluarla se creará un caso en esta obra.</small>}
      </section>}
    </main>
    <small className="case-note">{live?'Avisos leídos por el agente · Datos simulados':'Simulación local con datos de ejemplo · Solo mientras GroundZero está abierto'}</small>
  </div>
}
