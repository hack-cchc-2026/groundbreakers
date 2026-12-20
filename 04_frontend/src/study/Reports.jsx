import React,{useState} from 'react'
import {ArrowRight,ChevronRight,ClipboardCheck,FolderOpen,Radio,Coins,CalendarDays,Check,ShieldCheck,AlertTriangle,GitCompareArrows,ArrowLeft} from 'lucide-react'
import {delta,caseSummary,projectReport,limitsFor,designDelta} from './reportData.js'
import {numberOf} from '../caseReview'
import {date,uf,pct,maxCost,checks} from './study'
import {weekLabel} from '../incidents'
import './reports.css'
import {CountUp} from '../live/Motion.jsx'

export function ProjectReport({p,items,notices,versions,go,showCases}){
  const tasks=items.filter(item=>item.deliveryId)
  const r=projectReport(p,items.filter(item=>!item.deliveryId),notices,versions)
  const [filter,setFilter]=useState('all')
  const visible=r.rows.filter(row=>filter==='all'||(filter==='open'?!row.item.closed:filter==='closed'?row.item.closed:row.approved))
  const closed=r.rows.length-r.open.length
  const total=(metric,unit)=>[r[metric].count?r[metric].value:null,r.approved.length?
    r[metric].count+' de '+r.approved.length+' con impacto registrado':'Sin cambios aprobados',n=>delta(n,unit)]
  const stats=[[FolderOpen,'Evaluaciones abiertas',r.open.length,closed+(closed===1?' cerrado':' cerrados')],
    [Radio,'Alertas activas',r.active.length,r.high.length+' de prioridad alta'],
    [Coins,'Cambio de costo',...total('cost','UF')],[CalendarDays,'Cambio de plazo',...total('days','days')]]
  return <div className="gz-report">
    <section className="panel viability">
      <div className="intro-line"><h3><ShieldCheck/>Viabilidad del proyecto</h3>
        <span className={'pill '+(r.blocked.length?'red':r.waiting.length||r.active.length?'amber':r.rows.length?'green':'blue')}>{r.status}</span></div>
      <p>{r.summary}</p>
      <div className="report-stats">{stats.map(([Icon,label,value,caption,format])=><div key={label}>
        <span><Icon size={16}/>{label}</span><strong>{value===null?'—':<CountUp value={value} format={format}/>}</strong><small>{caption}</small></div>)}</div>
      <details className="report-help"><summary>Cómo se calculan los cambios acumulados</summary>
        <p>Se suman los ajustes netos registrados en la aprobación vigente de cada caso. Un valor positivo indica mayor costo o atraso. Un valor negativo indica ahorro o adelanto. El guion significa que no hay cifras confirmadas.</p>
        <p>El equipo debe descontar costos compartidos y días de trabajo en paralelo al aprobar. Las alertas, los presupuestos y las revisiones anteriores quedan fuera de la suma.</p>
      </details>
    </section>
    <section className="panel">
      <div className="intro-line"><h3><ClipboardCheck/>Informes por caso</h3>
        <select aria-label="Filtrar informes por caso" value={filter} onChange={e=>setFilter(e.target.value)}>
          <option value="all">Todos ({r.rows.length})</option><option value="open">Abiertos ({r.open.length})</option>
          <option value="closed">Cerrados ({r.rows.length-r.open.length})</option><option value="approved">Aprobados ({r.approved.length})</option>
        </select></div>
      {visible.length>0&&<div className="report-line report-columns" aria-hidden="true"><span>Caso</span><span>Evaluación</span><span>Cambio de costo</span><span>Cambio de plazo</span></div>}
      {visible.map(({item,title,state,color,approved,decision})=><button key={item.id} className="report-line" onClick={()=>item.auto?showCases({caseId:item.id}):go('caseReport',item.id)}>
        <span><small>{numberOf(item.id)} · {item.closed?'Cerrado':'Abierto'}{item.auto&&' · Agente de '+item.auto.agente}</small><b>{title}</b></span>
        <span className={'pill '+color}>{state}</span>
        <span><small>Costo</small>{approved?delta(decision.cost,'UF'):'—'}</span>
        <span><small>Plazo</small>{approved?delta(decision.days,'days'):'—'}</span><ChevronRight size={17}/>
      </button>)}
      {!visible.length&&<p>{r.rows.length?'No hay casos con este filtro.':'Este proyecto aún no tiene casos.'}</p>}
      <div className="tools"><button className="textlink" onClick={()=>showCases()}>Ver casos <ArrowRight size={16}/></button></div>
    </section>
    {tasks.length>0&&<section className="panel"><h3><ClipboardCheck/>Casos de documentación</h3>
      <p>Estos casos controlan los antecedentes de cada entrega. Se muestran aparte porque no modifican la viabilidad técnica, el costo ni el plazo.</p>
      {tasks.map(item=><button key={item.id} className="row" onClick={()=>go('deliveries',item.deliveryId)}>
        <span>{numberOf(item.id)} · {item.description}</span><span className={'pill '+(item.closed?'green':'amber')}>{item.closed?'Resuelto':'Pendiente'}</span><ChevronRight size={17}/>
      </button>)}
    </section>}
    <section className="panel"><div className="intro-line"><h3><AlertTriangle/>Riesgos pendientes ({r.active.length+r.findings.length})</h3>
      <button className="textlink" onClick={()=>go('monitor')}>Ver alertas en Casos <ArrowRight size={16}/></button></div>
      {!r.active.length&&!r.findings.length&&<p>Sin alertas activas ni hallazgos abiertos.</p>}
      {r.findings.map(({item,title})=><button className="row risk-row" key={'case-'+item.id} onClick={()=>showCases({caseId:item.id})}>
        <span><small>{numberOf(item.id)} · Agente de {item.auto.agente} · {item.auto.tipo}</small><b>{title}</b><small>{item.report.reason}</small></span>
        <span className={'pill '+(item.auto.prioridad==='Alta'?'red':'amber')}>{item.auto.prioridad}</span><ChevronRight size={17}/>
      </button>)}
      {r.active.map(n=><button className="row risk-row" key={n.id} onClick={()=>go('monitor',n.id)}>
        <span><small>{n.category} · {weekLabel(n.weeks)}</small><b>{n.title}</b><small>{n.impact}</small></span>
        <span className={'pill '+(n.priority==='Alta'?'red':'amber')}>{n.priority}</span><ChevronRight size={17}/>
      </button>)}
    </section>
  </div>
}

