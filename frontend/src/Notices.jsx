import React,{useEffect,useRef,useState} from 'react'
import {Bell,RefreshCw,ChevronLeft,ChevronRight,X,CheckCheck,FolderOpen,Radio,ScanSearch,CalendarClock,Globe,Mail} from 'lucide-react'
import {templates} from './projectData'
import {numberOf} from './caseReview'
import {interval,scan,relatedCase,solutions,originFor,inboxFor,markRead} from './monitor'
import {Alternatives} from './Cases'
import {addBatch,toggleIncident} from './incidents'
import './notices.css'

const clock=new Intl.DateTimeFormat('es-CL',{hour:'2-digit',minute:'2-digit',hourCycle:'h23'})
const stamp=new Intl.DateTimeFormat('es-CL',{day:'numeric',month:'short',hour:'2-digit',minute:'2-digit',hourCycle:'h23'})
export function useMonitor(projects,records,state,setState){
  const [screen,setScreen]=useState(null)
  const [scope,setScope]=useState(null)
  const [toast,setToast]=useState(null)
  const [message,setMessage]=useState('')
  const {notices,unread}=inboxFor(state.items,scope)
  function check(projectId=null){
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
    const timer=setTimeout(check,Math.max(0,interval-(Date.now()-state.checked)))
    return ()=>clearTimeout(timer)
  },[state,projects,records,scope])
  useEffect(()=>{
    const timer=setTimeout(()=>{setToast(null);setMessage('')},8500)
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
  return {screen,open,close,scope,notices,unread,resolve,simulate,checkProject:check,check:()=>check(scope),read,message,toast,dismiss:()=>setToast(null),state}
}

export function Alerts({monitor:m,projects,project}){
  const {unread}=inboxFor(m.state.items,project?.id)
  const toast=!project||m.toast?.project===project.id?m.toast:null
  return <div className="alerts">
    <button className="notice-bell" title="Notificaciones" aria-label={'Notificaciones'+(project?' de '+project.name:'')+', '+unread+' sin leer'} onClick={()=>m.open(null,project?.id??null)}>
      <Bell size={21}/>{unread>0&&<b>{unread}</b>}
    </button>
    {!m.screen&&toast&&<div className="notice-toast" role="status">
      <button onClick={()=>m.open(toast.id,project?.id??null)}><Bell size={21}/><span><small>{projects.find(p=>p.id===toast.project)?.name}</small><strong>{toast.title}</strong></span></button>
      <button onClick={m.dismiss} aria-label="Descartar aviso"><X size={17}/></button>
    </div>}
  </div>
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

export default function Notices({monitor:m,projects,records,act,openStudy}){
  const [onlyUnread,filter]=useState(false)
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
      <button className="projects-return" onClick={()=>event?m.open():m.close()}><ChevronLeft size={18}/>{event?'Notificaciones':'Volver'}</button>
      {project?<><ProjectThumb project={project}/><div><strong>{project.name}</strong><small>{project.location}</small></div></>:
        <span className="watching"><Radio size={18}/>Monitoreo de prueba · Cada minuto</span>}
      <button className="notice-exit" onClick={m.close} aria-label="Cerrar notificaciones"><X size={21}/></button>
    </div></header>
    <main className={'case-content '+(event?'case-page':'notice-all')}>
      <div className="case-heading">
        <h2 id="notice-title" ref={ref} tabIndex={-1}>{event?event.title:'Notificaciones'}</h2>
        {!event&&<button className="primary" disabled={busy} onClick={()=>{setBusy(true);m.check()}}>
          <RefreshCw size={16} className={busy?'checking':''}/>{busy?'Revisando…':'Revisar ahora'}</button>}
      </div>
      {!event?<><div className="notice-time" role="status">{busy?'Revisando las obras…':m.message||'Última revisión a las '+clock.format(m.state.checked)}</div>
        <div role="group" aria-label="Filtrar notificaciones" className="case-tabs">
          <button aria-pressed={!onlyUnread} onClick={()=>filter(false)}>Todas <span>{m.notices.length}</span></button>
          <button aria-pressed={onlyUnread} onClick={()=>filter(true)}>Sin leer <span>{m.unread}</span></button>
          {m.unread>0&&<button className="read-all" title={scope?'Marcar las de este proyecto como leídas':'Marcar todas como leídas'} aria-label={scope?'Marcar las de este proyecto como leídas':'Marcar todas como leídas'} onClick={()=>m.read()}><CheckCheck size={18}/><b>Marcar todas como leídas</b></button>}
        </div>
        {list.map(n=>{
          const p=projects.find(p=>p.id===n.project)
          if(!p)return null
          return <button key={n.id} className={'notice-row'+(n.read?'':' unread')} onClick={()=>m.open(n.id)}>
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
        <div className="notice-section impact"><CalendarClock size={21}/><div><h3>Cómo afecta a la obra</h3><p>{event.impact}</p></div></div>
        {event.resolvedAt&&<p className="notice-origin">Evento resuelto · Puedes reabrirlo desde Monitoreo.</p>}
        {(!event.caseId||event.resolvedAt)&&<button className="linked-case" onClick={()=>openStudy(event)}><FolderOpen size={18}/>{event.version?'Comparar versiones':!event.resolvedAt&&event.key==='access'?'Simular impacto en la oferta':'Ver en Monitoreo'}</button>}
        {!event.resolvedAt&&<><h3>Alternativas recomendadas</h3>
        <Alternatives description={event.description} options={solutions(event)} choose={option=>act(event,related,option)} disabled={related?.pending}/></>}
        {related&&<button className="linked-case" onClick={()=>act(event,related,null)}><FolderOpen size={18}/>Ver {numberOf(related.id)} · {related.pending?'En revisión':related.closed?'Cerrado':'Abierto'}</button>}
        {!event.resolvedAt&&!related&&<small className="notice-help">Elige una alternativa para editarla. Al evaluarla se creará un caso en esta obra.</small>}
      </section>}
    </main>
    <small className="case-note">Simulación local con datos de ejemplo · Solo mientras GroundZero está abierto</small>
  </div>
}
