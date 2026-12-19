import React,{useEffect,useState} from 'react'
import {ArrowLeft,Boxes,CalendarDays,Check,ChevronRight,CloudRain,Coins,FileCheck2,HardHat,Plus,Radio,RefreshCw,RotateCcw,Truck,PencilRuler} from 'lucide-react'
import {samplesFor,incidentInfo,weekLabel,filterIncidents,busiestWeeks} from '../incidents'
import {solutions,relatedCase,originFor} from '../monitor'
import {Alternatives} from '../Cases'
import {noticeSource} from './provenance'
import './monitoring.css'

const icons={Logística:Truck, Costos:Coins, Clima:CloudRain, Suministros:Boxes, Permisos:FileCheck2, Diseño:PencilRuler, Recursos:HardHat}
function EventLabel({event}){
  const Icon=icons[event.category]||Radio
  return <div className="incident-label"><span><Icon size={17}/>{event.category}</span>
    {event.resolvedAt?<span className="pill green">Resuelto</span>:<span className={'pill '+(event.priority==='Alta'?'red':'amber')}>Prioridad {event.priority.toLowerCase()}</span>}
  </div>
}

export default function MonitorPanel({p,d,notices,monitor,items,selected,go,simulator,showCases,openNotice}){
  const [view,setView]=useState('active')
  const [category,setCategory]=useState('')
  const [week,setWeek]=useState(null)
  const [choices,setChoices]=useState(null)
  const [message,setMessage]=useState('')
  const events=notices.filter(n=>!n.version).map(n=>incidentInfo(n,d))
  const history=notices.filter(n=>n.version)
  const current=events.find(n=>n.id===selected||(selected==='access'&&n.key==='access'))
  useEffect(()=>{
    if(current&&!current.read)monitor.read(current.id,p.id)
  },[current?.id,current?.read,p.id])
  const back=<button className="textlink" onClick={()=>go('monitor')}><ArrowLeft size={16}/> Todos los eventos</button>
  const reset=(tab='active')=>{setView(tab);setCategory('');setWeek(null)}
  if(!current&&selected==='access')return <div className="monitor-panel">{back}<h2>Simulación de acceso de camiones</h2>{simulator}</div>
  if(current){
    const n=current,linked=relatedCase(n,p,{[p.id]:items}),origin=originFor(n)
    const launch=option=>showCases({viaMonitor:true,notice:n.id,caseId:linked?.id,option})
    const toggle=()=>{
      monitor.resolve(n.id,p.id)
      reset()
      setMessage(n.resolvedAt?'Evento reabierto.':'Evento marcado como resuelto. Puedes reabrirlo en Resueltos.')
      go('monitor')
    }
    return <div className="monitor-panel">
      {back}
      <section className="panel incident-detail">
        <EventLabel event={n}/>
        <h2>{n.title}</h2>
        <div className="incident-meta"><CalendarDays size={16}/>{weekLabel(n.weeks)}</div>
        <div className="incident-pair"><div><h3>Qué se detectó</h3><p>{n.finding}</p></div><div><h3>Cómo afecta al proyecto</h3><p>{n.impact}</p></div></div>
        <div className="incident-source"><strong>{origin.type==='case'?'Caso interno':'Fuente simulada'}</strong> · {origin?.sender?'Correo de '+origin.sender+' · Asunto · '+origin.subject:noticeSource(n)}</div>
        <div className="incident-actions">
          {linked?<button className="primary" onClick={()=>showCases({caseId:linked.id,viaMonitor:true,notice:n.id})}>Ver caso relacionado</button>:!n.resolvedAt&&<button className="primary" onClick={()=>launch({title:'Revisar hallazgo',detail:n.finding,draft:n.description})}><Plus size={16}/>Crear caso</button>}
          <button className="soft" onClick={toggle}>{n.resolvedAt?<RotateCcw size={16}/>:<Check size={16}/>}{n.resolvedAt?'Reabrir evento':'Marcar como resuelto'}</button>
        </div>
      </section>
      {n.key==='access'&&simulator}
      {!n.resolvedAt&&<section className="panel incident-options"><h2>Alternativas para este evento</h2>
        <Alternatives description={n.description} options={solutions(n)} choose={launch} disabled={linked?.pending}/>
      </section>}
    </div>
  }

  const available=samplesFor(p,true).filter(s=>!events.some(n=>n.id===s.id))
  const active=events.filter(n=>!n.resolvedAt).length
  const overlaps=busiestWeeks(events)
  const visible=filterIncidents(events,view,category,week)
  const check=()=>{
    const count=monitor.checkProject(p.id)
    setMessage(count?('Se detectaron '+count+' eventos nuevos.'):'Revisión completa. No hay eventos nuevos.')
    if(count)reset()
  }
  const simulate=()=>{
    const batch=available.filter(n=>choices.includes(n.id))
    monitor.simulate(batch)
    setChoices(null);reset()
    setMessage(batch.length===1?'Se incorporó un evento.':'Se incorporaron '+batch.length+' eventos en la misma revisión.')
  }
  return <div className="monitor-panel">
    <div className="incident-actions incident-strip">
      <span><Radio size={17}/>{p.stage===3?'Proyecto finalizado · Monitoreo detenido':'Revisión simulada cada minuto'}</span>
      {p.stage!==3&&<button className="soft" onClick={check}><RefreshCw size={15}/>Revisar ahora</button>}
      {!!available.length&&<button className="primary" onClick={()=>{setChoices(choices?null:[]);setMessage('')}} aria-expanded={!!choices}><Plus size={16}/>Simular eventos</button>}
    </div>
    {message&&<div className="incident-message" role="status">{message}</div>}
    {choices&&<section className="panel incident-picker">
      <h2>Simular una revisión</h2><p>Selecciona uno o varios eventos para agregarlos al mismo tiempo.</p>
      {available.map(n=><label key={n.id}><input type="checkbox" checked={choices.includes(n.id)} onChange={e=>setChoices(e.target.checked?[...choices,n.id]:choices.filter(id=>id!==n.id))}/>{n.title}</label>)}
      <div className="incident-actions"><button className="primary" disabled={!choices.length} onClick={simulate}>Agregar selección ({choices.length})</button><button className="soft" onClick={()=>setChoices(null)}>Cancelar</button></div>
    </section>}
    {!!overlaps.length&&<section className="panel incident-overlap">
      <h2><CalendarDays size={19}/> Semanas con eventos simultáneos</h2>
      <div className="incident-actions">{overlaps.map(([w,count])=><button key={w} aria-pressed={week===w} onClick={()=>{reset();setWeek(week===w?null:w)}}>Semana {w} · {count} eventos</button>)}</div>
      <p>Selecciona una semana para ver qué coincide. Los costos y plazos se evalúan por separado porque dos eventos pueden afectar la misma actividad.</p>
    </section>}
    <div className="incident-filters">
      <div>{[['active','Activos',active],['resolved','Resueltos',events.length-active],['all','Todos',events.length]].map(([id,title,total])=><button key={id} aria-pressed={view===id} onClick={()=>{setWeek(null);setView(id)}}>{title} ({total})</button>)}</div>
      <select aria-label="Categoría de evento" value={category} onChange={e=>setCategory(e.target.value)}><option value="">Todas las categorías</option>{[...new Set(events.map(n=>n.category))].sort().map(c=><option key={c}>{c}</option>)}</select>
      {(category||week)&&<button className="textlink" onClick={()=>reset(view)}>Limpiar filtros</button>}
    </div>
    <div className="incident-grid">{visible.map(n=><button className="incident-card" key={n.id} onClick={()=>go('monitor',n.id)}>
      <EventLabel event={n}/><strong>{n.title}</strong><span className="incident-impact">{n.impact}</span>
      <span className="incident-meta"><CalendarDays size={15}/>{weekLabel(n.weeks)}{!n.read&&<b>Nuevo</b>}<ChevronRight size={18}/></span>
    </button>)}</div>
    {!visible.length&&<div className="panel">{events.length?'No hay eventos que coincidan con esta selección.':'Sin eventos de monitoreo para este proyecto.'}</div>}
    {!!history.length&&<details className="panel incident-history"><summary>Historial de cambios del proyecto ({history.length})</summary>{history.map(n=><button key={n.id} onClick={()=>openNotice(n.id)}>{n.title}<ChevronRight size={16}/></button>)}</details>}
  </div>
}

