import React, {useState,useEffect,useRef} from 'react'
import {ClipboardCheck, GitCompareArrows, Bell, Plus, ChevronLeft, ChevronRight, ChevronDown, CircleCheck, CircleAlert, Clock3, FileQuestion, FolderOpen, Archive, RotateCcw, PencilLine, ScanSearch, Bot, FileText, ShieldCheck} from 'lucide-react'
import {duration,numberOf,outcomes,analyze,suggestions,optionsFor,ownOption,proposalText} from './caseReview'
import Meeting from './Meeting'
import {subject} from './study/provenance'
import {review,reviewStatus} from './live/client.js'
import {AgentNote,AgentSteps} from './live/Activity.jsx'
import {useInk} from './live/Motion.jsx'
import {useLive} from './live/LiveContext.js'
import {references} from './study/Views'
import {AuditLinks} from './AuditCase.jsx'
import {manualToggle} from './expedienteCases.js'
import {date} from './study/study'
import AutoCaseActions from './AutoCaseActions.jsx'
import './cases.css'

const icons={ok:CircleCheck,blocked:CircleAlert,missing:FileQuestion,pending:Clock3}
function Result({status}){
  const Icon=icons[status]
  return <span className={'verdict '+status}><Icon size={16}/>{outcomes[status]}</span>
}

function Evaluation({project,source,submit,option}){
  const [text,setText]=useState(option?.draft??source?.description??'')
  const custom=option?.custom
  const description=proposalText(text,option)
  const incomplete=!description||text.includes('___')||description.length>900
  const hint=custom&&option.limits.length?'Indica el nuevo costo o la duración total. Si das una sola cifra, se usará el límite original.':'Indica primero la estimación y luego el límite. Usa la misma unidad para ambas cifras.'
  const presets=!source&&!option?suggestions(project):[]
  return <form className="assessment" onSubmit={e=>{e.preventDefault();if(!incomplete)submit(description)}}>
    {option&&<div className="selected-option"><strong>{custom?'Situación original':option.title}</strong>
      <p>{option.detail}</p>
      <small>Simulación editable. {source?.closed?'Al evaluar se abrirá una nueva revisión del caso.':'Los cambios requieren aprobación del equipo.'}</small>
    </div>}
    <label htmlFor="case-text">{custom?'¿Qué alternativa propones?':option?'Propuesta para evaluar':'¿Qué quieres evaluar?'}</label>
    <textarea autoFocus required id="case-text" rows={5} value={text} maxLength={900}
      placeholder={option?.example||'Describe el cambio o hallazgo de esta obra y su fuente.'}
      onChange={e=>setText(e.target.value)}/>
    <small>{description.length>900?'Acorta la propuesta para que quepa junto con los límites del caso.':text.includes('___')?'Reemplaza los espacios marcados con ___ por las cifras del caso.':hint}</small>
    {custom&&description!==text.trim()&&<small className="proposal-limit">{description.slice(text.trim().length).trim()}</small>}
    {!!presets.length&&<div className="case-presets">
      <small>Antecedentes de esta obra</small>
      <div>{presets.map(([label,example])=>
        <button key={label} type="button" onClick={()=>setText(example)}>{label}</button>)}</div>
    </div>}
    <button className="primary" disabled={incomplete}>{custom?'Analizar mi propuesta':source?'Volver a evaluar':'Iniciar caso'}</button>
  </form>
}

function CaseReview({item,project}){
  const live=useLive()
  const run=live&&(live.running.find(r=>item.reviewId?r.review===item.reviewId:item.source==='api'&&r.case===item.id&&r.project===project?.id))
  if(live&&(item.reviewId||item.source==='api'))return <div className="review live-review">
    <Meeting/>
    <AgentSteps run={run} waiting={item.reviewId?'En cola para el agente…':'El agente revisará este caso en un momento…'}/>
    <small>Puedes salir y consultar el resultado en Casos.</small>
  </div>
  return <LocalReview item={item}/>
}