function Decision({row,versions,save,dirty}){
  const [action,choose]=useState('')
  const [by,sign]=useState('')
  const [note,comment]=useState('')
  const suggested=row.isDesign?designDelta(versions):{}
  const [cost,setCost]=useState(suggested.cost??'')
  const [days,setDays]=useState(suggested.days??'')
  const {status,decision,approved,actions}=row
  const approval=action==='Aprobada'
  const canApprove=status==='ok'&&!dirty
  const disabled=dirty||!by.trim()||(approval?!canApprove:!note.trim())
  function submit(e){
    e.preventDefault()
    if(disabled)return
    const data={type:action,by:by.trim(),note:note.trim(),at:Date.now(),revision:row.item.history.length}
    if(approval){
      data.cost=cost===''?null:Number(cost)
      data.days=days===''?null:Number(days)
    }
    save(data)
    choose('');sign('');comment('')
  }
  return <section className="panel"><h3><ClipboardCheck/>Decisión del caso</h3>
    {!approved&&<>
      <p>{dirty?'Guarda los controles antes de decidir.':!canApprove?'Para aprobar, resuelve las restricciones y completa las verificaciones pendientes.':'La propuesta cumple los controles registrados. La aprobación corresponde al equipo.'}</p>
      <div className="tools">{[['Aprobada','Aprobar propuesta'],['Consulta pendiente','Solicitar datos'],['Devuelta','Devolver para ajustes']].map(([id,label])=>
        <button key={id} className="soft" disabled={dirty||(id==='Aprobada'&&!canApprove)} aria-pressed={id===action} onClick={()=>{choose(id);comment('')}}>{label}</button>)}</div>
      {action&&<form onSubmit={submit}>
        <div className="form-grid two">
          <label>Responsable<input required value={by} maxLength={64} onChange={e=>sign(e.target.value)} placeholder="Nombre o cargo"/></label>
          <label>{approval?'Comentario opcional':'Solicitud o motivo'}<textarea required={!approval} rows={2} value={note} onChange={e=>comment(e.target.value)} maxLength={500}/></label>
        </div>
        {approval&&<>
          <h4>Impacto neto en el proyecto</h4>
          {row.isDesign&&suggested.cost!=null&&<p>Desde la primera versión, el costo cambia en {delta(suggested.cost,'UF')} y la duración en {delta(suggested.days,'days')}. Confirma el efecto sobre la obra completa.</p>}
          <p>Registra solo el cambio adicional. Descuenta importes ya incluidos y días que coinciden con otras tareas. Usa negativos para ahorros o adelantos, cero si no hay cambios y deja en blanco lo que aún no se conoce.</p>
          <div className="form-grid two">
            <label>Cambio de costo (UF)<input type="number" step="0.01" min="-999999999" max="999999999" value={cost} onChange={e=>setCost(e.target.value)} placeholder="Sin estimar"/></label>
            <label>Cambio de plazo (días)<input type="number" step="1" min="-99999" max="99999" value={days} onChange={e=>setDays(e.target.value)} placeholder="Sin estimar"/></label>
          </div>
        </>}
        <p><small>Registro local de demostración. Las solicitudes se guardan sin enviar mensajes.</small></p>
        <button className="primary" disabled={disabled}><Check size={16}/>Confirmar decisión</button>
      </form>}
    </>}
    {(actions.length?actions:decision?[decision]:[]).slice().reverse().map((a,i)=><div className="agent-detail" key={i}>
      <strong>{a.type} · {a.by}</strong>{a.at&&<p>{date(a.at)}</p>}{a.note&&<p>{a.note}</p>}
      {a.type==='Aprobada'&&<p>Costo neto · {delta(a.cost,'UF')} &nbsp; Plazo neto · {delta(a.days,'days')}</p>}
    </div>)}
  </section>
}

