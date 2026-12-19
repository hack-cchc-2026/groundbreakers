import React,{useEffect,useState} from 'react'
import {ArrowLeft,Boxes,CalendarDays,Check,ChevronRight,CloudRain,Coins,FileCheck2,HardHat,Plus,Radio,RefreshCw,RotateCcw,Truck,PencilRuler} from 'lucide-react'
import {samplesFor,incidentInfo,weekLabel,filterIncidents,busiestWeeks} from '../incidents'
import {solutions,relatedCase,originFor} from '../monitor'
import {Alternatives} from '../Cases'
import {noticeSource} from './provenance'
import {AgentNote} from '../live/Activity.jsx'
import './monitoring.css'

const icons={Logística:Truck, Costos:Coins, Clima:CloudRain, Suministros:Boxes, Permisos:FileCheck2, Diseño:PencilRuler, Recursos:HardHat}
function EventLabel({event}){
  const Icon=icons[event.category]||Radio
  return <div className="incident-label"><span><Icon size={17}/>{event.category}</span>
    {event.resolvedAt?<span className="pill green">Resuelto</span>:<span className={'pill '+(event.priority==='Alta'?'red':'amber')}>Prioridad {event.priority.toLowerCase()}</span>}
  </div>
}

// Monitoring alerts live inside Casos. Unlinked alerts appear as rows in the
// case list and open this detail view; alerts tied to a case stay under it.
export default function MonitorPanel({p,d,monitor,items,selected,go,simulator,showCases,notices}){
  const events=notices.filter(n=>!n.version).map(n=>incidentInfo(n,d))
  const current=events.find(n=>n.id===selected||(selected==='access'&&n.key==='access'))
  useEffect(()=>{
    if(current&&!current.read)monitor.read(current.id,p.id)
  },[current?.id,current?.read,p.id])
  const back=<button className="textlink" onClick={()=>go('cases')}><ArrowLeft size={16}/> Casos</button>
  if(!current&&selected==='access')return <div className="monitor-panel">{back}<h2>Simulación de acceso de camiones</h2>{simulator}</div>
  if(!current)return <div className="monitor-panel">{back}<div className="panel">Esta alerta ya no está disponible.</div></div>
  const n=current,linked=relatedCase(n,p,{[p.id]:items}),origin=originFor(n)
  const launch=option=>showCases({viaMonitor:true,notice:n.id,caseId:linked?.id,option})
  const toggle=()=>{
    monitor.resolve(n.id,p.id)
    go('cases')
  }
  return <div className="monitor-panel">
    {back}
    <section className="panel incident-detail">
      <EventLabel event={n}/>
      <h2>{n.title}</h2>
      <div className="incident-meta"><CalendarDays size={16}/>{weekLabel(n.weeks)}</div>
      <div className="incident-pair"><div><h3>Qué se detectó</h3><p>{n.finding}</p></div><div><h3>Cómo afecta al proyecto</h3><p>{n.impact}</p><AgentNote agent={n.agent} prefix="Leído por"/></div></div>
      <div className="incident-source"><strong>{origin.type==='case'?'Caso interno':'Fuente simulada'}</strong> · {origin?.sender?'Correo de '+origin.sender+' · Asunto · '+origin.subject:noticeSource(n)}</div>
      <div className="incident-actions">
        {linked?<button className="primary" onClick={()=>showCases({caseId:linked.id,viaMonitor:true,notice:n.id})}>Ver caso relacionado</button>:!n.resolvedAt&&<button className="primary" onClick={()=>launch({title:'Revisar hallazgo',detail:n.finding,draft:n.description})}><Plus size={16}/>Evaluar como caso</button>}
        <button className="soft" onClick={toggle}>{n.resolvedAt?<RotateCcw size={16}/>:<Check size={16}/>}{n.resolvedAt?'Reabrir alerta':'Cerrar alerta'}</button>
      </div>
    </section>
    {n.key==='access'&&simulator}
    {!n.resolvedAt&&<section className="panel incident-options"><h2>Alternativas para esta alerta</h2>
      <Alternatives description={n.description} options={solutions(n)} choose={launch} disabled={linked?.pending}/>
    </section>}
  </div>
}