function LocalReview({item}){
  const [phase,setPhase]=useState(0)
  const elapsed=useRef(Date.now()-item.started)
  useEffect(()=>{
    const tick=()=>setPhase(Math.min(2,Math.floor((Date.now()-item.started)/(duration/3))))
    tick()
    const timer=setInterval(tick,250)
    return ()=>clearInterval(timer)
  },[item.started])
  return <div className="review">
    <Meeting/>
    <p role="status">{['Revisando el cambio propuesto…','Contrastando las restricciones…','Preparando recomendaciones…'][phase]}</p>
    <div className="review-bar"><i style={{animationDelay:-elapsed.current+'ms'}}/></div>
    <small>Puedes salir y consultar el resultado en Casos.</small>
  </div>
}

export function Alternatives({description,options,choose,disabled=false}){
  return (
    <div className="case-options">
      {options.map((opt,i)=><button key={opt.title} disabled={disabled} onClick={()=>choose(opt)}>
        <span className="option-letter">{String.fromCharCode(65+i)}</span>
        <strong>{opt.title}</strong>
        <ChevronRight size={18}/>
        <span className="option-info">{opt.detail}</span>
      </button>)}
      <button className="own-option" disabled={disabled} onClick={()=>choose(ownOption(description))}>
        <PencilLine size={17}/>Proponer otra alternativa
      </button>
    </div>
  )
}

// Coincidencias dentro del caso: un adelanto del historial, sin salir del informe.
const relevant={'Coordinación':'Las obras parecidas tuvieron que mover redes sanitarias tras cerrar la arquitectura.',
  'Presupuesto':'El ajuste de redes en obras parecidas agregó costo que conviene reservar.',
  'Plazo':'El ajuste de redes en obras parecidas se resolvió antes de cerrar el programa.'}
// El historial de Providencia trata ajustes de redes sanitarias al ampliar: solo se muestra en casos de ese tema.
const sanitary=/sanitari|redes?\b|alcantarill|ampliaci|\bviga|\bpiso/i
function CaseMatches({project,topic,text,open}){
  const [expanded,setExpanded]=useState(false)
  const demo=project.id==='p01'&&sanitary.test(text||'')
  const comparable=references.slice(0,10)
  const adjusted=comparable.filter(([,,price])=>price>0)
  const mean=adjusted.length?Math.round(adjusted.reduce((sum,[,,price])=>sum+price,0)/adjusted.length):0
  const previous=project.previous||[]
  const headline=demo?adjusted.length+' de '+comparable.length+' obras parecidas ajustaron sus redes sanitarias':
    project.id==='p01'?'Sin coincidencias del historial para este tema':previous.length?previous.length+(previous.length===1?' antecedente registrado':' antecedentes registrados'):'Sin antecedentes comparables verificados'
  return <section className={'case-matches'+(expanded?' open':'')}>
    <button className="case-matches-head" aria-expanded={expanded} onClick={()=>setExpanded(!expanded)}>
      <ScanSearch size={18}/><span><small>Coincidencias{demo?' · Historial simulado':''}</small><strong>{headline}</strong></span>
      {demo&&<b>+{mean.toLocaleString('es-CL')} UF prom.</b>}<ChevronDown size={18} className="case-matches-chevron"/>
    </button>
    <div className="case-matches-body"><div>
      {demo?<>
        <p>{relevant[topic]||'El historial sirve como señal para Ingeniería: no se suma al presupuesto.'}</p>
        <div className="case-matches-list">{adjusted.slice(0,4).map(([name,area,price])=><button key={name} onClick={open}>
          <strong>{name}</strong><small>{area.toLocaleString('es-CL')} m² · +{price.toLocaleString('es-CL')} UF</small></button>)}</div>
      </>:project.id==='p01'?<p>El historial de obras parecidas trata ajustes de redes sanitarias al ampliar; no aplica a este caso.</p>:previous.length?<ul>{previous.slice(0,3).map((ref,i)=><li key={i}>{ref.name||'Referencia '+(i+1)} · {ref.files.length} archivos</li>)}</ul>:
        <p>Carga antecedentes de obras anteriores para comparar este caso.</p>}
      <button className="textlink" onClick={open}>Ver todo en Coincidencias <ChevronRight size={15}/></button>
    </div></div>
  </section>
}