export function CaseReport({p,d,versions,current,design,selected,items,saveCases,decide,go,commit,openCase,compareCase,notices}){
  const item=items.find(c=>c.id===selected)
  const [review,set]=useState(d)
  const dirty=JSON.stringify(review)!==JSON.stringify(d)
  if(!item)return <button className="textlink" onClick={()=>go('report')}>Volver al informe general</button>
  const row=caseSummary(item,design,versions)
  const {evaluation:r,isDesign,reason,state,color}=row
  const o=r?.focus
  const source=notices.find(n=>n.id===item.noticeId)
  function record(action){
    if(isDesign)decide(action)
    else saveCases(items.map(c=>c.id===item.id?{...c,actions:[...row.actions,action],approval:action.type==='Aprobada'?action:undefined}:c))
  }
  const previous=isDesign?versions.flatMap(v=>v.actions.filter(a=>v.id!==current.id||(a.revision??0)!==item.history.length)
    .map(a=>({...a,label:'V'+v.id}))):item.history.flatMap((h,i)=>(h.actions|| (h.approval?[{...h.approval,type:'Aprobada'}]:[])).map(a=>({...a,label:'Revisión '+(item.history.length-i)})))
  return <div className="gz-report">
    <div className="intro-line">
      <button className="textlink" onClick={()=>openCase(item.id)}><ArrowLeft size={16}/>Volver al caso</button>
      <button className="textlink" onClick={()=>go('report')}>Informe general <ArrowRight size={16}/></button>
    </div>
    <section className="panel">
      <div className="intro-line"><h3>{row.title}</h3><span className={'pill '+color}>{state}</span></div>
      <p><small>{numberOf(item.id)} · {item.closed?'Cerrado':'Abierto'} · Revisión {item.history.length+1}</small></p>
      {item.pending?<p role="status">{reason}</p>:<>
        {isDesign?<><p>{d.brief}</p>
          <div className="study-callout blue"><strong>{r.best?'Recomendación':'Referencia fuera de límites'} · {o.id} · {o.label}</strong>
            <p>{r.reason}</p><p>{uf(o.cost)} de {uf(maxCost(d))} · {o.time} de {d.deadline} semanas · Margen de {pct(o.margin)} frente al mínimo de {pct(d.floor)}.</p>
          </div>
          {item.history.length>0&&<p>Última propuesta del caso · {item.description} {item.report.reason}</p>}
          <details className="report-help"><summary>Comparación de diseños</summary>
            {r.options.map(a=><p key={a.id}><b>{a.id} · {a.label}</b> · {a.reasons.join(' · ')||pct(a.margin)+' de margen · '+a.time+' semanas'}</p>)}
          </details>
        </>:<>
          <p>{item.description}</p>
          <div className={'study-callout '+(row.status==='ok'?'green':color)}><strong>Resultado de la evaluación</strong><p>{reason}</p></div>
          {limitsFor(item.description).map(m=><p key={m.label}><b>{m.label}</b> · {m.text}</p>)}
          <h4>Recomendaciones</h4>
          {(item.report.steps||[]).map((step,i)=><p key={i}>{step}</p>)}
        </>}
        <div className="tools">
          <button className="textlink" onClick={()=>compareCase(item.id)}><GitCompareArrows size={16}/>Comparar alternativas</button>
          {source&&<button className="textlink" onClick={()=>go(source.version?'versions':'monitor',source.version||source.id)}>Ver origen del caso</button>}
        </div>
      </>}
    </section>
    {!item.pending&&isDesign&&<section className="panel">
      <h3><ShieldCheck/>Verificaciones de la oficina técnica</h3>
      <p>Confirma los controles realizados. Al guardarlos se crea una nueva versión del proyecto.</p>
      {r.required.map(k=><label key={k} className="tick row">
        <input type="checkbox" disabled={k==='engineering'&&!review.plan} checked={review[k]} onChange={e=>set({...review,[k]:e.target.checked,...(k==='plan'&&!e.target.checked?{engineering:false}:{})})}/>
        {checks[k]}</label>)}
      <div className="tools"><button className="soft" disabled={!dirty} onClick={()=>commit(review,'Verificaciones técnicas','caseReport',item.id)}>Guardar verificaciones</button>
        <button className="textlink" onClick={()=>go('docs')}>Ver expediente</button></div>
    </section>}
    {!item.pending&&<Decision row={row} versions={versions} save={record} dirty={dirty}/>}
    {!!previous.length&&<details className="panel report-help"><summary>Decisiones anteriores ({previous.length})</summary>
      {previous.map((a,i)=><p key={i}>{a.label} · {a.type} · {a.by} {a.at&&date(a.at)} {a.note}</p>)}
    </details>}
  </div>
}