// Toolbar shown above the open cases: periodic check, simulation and overlapping weeks.
export function MonitorBar({p,d,events,shown=events,monitor,week,setWeek}){
  const [choices,setChoices]=useState(null)
  const [message,setMessage]=useState('')
  // Con la API, el aviso llega después: al publicarse, el mensaje de espera ya no aplica.
  useEffect(()=>{if(monitor.live)setMessage('')},[events.length,monitor.live])
  const all=events.map(n=>incidentInfo(n,d))
  const available=samplesFor(p,true).filter(s=>!all.some(n=>n.id===s.id))
  const overlaps=busiestWeeks(shown.map(n=>incidentInfo(n,d)))
  const check=()=>{
    const count=monitor.checkProject(p.id)
    if(monitor.live)return setMessage('El agente está revisando la bandeja de esta obra…')
    setMessage(count?(count===1?'Se detectó una alerta nueva.':'Se detectaron '+count+' alertas nuevas.'):'Revisión completa. No hay alertas nuevas.')
  }
  // Con la API, «Simular alertas» deja avisos de ejemplo en la bandeja y el agente los lee.
  const feed=()=>{
    setMessage('Enviando avisos de ejemplo a la bandeja…')
    monitor.simulateProject(p.id).then(n=>setMessage(n?'El agente está leyendo '+(n===1?'un aviso nuevo':n+' avisos nuevos')+'…':'No quedan avisos de ejemplo para esta obra.'))
      .catch(()=>setMessage('No se pudo consultar la bandeja de la API.'))
  }
  const simulate=()=>{
    const batch=available.filter(n=>choices.includes(n.id))
    monitor.simulate(batch)
    setChoices(null);setWeek(null)
    setMessage(batch.length===1?'Se incorporó una alerta.':'Se incorporaron '+batch.length+' alertas en la misma revisión.')
  }
  return <div className="monitor-panel case-monitor">
    <div className="incident-actions incident-strip">
      <span><Radio size={17}/>{p.stage===3?'Proyecto finalizado · Monitoreo detenido':monitor.live?'Monitoreo activo · El agente lee la bandeja':'Monitoreo activo · Revisión simulada cada minuto'}</span>
      {p.stage!==3&&<button className="soft" onClick={check}><RefreshCw size={15}/>Revisar ahora</button>}
      {monitor.live&&p.stage!==3&&<button className="soft" onClick={feed}><Plus size={16}/>Simular alertas</button>}
      {!monitor.live&&!!available.length&&<button className="soft" onClick={()=>{setChoices(choices?null:[]);setMessage('')}} aria-expanded={!!choices}><Plus size={16}/>Simular alertas</button>}
    </div>
    {message&&<div className="incident-message" role="status">{message}</div>}
    {choices&&<section className="panel incident-picker">
      <h2>Simular una revisión</h2><p>Selecciona una o varias alertas para agregarlas al mismo tiempo.</p>
      {available.map(n=><label key={n.id}><input type="checkbox" checked={choices.includes(n.id)} onChange={e=>setChoices(e.target.checked?[...choices,n.id]:choices.filter(id=>id!==n.id))}/>{n.title}</label>)}
      <div className="incident-actions"><button className="primary" disabled={!choices.length} onClick={simulate}>Agregar selección ({choices.length})</button><button className="soft" onClick={()=>setChoices(null)}>Cancelar</button></div>
    </section>}
    {!!overlaps.length&&<section className="panel incident-overlap">
      <h2><CalendarDays size={19}/> Semanas con alertas simultáneas</h2>
      <div className="incident-actions">{overlaps.map(([w,count])=><button key={w} aria-pressed={week===w} onClick={()=>setWeek(week===w?null:w)}>Semana {w} · {count} alertas</button>)}</div>
      <p>Selecciona una semana para ver qué coincide. Los costos y plazos se evalúan por separado porque dos alertas pueden afectar la misma actividad.</p>
    </section>}
  </div>
}

const verdicts={Alta:'blocked',Media:'missing'}
// Alerts rendered with the same row layout as cases.
export function alertRows({d,events,closed,week,go}){
  const rows=filterIncidents(events.map(n=>incidentInfo(n,d)),closed?'resolved':'active','',week)
  return rows.map(n=>{
    const Icon=icons[n.category]||Radio
    return <div className="case-row alert-row" key={n.id}>
      <button className="case-summary" onClick={()=>go('monitor',n.id)}>
        <div><small><Icon size={13}/> Alerta · {n.category} · {weekLabel(n.weeks)}{!n.read&&<b className="alert-new">Nueva</b>}</small>
          <strong>{n.title}</strong>
          <span className={'verdict '+(n.resolvedAt?'ok':verdicts[n.priority]||'missing')}>{n.resolvedAt?'Cerrada':'Prioridad '+n.priority.toLowerCase()}</span>
        </div>
        <ChevronRight size={19}/>
      </button>
    </div>
  })
}