function Report({item,edit,change,compareCase,hasDesign,project,openMatches}){
  const {report,description,history,closed}=item
  return <section className="case-report">
    {item.choice&&<small className="applied-option">Alternativa evaluada · {item.choice}</small>}
    {hasDesign&&<h3 className="scenario-title">Revisión del plazo del caso</h3>}
    <div className="case-request">{description}{item.evidence&&<p><small>{item.evidence.archivo} · {item.evidence.ubicacion}</small></p>}</div>
    <div className={'decision '+report.status} role="status">
      <Result status={report.status}/>
      <p>{report.reason}</p>
      {report.status==='missing'&&report.steps?.length>0&&<p>{report.steps.join(' ')}</p>}
      <AgentNote agent={item.agent}/>
    </div>
    {project&&<CaseMatches project={project} topic={report.topic} text={description} open={openMatches}/>}
    {item.approval&&<p className="approval-note">Propuesta aprobada por {item.approval.by}</p>}
    <div className="case-compare">
      <h3>{hasDesign?'Respuestas al plazo planteado':'Alternativas recomendadas'}</h3>
      {!hasDesign&&<button className="textlink" onClick={()=>compareCase(item.id)}><GitCompareArrows size={17}/>Comparar alternativas</button>}
    </div>
    <Alternatives description={description} options={item.options?.length?item.options:optionsFor(description)} choose={edit}/>
    {history.length>0&&<details><summary>Revisiones anteriores ({history.length})</summary>
      {history.map((revision,i)=><div className="past-report" key={i}>
        <Result status={revision.report.status}/>{revision.choice&&<small className="applied-option">{revision.choice}</small>}<p>{revision.description}</p>
        <small>{revision.report.reason}</small>{revision.approval&&<small> · Aprobada por {revision.approval.by}</small>}
      </div>)}
    </details>}
    <div className="case-actions">
      {!closed&&<button className="primary" onClick={()=>edit(null)}><PencilLine size={17}/>Ajustar propuesta</button>}
      <button className="secondary" onClick={change}>
        {closed?<><RotateCcw size={16}/>Reabrir caso</>:<><Archive size={16}/>Cerrar caso</>}
      </button>
    </div>
  </section>
}

// Estado de un caso detectado por un agente: lo resuelve la evidencia de los documentos.
function AutoState({item}){
  const resolved=item.closed&&item.report.status==='ok'
  return <span className={'pill '+(resolved?'green':item.closed?'blue':item.report.status==='blocked'?'red':'amber')}>
    {resolved?'Resuelto':item.closed?'Cerrado por el usuario':item.report.status==='blocked'?item.auto.tipo:'Faltan datos'}</span>
}
export const AutoTag=({item})=><small className="auto-tag"><Bot size={13}/>Detectado por el agente de {item.auto.agente} · Prioridad {item.auto.prioridad}</small>

const eventLabel={abierto:'Detectado',actualizado:'Actualizado',cerrado:'Cerrado',reabierto:'Reabierto'}
function AutoReport({item,change,openControl,project,expediente,save,initial}){
  const a=item.auto
  const doc=a.documento
  const rows=[['Agente responsable',a.agente],['Tipo de hallazgo',a.tipo],['Prioridad',a.prioridad],
    ['Documento de origen',doc?[doc.codigo||doc.archivo,doc.revision].filter(Boolean).join(' · '):null],
    ['Página y ubicación',doc?[doc.ubicacion,doc.texto?'«'+String(doc.texto).trim()+'»':null].filter(Boolean).join(' · '):null],
    ['Valor encontrado',a.valor],['Valor permitido o esperado',a.permitido],
    ['Versión del proyecto',a.version!=null?'V'+a.version:null],['Detectado',date(a.detectado)]].filter(([,v])=>v!=null&&v!=='')
  return <section className="case-report auto-report">
    <AutoTag item={item}/>
    <div className={'decision '+item.report.status} role="status">
      <AutoState item={item}/>
      <p>{item.report.reason}</p>
    </div>
    <dl className="auto-facts">{rows.map(([k,v])=><div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}</dl>
    {a.fuente?.cita&&<p className="auto-source"><FileText size={14}/>{a.fuente.url?<a href={a.fuente.url+(a.fuente.pagina?'#page='+a.fuente.pagina:'')} target="_blank" rel="noreferrer">{a.fuente.cita}</a>:a.fuente.cita}</p>}
    {a.fuente?.documento&&<p className="auto-source"><FileText size={14}/>Documento rector: {a.fuente.documento}{a.fuente.revision?' '+a.fuente.revision:''}</p>}
    <AutoCaseActions item={item} project={project} expediente={expediente} save={save} initial={initial}/>
    {!item.closed&&!expediente&&a.recomendaciones?.length>0&&<><h3>Recomendaciones</h3><ul className="auto-steps">{a.recomendaciones.map((r,i)=><li key={i}>{r}</li>)}</ul></>}
    <details open={a.eventos.length>1}><summary>Historial del caso ({a.eventos.length})</summary>
      <ul className="auto-history">{[...a.eventos].reverse().map((e,i)=><li key={i}><b>{eventLabel[e.tipo]||e.tipo} · {date(e.at)}{e.version!=null?' · V'+e.version:''}</b> {e.detalle}</li>)}</ul>
      {item.history.map((revision,i)=><div className="past-report" key={i}><small>Evidencia anterior</small><p>{revision.report.reason}</p></div>)}
    </details>
    <div className="case-actions">
      {openControl&&<button className="primary" onClick={openControl}><ShieldCheck size={17}/>Ver en Control del expediente</button>}
      <button className="secondary" onClick={change}>
        {item.closed?<><RotateCcw size={16}/>Reabrir caso</>:<><Archive size={16}/>Cerrar caso</>}
      </button>
    </div>
    {!item.closed&&<small>El agente cierra este caso cuando una nueva evaluación comprueba que se resolvió. Rechazar una sugerencia no lo resuelve.</small>}
  </section>
}

function CaseNotices({events,open,title}){
  if(!events?.length)return null
  return <section className="case-notices" aria-label={title||'Notificaciones del caso'}>
    {title&&<h3>{title}</h3>}
    {events.map(n=><button key={n.id} className={n.read?'':'unread'} onClick={()=>open(n.id)}>
      <Bell size={16}/><span>{n.title}</span>
      {!n.read&&<b>Sin leer</b>}
    </button>)}
  </section>
}

export default function Cases({project:p,items,save,expediente,openReport,openDelivery,openControl,context,designId,study,compareCase,onCaseChange,launch,cancelNotice,notices,openNotice,monitorBar,alerts,alertCount={open:0,closed:0},openMatches=()=>{}}){
  const [closed,setClosed]=useState(!!launch?.closed)
  const tabs=useInk()
  const [selected,select]=useState(launch?.caseId??null)
  // Un caso del expediente abre sus propias acciones (corrección, propuesta), nunca el formulario genérico.
  const launchedAuto=launch?.caseId!=null&&items.find(c=>c.id===launch.caseId)?.auto
  const [writing,write]=useState(!!launch?.option&&!launchedAuto||!!launch?.newCase)
  const [option,setOption]=useState(launch?.option??null)
  const [fromNotice,setFromNotice]=useState(!!launch?.option&&!!launch.notice)
  function startEdit(choice){
    setOption(choice)
    write(true)
  }
  const heading=useRef(null)
  useEffect(()=>{if(selected!=null&&!items.find(c=>c.id===selected)?.deliveryId)onCaseChange(selected)},[selected,onCaseChange])
  const item=items.find(c=>c.id===selected)
  const hasDesign=!!item&&item.id===designId
  const list=!writing&&!item
  const visible=items.filter(c=>c.closed===closed)
  const alertList=alerts?alerts(closed):[]
  const title=list?'Casos':writing?(option?.custom?'Proponer otra alternativa':item?'Ajustar propuesta':'Nuevo caso'):item.pending?'Mesa de revisión':numberOf(item.id)+(hasDesign?' · '+subject(item):'')
  useEffect(()=>{
    const target=heading.current
    target.closest('dialog').scrollTop=0
    if(!writing)target.focus({preventScroll:true})
  },[title,writing])
  function back(){
    if(fromNotice){cancelNotice();return}
    if(writing){write(false);return}
    setClosed(item.closed);select(null)
  }
  function submit(description){
    const id=item?.id??Math.max(0,...items.map(c=>c.id))+1
    const history=item?[{description:item.description,report:item.report,choice:item.choice,approval:item.approval,actions:item.actions,author:item.author},...item.history]:[]
    // Se conservan la identidad y los datos propios del caso (origen, entrega, vínculos); solo se renueva la revisión.
    const keep=item?(({report,options,agent,fallback,reviewId,pending,approval,actions,choice,author,started,...rest})=>rest)(item):{}
    const updated={...keep,id,description,evidence:item?.evidence,noticeId:item?.noticeId||(fromNotice?launch.notice:undefined),choice:option?.title,author:!item&&!option?undefined:option?.custom||!option||description!==option.draft?.trim()?'Usuario':option.author,started:Date.now(),pending:true,closed:false,history}
    save([updated,...items.filter(c=>c.id!==id)])
    setFromNotice(false);select(id);write(false)
  }
  function change(){
    save(items.map(c=>c.id===item.id?manualToggle(c):c))
    setClosed(!item.closed);select(null)
  }
  return <>
    <div className="studio-title" key={'case-title-'+(list?'list':selected)+(writing?'-edit':'')}>
      <div>
        {list?context:<button className="case-back" onClick={back}><ChevronLeft size={17}/>{fromNotice?(launch?.viaMonitor?'Volver al evento':'Notificación'):writing&&item?numberOf(item.id):'Casos'}</button>}
        <h2 ref={heading} id="modal-title" tabIndex={-1}>{title}</h2>
      </div>
      {list?<button className="primary" onClick={()=>startEdit(null)}><Plus size={18}/>Nuevo caso</button>:
        !writing&&<div className="tools"><span className={'pill '+(item.closed?'green':'blue')}>{item.closed?'Cerrado':'Abierto'}</span>
          {item.auto?null:item.deliveryId?<button className="primary" onClick={()=>openDelivery(item.deliveryId)}>Ir a la entrega</button>:<button className="primary" onClick={()=>openReport(item.id)}><ClipboardCheck size={17}/>Informe del caso</button>}</div>}
    </div>
    {hasDesign&&!writing&&!item.pending&&study}
    <div className="case-surface">
      {list&&<>
        <div role="group" aria-label="Estado de los casos" className="case-tabs" ref={tabs}>
          {[false,true].map(value=><button key={String(value)} aria-pressed={closed===value}
            onClick={()=>setClosed(value)}>{value?'Cerrados':'Abiertos'} <span>{items.filter(c=>c.closed===value).length+(value?alertCount.closed:alertCount.open)}</span></button>)}
        </div>
        {!closed&&monitorBar}
        {!closed&&(p.audits||[]).filter(audit=>audit.files.some(file=>file.url)).map(audit=><AuditLinks key={audit.id} audit={audit}/>)}
        <CaseNotices events={notices.get(null)} open={openNotice} title="Notificaciones del proyecto"/>
        {visible.length||alertList.length?<div className="case-list" key={closed?'closed':'open'}>
          {alertList}
          {visible.map(c=><div className="case-row" key={c.id}>
            <button className="case-summary" onClick={()=>select(c.id)}>
            <div><small>{numberOf(c.id)}{c.report&&' · '+c.report.topic}</small>
              <strong>{c.description.split(/\.(?:\s|$)/)[0]||c.description}</strong>
              {c.auto&&<AutoTag item={c}/>}
              {c.auto?<AutoState item={c}/>:c.deliveryId?<span className={'pill '+(c.closed?'green':'amber')}>{c.closed?'Resuelto':'Faltan antecedentes'}</span>:<Result status={c.pending?'pending':c.report.status}/>}
            </div>
            <ChevronRight size={19}/>
            </button>
            <CaseNotices events={notices.get(c.id)} open={openNotice}/>
          </div>)}
        </div>:<div className="no-cases">
          <FolderOpen size={34}/>
          <p>{closed?'No hay casos cerrados':'No hay casos abiertos'}</p>
          <small>{closed?'Aquí aparecerán las revisiones y alertas cerradas.':'Inicia un caso para evaluar un cambio en esta obra. Las alertas del monitoreo también aparecerán aquí.'}</small>
        </div>}
      </>}
      {writing&&<Evaluation project={p} source={item} submit={submit} option={option}/>}
      {item&&!writing&&<CaseNotices events={notices.get(item.id)} open={openNotice} title="Notificaciones del caso"/>}
      {item&&!writing&&(item.deliveryId?<section className="case-report">
        <h3>{item.description}</h3>
        <p>{item.report.reason} El estado se actualiza al revisar los antecedentes en la entrega.</p>
        {item.report.steps.map((step,i)=><p key={i}>{step}</p>)}
        <button className="textlink" onClick={()=>openDelivery(item.deliveryId)}>Revisar antecedentes <ChevronRight size={17}/></button>
      </section>:item.auto?<AutoReport item={item} change={change} openControl={openControl} project={p} expediente={expediente}
        save={updated=>save(items.map(c=>c.id===updated.id?updated:c))} initial={launchedAuto&&launch.caseId===item.id?launch.option:null}/>:item.pending?<CaseReview item={item} project={p}/>:<Report item={item} hasDesign={hasDesign} compareCase={compareCase} edit={startEdit} change={change} project={p} openMatches={openMatches}/>)}
    </div>
  </>
}

// Keep pending reviews independent of the case view so users can leave or switch projects.
export function useCaseReviews(records,setRecords,enabled=true,onReviewed=()=>{}){
  const reviewed=useRef(onReviewed)
  reviewed.current=onReviewed
  useEffect(()=>{
    if(!enabled)return
    const pending=Object.values(records).flat().filter(item=>item.pending)
    if(!pending.length)return
    const next=Math.min(...pending.map(c=>c.started+duration))
    const timer=setTimeout(()=>{
      // Fuera del actualizador de estado: el aviso de cada caso revisado sale una sola vez.
      for(const [project,items] of Object.entries(records))for(const c of items)
        if(c.pending&&Date.now()>=c.started+duration)reviewed.current(project,c,{report:analyze(c.description),fallback:true})
      setRecords(prev=>Object.fromEntries(Object.entries(prev).map(([key,items])=>[key,items.map(c=>{
        if(!c.pending||Date.now()<c.started+duration)return c
        const report=analyze(c.description)
        return {...c,report,pending:false,closed:report.status==='ok'}
      })])))
    },Math.max(0,next-Date.now()))
    return ()=>clearTimeout(timer)
  },[records,setRecords,enabled])
}

// Con la API, cada caso nuevo lo revisa el agente (revisar_caso). Si el agente no responde,
// se usan las reglas locales y el informe lo indica.
function localReview(c,agent){
  const report=analyze(c.description)
  return {pending:false,report,options:undefined,agent:agent||{status:'fallback'},fallback:true,closed:report.status==='ok'}
}
function fromReview(c,r){
  if(r.status!=='ok'||!r.report)return localReview(c,r.agent)
  return {pending:false,report:r.report,options:r.options,agent:r.agent,fallback:false,closed:r.report.status==='ok'}
}
export function useLiveReviews(records,setRecords,enabled,onReviewed=()=>{}){
  const asked=useRef(new Set())
  const reviewed=useRef(onReviewed)
  reviewed.current=onReviewed
  useEffect(()=>{
    if(!enabled)return
    const patch=(project,c,changes)=>{
      setRecords(prev=>({...prev,[project]:(prev[project]||[]).map(x=>x.id===c.id&&x.started===c.started?{...x,...changes}:x)}))
      if(changes.pending===false&&changes.report)reviewed.current(project,c,changes)
    }
    for(const [project,items] of Object.entries(records))for(const c of items){
      const key=project+'|'+c.id+'|'+c.started
      if(!c.pending||c.source==='api'||c.reviewId||asked.current.has(key))continue
      asked.current.add(key)
      review(project,c.description).then(r=>patch(project,c,{reviewId:r.id})).catch(()=>patch(project,c,localReview(c)))
    }
    const waiting=Object.entries(records).flatMap(([project,items])=>items.filter(c=>c.pending&&c.reviewId).map(c=>[project,c]))
    if(!waiting.length)return
    const timer=setTimeout(()=>{
      for(const [project,c] of waiting)reviewStatus(c.reviewId)
        .then(r=>{if(r.status!=='running')patch(project,c,fromReview(c,r))})
        .catch(()=>patch(project,c,localReview(c)))
    },1000)
    return ()=>clearTimeout(timer)
  },[records,setRecords,enabled])
}
